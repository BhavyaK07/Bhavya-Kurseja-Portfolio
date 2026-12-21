import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';

/**
 * Interactive replay of the Jarvis arm running in MuJoCo.
 *
 * The data is recorded by `jarvis_arm/tools/record_demo.py` (Jarvis-Arm repo): each
 * command ran through the real stack (planner -> skills -> IK/controller -> physics)
 * and every body's pose was saved at a fixed rate, along with the skill calls and the
 * camera frames the perception used. This player rebuilds the MuJoCo scene from its
 * geoms and replays those poses, so what you see is what the system actually did.
 */

interface SceneGeom {
  body: number;
  type: 'plane' | 'sphere' | 'capsule' | 'cylinder' | 'box' | 'mesh';
  size: number[];
  pos: number[];
  quat: number[]; // w, x, y, z (MuJoCo order)
  rgba: number[];
  mesh?: number;
}

interface SceneData {
  bodies: string[];
  geoms: SceneGeom[];
  meshes: { vertOffset: number; vertCount: number; faceOffset: number; faceCount: number }[];
  /** The robot's wrist camera, in its body's frame (MuJoCo cameras look along -z with +y up, like three.js). */
  camera?: { body: number; pos: number[]; quat: number[]; fovy: number; aspect: number };
}

interface RunEvent {
  t: number;
  end?: number;
  kind: 'command' | 'skill' | 'view' | 'say' | 'user' | 'result';
  skill?: string;
  args?: Record<string, unknown>;
  ok?: boolean;
  message?: string;
  text?: string;
  view?: number;
  query?: string;
}

interface RunView {
  t: number;
  image: string;
  query: string;
  width: number;
  height: number;
  detections: { label: string; u: number; v: number }[];
}

interface RunMeta {
  slug: string;
  label: string;
  command: string;
  agent: string;
  perception: string;
  fps: number;
  frames: number;
  bodies: number;
  posScale: number;
  quatScale: number;
  duration: number;
  ok: boolean;
  summary: string;
  events: RunEvent[];
  views: RunView[];
}

interface Run {
  meta: RunMeta;
  poses: Int16Array;
}

interface SimReplayProps {
  /** Folder in public/ holding index.json, scene.json/.bin and the runs. */
  baseUrl: string;
  title: string;
}

const SPEEDS = [1, 2, 4];
/** How long (sim seconds) the inset shows a detection snapshot before going back to the live view. */
const SNAPSHOT_HOLD_S = 2.5;
const ROBOT_COLOR = new THREE.Color('#d4d4d8');

/** MuJoCo is z-up; three.js is y-up. */
const mj = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

/** MuJoCo quaternions are (w, x, y, z); three.js takes (x, y, z, w). */
const quatFrom = (q: number[]) => new THREE.Quaternion(q[1], q[2], q[3], q[0]);

/**
 * Short label for a skill call. Object names come from the result message, as the
 * perception named them ("holding obj4 (green block)" -> "pick · green block").
 */
const describeSkill = (event: RunEvent) => {
  const skill = event.skill ?? '';
  if (event.args?.location) return `${skill} → ${event.args.location}`;
  if (event.args?.description) return `${skill} “${event.args.description}”`;
  if (!event.ok) return skill;
  const named = Array.from(event.message?.matchAll(/\(([a-z][a-z ]+)\)/gi) ?? [], (m) => m[1]);
  const what = named[named.length - 1];
  if (!what) return skill;
  return skill === 'place' ? `${skill} → ${what}` : `${skill} · ${what}`;
};

const buildGeometry = (geom: SceneGeom, scene: SceneData, buffer: ArrayBuffer): THREE.BufferGeometry | null => {
  const s = geom.size;
  switch (geom.type) {
    case 'box':
      return new THREE.BoxGeometry(2 * s[0], 2 * s[1], 2 * s[2]);
    case 'sphere':
      return new THREE.SphereGeometry(s[0], 24, 16);
    case 'cylinder':
      return new THREE.CylinderGeometry(s[0], s[0], 2 * s[1], 48).rotateX(Math.PI / 2);
    case 'capsule':
      return new THREE.CapsuleGeometry(s[0], 2 * s[1], 6, 16).rotateX(Math.PI / 2);
    case 'mesh': {
      const m = scene.meshes[geom.mesh ?? 0];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, m.vertOffset, m.vertCount * 3), 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, m.faceOffset, m.faceCount * 3), 1));
      g.computeVertexNormals();
      return g;
    }
    default:
      return null; // the table plane is drawn separately
  }
};

const SimReplay: React.FC<SimReplayProps> = ({ baseUrl, title }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bodiesRef = useRef<THREE.Group[]>([]);
  const insetRef = useRef<HTMLDivElement>(null);
  const [hasWristCam, setHasWristCam] = useState(false);
  const runsRef = useRef<Map<string, Run>>(new Map());
  const playRef = useRef({ slug: '', t: 0, playing: false, speed: 2 });
  const startRef = useRef<((slug: string, at?: number) => void) | null>(null);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [runList, setRunList] = useState<{ slug: string; label: string }[]>([]);
  const [current, setCurrent] = useState<RunMeta | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);

  const loadRun = useCallback(
    async (slug: string): Promise<Run> => {
      const cached = runsRef.current.get(slug);
      if (cached) return cached;
      const [meta, bin] = await Promise.all([
        fetch(`${baseUrl}/${slug}.json`).then((r) => r.json() as Promise<RunMeta>),
        fetch(`${baseUrl}/${slug}.bin`).then((r) => r.arrayBuffer())
      ]);
      const run = { meta, poses: new Int16Array(bin) };
      runsRef.current.set(slug, run);
      return run;
    },
    [baseUrl]
  );

  /** Put every body where the recording had it at time t (interpolated between frames). */
  const applyPose = useCallback((run: Run, t: number) => {
    const { fps, frames, bodies, posScale } = run.meta;
    const f = Math.min(Math.max(t * fps, 0), frames - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(i0 + 1, frames - 1);
    const a = f - i0;
    const p = run.poses;
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    bodiesRef.current.forEach((group, b) => {
      if (b >= bodies) return;
      const o0 = (i0 * bodies + b) * 7;
      const o1 = (i1 * bodies + b) * 7;
      const lerp = (k: number) => (p[o0 + k] * (1 - a) + p[o1 + k] * a) / posScale;
      group.position.set(lerp(0), lerp(1), lerp(2));
      qa.set(p[o0 + 4], p[o0 + 5], p[o0 + 6], p[o0 + 3]).normalize();
      qb.set(p[o1 + 4], p[o1 + 5], p[o1 + 6], p[o1 + 3]).normalize();
      group.quaternion.copy(qa.slerp(qb, a));
    });
  }, []);

  // ---- three.js scene
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 20);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.copy(mj(0.6, -0.5, 1.2));
    key.target.position.copy(mj(0.2, 0, 0));
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.1, far: 3 });
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x3b82f6, 1.0);
    rim.position.copy(mj(-0.6, 0.5, 0.6));
    scene.add(rim);

    // Table: a dark top with a faint 5 cm grid (MuJoCo's plane, drawn in the site's style).
    const table = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 64),
      new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.9 })
    );
    table.rotation.x = -Math.PI / 2;
    table.position.copy(mj(0.15, 0, 0));
    table.receiveShadow = true;
    scene.add(table);
    const grid = new THREE.GridHelper(1.0, 20, 0x2e2e34, 0x1f1f23);
    grid.position.copy(mj(0.15, 0, 0.0005));
    scene.add(grid);

    camera.position.copy(mj(0.76, -0.5, 0.54));
    const target = mj(0.13, 0.0, 0.15);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target);
    controls.enableDamping = true;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.update();

    const resize = () => {
      const { clientWidth, clientHeight } = container;
      renderer.setSize(clientWidth, clientHeight, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = clientWidth / Math.max(clientHeight, 1);
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    let wristCam: THREE.PerspectiveCamera | null = null;

    // MuJoCo world (z-up) under one y-up root.
    const root = new THREE.Group();
    root.rotation.x = -Math.PI / 2;
    scene.add(root);

    (async () => {
      try {
        const [index, sceneData, buffer] = await Promise.all([
          fetch(`${baseUrl}/index.json`).then((r) => r.json()),
          fetch(`${baseUrl}/scene.json`).then((r) => r.json() as Promise<SceneData>),
          fetch(`${baseUrl}/scene.bin`).then((r) => r.arrayBuffer())
        ]);
        if (disposed) return;
        const bodies = sceneData.bodies.map(() => {
          const g = new THREE.Group();
          root.add(g);
          return g;
        });
        bodiesRef.current = bodies;
        sceneData.geoms.forEach((geom) => {
          const geometry = buildGeometry(geom, sceneData, buffer);
          if (!geometry) return;
          const isObject = sceneData.bodies[geom.body]?.startsWith('sim_obj');
          const color = new THREE.Color(geom.rgba[0], geom.rgba[1], geom.rgba[2]);
          // The official model is printed-plastic yellow; restyle the robot to the site's greys.
          const hsl = { h: 0, s: 0, l: 0 };
          color.getHSL(hsl);
          if (!isObject && hsl.l > 0.25) color.copy(ROBOT_COLOR);
          const mesh = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({ color, roughness: isObject ? 0.5 : 0.45, metalness: isObject ? 0 : 0.15 })
          );
          mesh.position.set(geom.pos[0], geom.pos[1], geom.pos[2]);
          mesh.quaternion.copy(quatFrom(geom.quat));
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          bodies[geom.body].add(mesh);
        });
        if (sceneData.camera) {
          const c = sceneData.camera;
          wristCam = new THREE.PerspectiveCamera(c.fovy, c.aspect, 0.005, 5);
          wristCam.position.set(c.pos[0], c.pos[1], c.pos[2]);
          wristCam.quaternion.copy(quatFrom(c.quat));
          bodies[c.body].add(wristCam);
          setHasWristCam(true);
        }
        const runs = (index.runs as { slug: string; label: string; ok: boolean }[]).filter((r) => r.ok);
        setRunList(runs);
        if (runs.length > 0) {
          const first = await loadRun(runs[0].slug);
          if (disposed) return;
          playRef.current.slug = runs[0].slug;
          applyPose(first, 0);
        }
        setStatus('ready');
        // Deep link: ?run=<slug>[&speed=4] starts that command right away; &t=<s> opens it paused there.
        const params = new URLSearchParams(window.location.search);
        const wanted = params.get('run');
        if (wanted && runs.some((r) => r.slug === wanted)) {
          const speedParam = Number(params.get('speed'));
          if (SPEEDS.includes(speedParam)) {
            playRef.current.speed = speedParam;
            setSpeed(speedParam);
          }
          const at = Number(params.get('t'));
          startRef.current?.(wanted, Number.isFinite(at) && at > 0 ? at : undefined);
        }
      } catch {
        if (!disposed) setStatus('error');
      }
    })();

    let frameId = 0;
    let last = performance.now();
    let lastUi = 0;
    const animate = (now: number) => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const play = playRef.current;
      const run = runsRef.current.get(play.slug);
      if (run && play.playing) {
        play.t = Math.min(play.t + dt * play.speed, run.meta.duration);
        applyPose(run, play.t);
        if (play.t >= run.meta.duration) {
          play.playing = false;
          setPlaying(false);
        }
        if (now - lastUi > 100 || !play.playing) {
          lastUi = now;
          setTime(play.t);
        }
      }
      controls.update();
      renderer.render(scene, camera);

      // Live robot's-eye view, drawn into the inset's rectangle of the same canvas.
      const inset = insetRef.current;
      if (wristCam && inset) {
        const box = inset.getBoundingClientRect();
        const canvas = renderer.domElement.getBoundingClientRect();
        if (box.width > 0) {
          const x = box.left - canvas.left;
          const y = canvas.bottom - box.bottom;
          renderer.setScissorTest(true);
          renderer.setScissor(x, y, box.width, box.height);
          renderer.setViewport(x, y, box.width, box.height);
          renderer.setClearColor(0x0b0b0d, 1);
          renderer.render(scene, wristCam);
          renderer.setScissorTest(false);
          renderer.setViewport(0, 0, canvas.width, canvas.height);
          renderer.setClearColor(0x000000, 0);
        }
      }
    };
    frameId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          (Array.isArray(node.material) ? node.material : [node.material]).forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      container.removeChild(renderer.domElement);
    };
  }, [baseUrl, loadRun, applyPose]);

  const start = useCallback(
    async (slug: string, at?: number) => {
      const run = await loadRun(slug);
      const t = Math.min(at ?? 0, run.meta.duration);
      const play = at === undefined;
      Object.assign(playRef.current, { slug, t, playing: play });
      applyPose(run, t);
      setCurrent(run.meta);
      setTime(t);
      setPlaying(play);
    },
    [loadRun, applyPose]
  );

  startRef.current = start;

  const togglePlay = () => {
    const play = playRef.current;
    if (!current) return;
    if (play.t >= current.duration) play.t = 0;
    play.playing = !play.playing;
    setPlaying(play.playing);
  };

  const chooseSpeed = (s: number) => {
    playRef.current.speed = s;
    setSpeed(s);
  };

  const seek = (t: number) => {
    const run = current && runsRef.current.get(current.slug);
    if (!run) return;
    playRef.current.t = t;
    applyPose(run, t);
    setTime(t);
  };

  const skills = useMemo(() => current?.events.filter((e) => e.kind === 'skill') ?? [], [current]);
  const activeSkill = skills.find((e) => e.t <= time && time < (e.end ?? e.t));
  const finishedSkill = [...skills].reverse().find((e) => (e.end ?? e.t) <= time);
  const lastView = current ? [...current.views].reverse().find((v) => v.t <= time) : undefined;
  const view = lastView && time - lastView.t < SNAPSHOT_HOLD_S ? lastView : undefined;
  const said = current?.events.filter((e) => (e.kind === 'say' || e.kind === 'user') && e.t <= time).slice(-1)[0];
  const result = current?.events.find((e) => e.kind === 'result');
  const finished = Boolean(current && result && time >= result.t);

  const statusLine = finished
    ? `${result?.ok ? '✓' : '✗'} ${result?.text ?? ''}`
    : activeSkill
      ? `Running ${describeSkill(activeSkill)}…`
      : finishedSkill
        ? `${finishedSkill.ok ? '✓' : '✗'} ${finishedSkill.message}`
        : current
          ? 'Planning…'
          : 'Pick a command below';

  return (
    <div>
      <div className="relative w-full h-[340px] lg:h-[460px] bg-dark-bg">
        <div
          ref={containerRef}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
          role="img"
          aria-label={`Interactive simulation of ${title}`}
        />
        {status === 'loading' && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">Loading simulation…</p>
        )}
        {status === 'error' && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">
            Couldn&apos;t load the simulation.
          </p>
        )}

        {status === 'ready' && (
          <>
            <p className="pointer-events-none absolute top-3 left-3 max-w-[70%] rounded-lg bg-black/70 px-3 py-2 text-xs lg:text-sm text-ink">
              {current && <span className="block text-muted mb-0.5">“{current.command}”</span>}
              {statusLine}
              {said && !finished && <span className="block mt-1 text-accent">{said.kind === 'user' ? 'You' : 'Robot'}: “{said.text}”</span>}
            </p>

            {(hasWristCam || view) && (
              <figure className="pointer-events-none absolute bottom-3 right-3 w-36 lg:w-52 overflow-hidden rounded-lg border border-dark-border">
                {/* Transparent box: the live wrist-camera view is rendered into the canvas underneath it. */}
                <div ref={insetRef} className="relative aspect-[4/3]">
                  {view && (
                    <>
                      <img
                        src={`${baseUrl}/${view.image}`}
                        alt={`Wrist camera frame sent to Gemini to find ${view.query}`}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      {view.detections.map((d, i) => (
                        <span
                          key={i}
                          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent"
                          style={{ left: `${(d.u / view.width) * 100}%`, top: `${(d.v / view.height) * 100}%` }}
                          title={d.label}
                        />
                      ))}
                    </>
                  )}
                </div>
                <figcaption className="bg-black/80 px-2 py-1 text-[10px] lg:text-xs text-muted">
                  {view ? (
                    <>
                      <span className="text-accent">Snapshot sent to Gemini</span> ·{' '}
                      {view.query === '*' ? 'all objects' : view.query} ({view.detections.length} found)
                    </>
                  ) : (
                    <>Robot&apos;s view · live</>
                  )}
                </figcaption>
              </figure>
            )}

            <p className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-[10px] lg:text-xs text-body">
              Drag to rotate
            </p>
          </>
        )}
      </div>

      {/* Controls */}
      <div className="px-6 pt-4">
        <p className="eyebrow mb-3">Try a command</p>
        <div className="flex flex-wrap gap-2">
          {runList.map((run) => (
            <button
              key={run.slug}
              type="button"
              onClick={() => start(run.slug)}
              disabled={status !== 'ready'}
              aria-pressed={current?.slug === run.slug}
              className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors duration-150 cursor-target ${
                current?.slug === run.slug
                  ? 'border-accent/60 bg-accent/10 text-ink'
                  : 'border-dark-border bg-dark-bg/80 text-body hover:border-hairline-strong hover:text-ink'
              }`}
            >
              {run.label}
            </button>
          ))}
        </div>

        {current && (
          <div className="mt-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="icon-btn h-8 w-8 shrink-0 cursor-target"
                aria-label={playing ? 'Pause' : finished ? 'Replay' : 'Play'}
              >
                {playing ? '❚❚' : finished ? '↺' : '▶'}
              </button>
              <input
                type="range"
                min={0}
                max={current.duration}
                step={0.05}
                value={time}
                onChange={(e) => seek(Number(e.target.value))}
                className="flex-1 accent-[#3b82f6] cursor-target"
                aria-label="Playback position"
              />
              <span className="font-mono text-xs text-muted w-24 text-right">
                {time.toFixed(1)} / {current.duration.toFixed(0)} s
              </span>
              <div className="flex gap-1" role="group" aria-label="Playback speed">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => chooseSpeed(s)}
                    aria-pressed={speed === s}
                    className={`rounded-md px-2 py-1 font-mono text-xs cursor-target ${
                      speed === s ? 'bg-dark-elevated text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>

          </div>
        )}

        <p className="mt-4 text-xs leading-5 text-muted-soft">
          A recording, not an animation: each command ran through the robot&apos;s actual software in MuJoCo
          physics (the language-model planner, perception, inverse kinematics and the servo controller), and
          every part&apos;s pose was saved as it happened.
          {current &&
            (current.perception === 'gemini-robotics-er'
              ? ' Planning and object detection used Gemini Robotics-ER on the simulated camera.'
              : ' Object detection here uses the simulator’s ground truth.')}
        </p>
      </div>
    </div>
  );
};

export default SimReplay;
