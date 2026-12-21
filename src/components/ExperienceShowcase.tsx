import React, { useEffect, useRef, useState } from 'react';
import { FaExpand, FaPause, FaPlay } from 'react-icons/fa';

export interface ShowcaseChapter {
  /** Start time in seconds. */
  time: number;
  label: string;
  /** Small still of this part of the recording. */
  thumb?: string;
}

export interface Showcase {
  src: string;
  poster: string;
  /** Shown in the window's title bar. */
  title: string;
  alt: string;
  chapters?: ShowcaseChapter[];
}

export interface FeatureHotspot {
  /** Position on the image, in percent. */
  x: number;
  y: number;
  label: string;
  detail: string;
}

export interface ShowcaseFeature {
  image: string;
  alt: string;
  eyebrow: string;
  title: string;
  description: string;
  /** 'contain' shows the whole image on `background` (diagrams, layouts); 'cover' fills the panel (photos). */
  fit?: 'contain' | 'cover';
  background?: string;
  /** CSS object-position for 'cover' images. */
  focus?: string;
  /** Width / height of the image box. Hotspot percentages are relative to it. Default 1. */
  aspect?: number;
  hotspots?: FeatureHotspot[];
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True once the element has scrolled into view (for the entrance animation). */
function useRevealed<T extends Element>(ref: React.RefObject<T>) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || revealed) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setRevealed(true), {
      rootMargin: '0px 0px -10% 0px'
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, revealed]);
  return revealed;
}

const revealClass = (revealed: boolean) =>
  `transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${
    revealed ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-6 scale-[0.985] motion-reduce:opacity-100 motion-reduce:translate-y-0 motion-reduce:scale-100'
  }`;

/**
 * A large, framed demo recording: plays (muted, looped) while it is on screen, with
 * chapter tiles that show where the recording is and jump to each part.
 */
const ExperienceShowcase: React.FC<{ showcase: Showcase; onExpand: () => void }> = ({ showcase, onExpand }) => {
  const { src, poster, title, alt, chapters = [] } = showcase;
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const revealed = useRevealed(rootRef);
  const [inView, setInView] = useState(false);
  // Autoplay unless the reader asked for less motion; a click on play/pause overrides it.
  const [wantsPlay, setWantsPlay] = useState(() => !prefersReducedMotion());
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (inView && wantsPlay) {
      // Autoplay can be refused (e.g. iOS Low Power Mode): fall back to the play button.
      video.play().catch(() => setWantsPlay(false));
    } else {
      video.pause();
    }
  }, [inView, wantsPlay]);

  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    setTime(seconds);
    setWantsPlay(true);
  };

  const activeChapter = chapters.reduce((active, chapter, index) => (time >= chapter.time ? index : active), 0);
  const chapterEnd = (index: number) => chapters[index + 1]?.time ?? duration;

  return (
    <div ref={rootRef} className={`mt-7 ${revealClass(revealed)}`}>
      <div
        ref={frameRef}
        className="overflow-hidden rounded-xl border border-hairline-strong bg-dark-elevated shadow-[0_24px_60px_-24px_rgba(59,130,246,0.45)]"
      >
        {/* Window chrome */}
        <div className="flex items-center gap-3 border-b border-dark-border px-3 py-2.5 lg:px-4">
          <div className="hidden sm:flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#3f3f46]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#3f3f46]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#3f3f46]" />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md bg-black/50 px-3 py-1 text-xs text-muted">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="truncate font-mono">{title}</span>
          </div>
          <button
            type="button"
            onClick={() => setWantsPlay((value) => !value)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-white/10 hover:text-ink cursor-target"
            aria-label={playing ? 'Pause demo' : 'Play demo'}
          >
            {playing ? <FaPause className="h-3 w-3" /> : <FaPlay className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setWantsPlay(false);
              onExpand();
            }}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-white/10 hover:text-ink cursor-target"
            aria-label="Open demo full screen"
          >
            <FaExpand className="h-3 w-3" />
          </button>
        </div>

        <div className="relative bg-black">
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            muted
            loop
            playsInline
            preload={inView ? 'auto' : 'none'}
            aria-label={alt}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onClick={() => setWantsPlay((value) => !value)}
            className="block aspect-[2/1] w-full cursor-pointer object-cover"
          />
          {!wantsPlay && !playing && (
            <button
              type="button"
              onClick={() => setWantsPlay(true)}
              className="absolute inset-0 flex items-center justify-center bg-black/25 cursor-target"
              aria-label="Play demo"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-lg">
                <FaPlay className="ml-1 h-5 w-5" />
              </span>
            </button>
          )}
          {/* Progress, split by chapter */}
          {duration > 0 && (
            <div className="absolute inset-x-0 bottom-0 flex h-1 gap-px bg-black/40">
              {(chapters.length ? chapters : [{ time: 0, label: '' }]).map((chapter, index) => {
                const end = chapters.length ? chapterEnd(index) : duration;
                const fill = Math.min(1, Math.max(0, (time - chapter.time) / (end - chapter.time)));
                return (
                  <div key={chapter.time} className="relative h-full bg-white/15" style={{ flexGrow: end - chapter.time }}>
                    <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${fill * 100}%` }} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {chapters.length > 0 && (
        <div
          className={`mt-3 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:overflow-visible ${
            chapters.length > 3 ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-3'
          }`}
        >
          {chapters.map((chapter, index) => {
            const active = index === activeChapter;
            return (
              <button
                key={chapter.time}
                type="button"
                onClick={() => seek(chapter.time)}
                aria-current={active ? 'step' : undefined}
                className={`group w-36 shrink-0 sm:w-auto overflow-hidden rounded-lg border text-left transition-colors duration-200 cursor-target ${
                  active ? 'border-accent/70 bg-accent/10' : 'border-dark-border bg-dark-card hover:border-hairline-strong'
                }`}
              >
                {chapter.thumb && (
                  <img
                    src={chapter.thumb}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className={`block aspect-[2/1] w-full object-cover object-center transition-opacity duration-200 ${
                      active ? 'opacity-100' : 'opacity-60 group-hover:opacity-90'
                    }`}
                  />
                )}
                <span className="flex items-baseline gap-2 px-2.5 py-2">
                  <span className={`font-mono text-[10px] ${active ? 'text-accent' : 'text-muted-soft'}`}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className={`text-xs font-medium ${active ? 'text-ink' : 'text-muted'}`}>{chapter.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/**
 * A photo or diagram beside a short write-up. Numbered hotspots on the image and the
 * matching list highlight each other on hover/focus.
 */
export const FeatureCard: React.FC<{ feature: ShowcaseFeature; onExpand: () => void }> = ({ feature, onExpand }) => {
  const { image, alt, eyebrow, title, description, fit = 'cover', background = '#000000', focus, aspect = 1, hotspots = [] } = feature;
  const rootRef = useRef<HTMLDivElement>(null);
  const revealed = useRevealed(rootRef);
  const [active, setActive] = useState<number | null>(null);

  return (
    <div
      ref={rootRef}
      className={`mt-4 grid overflow-hidden rounded-xl border border-hairline-strong bg-dark-elevated/60 ${
        fit === 'cover' ? 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'md:grid-cols-2'
      } ${revealClass(revealed)}`}
    >
      <div
        className={`flex items-center justify-center ${fit === 'contain' ? 'p-4 lg:p-6' : ''}`}
        style={{ backgroundColor: background }}
      >
        {/* Box with the image's own aspect ratio, so hotspot percentages land on the image. */}
        <div className="relative w-full" style={{ aspectRatio: String(aspect) }}>
          <button
            type="button"
            onClick={onExpand}
            className="group absolute inset-0 block overflow-hidden cursor-zoom-in"
            aria-label={`Enlarge: ${alt}`}
          >
            <img
              src={image}
              alt={alt}
              loading="lazy"
              decoding="async"
              className={`h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.02] ${
                fit === 'contain' ? 'object-contain' : 'object-cover'
              }`}
              style={focus ? { objectPosition: focus } : undefined}
            />
          </button>
          {hotspots.map((spot, index) => (
            <button
              key={spot.label}
              type="button"
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(index)}
              aria-label={`${spot.label}: ${spot.detail}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 cursor-target"
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              <span
                className={`absolute inset-0 rounded-full bg-accent/50 motion-safe:animate-ping ${
                  active === index ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <span
                className={`relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-white font-mono text-[11px] font-semibold text-white shadow-lg transition-transform duration-200 ${
                  active === index ? 'scale-125 bg-accent' : 'bg-accent/85'
                }`}
              >
                {index + 1}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col justify-center p-6 lg:p-7">
        <p className="eyebrow mb-2">{eyebrow}</p>
        <h4 className="text-lg font-medium tracking-tight text-ink">{title}</h4>
        <p className="mt-2 text-sm leading-6 text-body">{description}</p>
        {hotspots.length > 0 && (
          <ol className="mt-5 space-y-1">
            {hotspots.map((spot, index) => (
              <li
                key={spot.label}
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
                className={`flex gap-3 rounded-lg px-2.5 py-2 transition-colors duration-150 ${
                  active === index ? 'bg-accent/10' : ''
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold ${
                    active === index ? 'bg-accent text-white' : 'bg-white/10 text-muted'
                  }`}
                >
                  {index + 1}
                </span>
                <span>
                  <span className="block text-sm font-medium text-ink">{spot.label}</span>
                  <span className="block text-xs leading-5 text-muted">{spot.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};

export default ExperienceShowcase;
