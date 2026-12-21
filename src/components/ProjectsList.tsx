import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { FaChevronLeft, FaChevronRight, FaCube, FaEnvelope, FaGithub, FaLinkedin, FaPlay, FaTrophy } from 'react-icons/fa';
import { SiDevpost } from 'react-icons/si';
import { Project, projects } from '../data/projects';
import { EMAIL, NEXT_COOP_TERM } from '../data/profile';
import SystemDiagram from './SystemDiagram';
import ExperienceShowcase, { FeatureCard, Showcase, ShowcaseFeature } from './ExperienceShowcase';
import brickeyeLogo from '../assets/logos/brickeye.png';
import watonomousLogo from '../assets/logos/watonomous.jpg';
import virtekLogo from '../assets/logos/virtek.png';
import watonomousHumanoid from '../assets/experience/watonomousHumanoid.jpg';
import brickeyeSensorPcb from '../assets/experience/brickeyeSensorPcb.png';

// The 3D viewer is only needed on project pages that have a model.
const ModelViewer = lazy(() => import('./ModelViewer'));
// Interactive MuJoCo replay (three.js + recorded runs); only on project pages that have one.
const SimReplay = lazy(() => import('./SimReplay'));
// Hero figure (three.js + a ~1 MB mesh); only loaded on screens wide enough to show it.
const DitherHumanoid = lazy(() => import('./DitherHumanoid'));

const WIDE_QUERY = '(min-width: 1280px)';
function useIsWide() {
  const [isWide, setIsWide] = useState(() => window.matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY);
    const onChange = () => setIsWide(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return isWide;
}

interface ProjectsListProps {
  /** default = main page, all-projects = full-width tile grid, detail = one project's full-width page */
  mode?: 'default' | 'all-projects' | 'detail';
  projectSlug?: string;
}

const projectHref = (project: Project) => `#project-${project.slug}`;

const getGithubUrl = (project: Project): string | undefined => {
  return project.githubUrl ?? project.buttons?.find((button) => button.type === 'github')?.url;
};

const getDevpostUrl = (project: Project): string | undefined => {
  if (project.devpostUrl) return project.devpostUrl;
  if (project.externalUrl?.includes('devpost.com')) return project.externalUrl;

  const devpostButton = project.buttons?.find(
    (button) => button.url.includes('devpost.com') || /devpost/i.test(button.text)
  );
  return devpostButton?.url;
};

const ProjectExternalLinks: React.FC<{ project: Project; className?: string }> = ({ project, className = '' }) => {
  const links = [
    {
      name: 'GitHub',
      url: getGithubUrl(project),
      icon: <FaGithub className="w-5 h-5" />
    },
    {
      name: 'Devpost',
      url: getDevpostUrl(project),
      icon: <SiDevpost className="w-5 h-5" />
    }
  ].filter((link): link is { name: string; url: string; icon: JSX.Element } => Boolean(link.url));

  if (links.length === 0) return null;

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {links.map((link) => (
        <a
          key={link.name}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="icon-btn cursor-target"
          title={link.name}
          aria-label={`Open ${project.title} on ${link.name}`}
        >
          {link.icon}
        </a>
      ))}
    </div>
  );
};

const BulletList: React.FC<{ items: string[]; className?: string }> = ({ items, className = 'space-y-2' }) => (
  <ul className={className}>
    {items.map((item) => (
      <li key={item} className="text-body text-sm lg:text-base leading-relaxed flex items-start">
        <span className="text-muted-soft mr-2.5 mt-[2px]">•</span>
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const TagList: React.FC<{ tags: string[]; className?: string }> = ({ tags, className = '' }) => (
  <div className={`flex flex-wrap gap-2 ${className}`}>
    {tags.map((tag) => (
      <span key={tag} className="pill">
        {tag}
      </span>
    ))}
  </div>
);

const SectionHeading: React.FC<{ id?: string; as?: 'h1' | 'h2'; children: React.ReactNode; className?: string }> = ({
  id,
  as: Tag = 'h2',
  children,
  className = ''
}) => (
  <div id={id} className={`scroll-mt-8 border-b border-dark-border pb-5 ${className}`}>
    <Tag className="text-display-sm lg:text-display-md font-medium text-ink">{children}</Tag>
  </div>
);

interface ExperienceMedia {
  type?: 'image' | 'video';
  src: string;
  alt: string;
  /** Still frame shown before a video plays. */
  poster?: string;
}

interface Experience {
  role: string;
  org: string;
  logo: string;
  date: string;
  location: string;
  focus: string;
  tags: string[];
  bullets: string[];
  /** A large framed demo recording with chapters, shown in place of small thumbnails. */
  showcase?: Showcase;
  /** Image + write-up cards shown under the showcase (hardware, photos). */
  features?: ShowcaseFeature[];
}

const experiences: Experience[] = [
  {
    role: 'Product Hardware Engineer',
    org: 'Brickeye',
    logo: brickeyeLogo,
    date: 'Sept 2026 - Dec 2026',
    location: 'North York, ON',
    focus: 'IoT Hardware / Firmware',
    tags: ['LoRaWAN', 'ChirpStack', 'ThingsBoard', 'IoT Telemetry', 'KiCAD', 'PCB Design', 'C++', 'ARM Cortex-M0'],
    bullets: [
      'Own an end-to-end LoRaWAN monitoring platform, from sensor to gateway to live 3D dashboard, tracking real-time telemetry from 100+ sensors across active construction sites and residential homes at a 100% packet delivery ratio (PDR).',
      'Designed a prototype temperature/humidity sensor PCB in KiCAD and wrote C++ firmware for its ARM Cortex-M0 data logger.',
      'Characterized sensor response to water exposure, testing detection behaviour to validate performance for leak monitoring.'
    ],
    showcase: {
      src: '/videos/brickeye/platform.mp4',
      poster: '/videos/brickeye/poster.jpg',
      title: 'LoRaWAN monitoring platform · live',
      alt: 'Demo of the LoRaWAN monitoring platform: drilling down from a portfolio of sites to a 3D site model, an exploded building, a floor plan and a live leak sensor with its telemetry',
      chapters: [
        { time: 0, label: 'Portfolio', thumb: '/videos/brickeye/ch0.jpg' },
        { time: 2.85, label: '3D site model', thumb: '/videos/brickeye/ch1.jpg' },
        { time: 9.3, label: 'Building floors', thumb: '/videos/brickeye/ch2.jpg' },
        { time: 12.3, label: 'Floor plan', thumb: '/videos/brickeye/ch3.jpg' },
        { time: 16.45, label: 'Live telemetry', thumb: '/videos/brickeye/ch4.jpg' },
        { time: 19.75, label: 'Device details', thumb: '/videos/brickeye/ch5.jpg' }
      ]
    },
    features: [
      {
        image: brickeyeSensorPcb,
        alt: 'KiCad layout of the prototype temperature/humidity sensor board',
        eyebrow: 'Hardware · KiCad',
        title: 'Temperature / humidity sensor PCB',
        description:
          'A prototype I²C sensor board I designed in KiCad, read by the ARM Cortex-M0 data logger I wrote the C++ firmware for.',
        fit: 'contain',
        background: '#001023',
        aspect: 733 / 753,
        hotspots: [
          { x: 36.2, y: 63.7, label: 'U1 · Sensirion SHT45', detail: 'Temperature and humidity sensor on I²C' },
          { x: 46.4, y: 73.7, label: 'FL1 · SF2 filter cap', detail: 'Membrane cap that shields the sensor from water and dust' },
          { x: 35.9, y: 32.5, label: 'J1 · I²C connector', detail: '4 pins: GND, 3.3 V, SDA, SCL' },
          { x: 60.0, y: 28.2, label: 'R1 · SDA pull-up', detail: 'Pulls the data line up to 3.3 V' },
          { x: 60.0, y: 55.5, label: 'R2 · SCL pull-up', detail: 'Pulls the clock line up to 3.3 V' }
        ]
      }
    ]
  },
  {
    role: 'Humanoid Perception and Firmware Developer',
    org: 'Watonomous',
    logo: watonomousLogo,
    date: 'Jan 2026 - Present',
    location: 'Waterloo, ON',
    focus: 'Robotics Perception / Firmware',
    tags: ['ROS2', 'VSLAM', 'RTAB-Map', 'GTSAM', 'Isaac Sim', 'C/C++'],
    bullets: [
      'Built a wearable 6-DOF leader arm and developed firmware to read joint angles from STS3215 serial-bus servos over half-duplex UART, collecting data to train a humanoid in Isaac Sim.',
      'Leading VSLAM development using RTAB-Map, an Intel RealSense D435i, and ROS2 for RGB-D localization and 3D mapping, and developing IMU fusion on a GTSAM factor-graph backend.',
      'Developed embedded firmware on STM32 microcontrollers, implementing HAL-based USART communication in C/C++ for reliable inter-device data exchange and robotic subsystem coordination.'
    ],
    showcase: {
      src: '/videos/watonomous/vslam.mp4',
      poster: '/videos/watonomous/poster.jpg',
      title: 'rtabmap · ROS 2 · RealSense D435i',
      alt: 'VSLAM demo at 1.5x speed: the RGB-D point-cloud map and camera trajectory built live, with the tracked visual features in an inset',
      chapters: [
        { time: 0, label: 'Live mapping', thumb: '/videos/watonomous/ch0.jpg' },
        { time: 5.85, label: 'Feature tracking', thumb: '/videos/watonomous/ch1.jpg' },
        { time: 11.05, label: 'Trajectory', thumb: '/videos/watonomous/ch2.jpg' }
      ]
    },
    features: [
      {
        image: watonomousHumanoid,
        alt: 'WATonomous humanoid robot standing on its support gantry in the team workshop',
        eyebrow: 'Platform',
        title: 'WATonomous humanoid',
        description:
          'The humanoid my perception and firmware work is for, on its support gantry in the team workshop.',
        fit: 'cover',
        aspect: 4 / 3,
        focus: '50% 53%'
      }
    ]
  },
  {
    role: 'Quality Assurance',
    org: 'Virtek Vision International',
    logo: virtekLogo,
    date: 'Jan 2026 - Apr 2026',
    location: 'Waterloo, ON',
    focus: 'Hardware / Software QA',
    tags: ['Laser Projectors', 'AI Vision Systems', 'Python', 'PowerShell', 'JIRA', 'Bitbucket'],
    bullets: [
      'Executed 1,200+ regression tests across laser projectors, camera systems running local AI vision models, desktop software, and web applications over two full validation cycles.',
      'Identified 90+ software and hardware defects in collaboration with developers using JIRA, Git, and Bitbucket.',
      'Developed 30+ reusable Python and PowerShell QA automation scripts for regression and validation testing, reducing human error and saving an estimated 8-12 hours per regression cycle.'
    ]
  }
];

const skillGroups = [
  {
    title: 'Programming',
    skills: ['C/C++', 'Python', 'JavaScript', 'PowerShell']
  },
  {
    title: 'Embedded & Hardware',
    skills: ['STM32 HAL', 'ESP32', 'Arduino', 'Raspberry Pi', 'UART / Serial', 'PCB Design', 'LoRaWAN']
  },
  {
    title: 'Robotics & Vision',
    skills: ['ROS2', 'RTAB-Map', 'GTSAM', 'Isaac Sim', 'Foxglove', 'OpenCV', 'MediaPipe', 'YOLOv8', 'PyTorch']
  },
  {
    title: 'CAD & Tools',
    skills: ['SolidWorks', 'KiCAD', 'AutoCAD', 'Git', 'Docker', 'JIRA']
  },
  {
    title: 'Manufacturing',
    skills: ['Soldering', 'Bandsaw', 'Drill Press', 'Milling Machine', 'Lathe']
  }
];

const focusTiles = [
  { title: 'Perception & SLAM', detail: 'RTAB-Map VSLAM, RealSense D435i, GTSAM IMU fusion' },
  { title: 'Computer Vision', detail: 'PyTorch CNNs, OpenCV, YOLOv8, MediaPipe' },
  { title: 'Robot Integration', detail: '5-DOF arm, 6-DOF leader arm, Isaac Sim' },
  { title: 'Embedded Firmware', detail: 'STM32 HAL, half-duplex UART servo bus, ESP32' }
];

const contactLinks = [
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/bhavyakurseja/',
    icon: <FaLinkedin className="w-4 h-4" />
  },
  {
    label: 'GitHub',
    href: 'https://github.com/BhavyaK07',
    icon: <FaGithub className="w-4 h-4" />
  }
];

const emailHref = `mailto:${EMAIL}?subject=Embedded%20Robotics%20%2F%20Computer%20Vision%20Opportunity&body=Hi%20Bhavya%2C%0A%0AI%20came%20across%20your%20portfolio%20and%20wanted%20to%20reach%20out%20about...`;

const featuredProjects = projects.filter((project) => project.featured !== false);
const cardId = (project: Project) => `project-card-${project.slug}`;

// Remembers the last project page opened, so going back to All Projects lands on that tile.
let lastViewedProjectSlug: string | null = null;

/** Project image framed per its type: photos fill the frame, logos sit on their own background. */
const ProjectImage: React.FC<{
  project: Project;
  src?: string;
  lazy?: boolean;
  className?: string;
  /** Use project.tallImage on large screens (the featured card's tall image panel). */
  tall?: boolean;
  /** Show the whole photo (no crop) over a blurred copy of itself, for the wide detail slides. */
  whole?: boolean;
}> = ({ project, src = project.image, lazy = false, className = '', tall = false, whole = false }) => {
  const contain = project.imageFit === 'contain';
  if (whole && !contain) {
    return (
      <div className={`relative flex items-center justify-center overflow-hidden bg-black ${className}`}>
        <img
          src={src}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl"
        />
        <img src={src} alt={project.title} decoding="async" className="relative h-full w-full object-contain" />
      </div>
    );
  }
  const tallSrc = tall && !contain ? project.tallImage : undefined;
  const img = (
    <img
      src={src}
      alt={project.title}
      loading={lazy ? 'lazy' : undefined}
      decoding="async"
      className={
        contain
          ? 'max-h-full max-w-full object-contain'
          : `h-full w-full object-cover ${tallSrc ? 'lg:object-top' : ''}`
      }
    />
  );
  return (
    <div
      className={`flex items-center justify-center overflow-hidden ${contain ? 'p-6' : ''} ${className}`}
      style={{ backgroundColor: contain ? project.imageBg ?? '#000000' : '#000000' }}
    >
      {tallSrc ? (
        <picture className="block h-full w-full">
          <source media="(min-width: 1024px)" srcSet={tallSrc} />
          {img}
        </picture>
      ) : (
        img
      )}
    </div>
  );
};

const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

const CaptionTrack: React.FC<{ project: Project }> = ({ project }) =>
  project.captionsUrl ? <track kind="captions" src={project.captionsUrl} srcLang="en" label="English" default /> : null;

/**
 * Card image that plays the project's demo clip while the card is hovered (mouse only).
 * The video isn't downloaded until the first hover.
 */
const ProjectPreview: React.FC<{
  project: Project;
  playing: boolean;
  lazy?: boolean;
  className?: string;
  tall?: boolean;
}> = ({ project, playing, lazy = false, className = '', tall = false }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!project.videoUrl) return;
    if (playing && !loaded) {
      setLoaded(true);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.currentTime = 0;
      video.play().catch(() => {});
    } else {
      video.pause();
      setVisible(false);
    }
  }, [playing, loaded, project.videoUrl]);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <ProjectImage project={project} lazy={lazy} tall={tall} className="absolute inset-0" />
      {project.videoUrl && loaded && (
        <video
          ref={videoRef}
          src={project.videoUrl}
          muted
          loop
          playsInline
          onPlaying={() => setVisible(true)}
          className={`absolute inset-0 h-full w-full object-cover bg-black transition-opacity duration-300 ${
            visible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <CaptionTrack project={project} />
        </video>
      )}
      {project.sim && !project.videoUrl && (
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white">
          <FaCube className="h-2.5 w-2.5" aria-hidden="true" />
          Interactive sim
        </span>
      )}
      {project.videoUrl && (
        <span
          className={`absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white transition-opacity duration-300 ${
            visible ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <FaPlay className="h-2.5 w-2.5" aria-hidden="true" />
          Video
        </span>
      )}
    </div>
  );
};

const ProjectsList: React.FC<ProjectsListProps> = ({ mode = 'default', projectSlug }) => {
  const isWide = useIsWide();
  const [mediaTab, setMediaTab] = useState<number | 'model' | 'sim'>(0);
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<ExperienceMedia | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setLightbox(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);
  const hoverHandlers = (project: Project) =>
    project.videoUrl
      ? {
          onMouseEnter: () => canHover() && setHoveredSlug(project.slug),
          onMouseLeave: () => setHoveredSlug((slug) => (slug === project.slug ? null : slug))
        }
      : {};

  const selectedProject = projects.find((project) => project.slug === projectSlug) ?? null;

  // Full-width pages start at the top (the browser can't do this itself because the
  // hash target doesn't exist until after render). Returning to All Projects from a
  // project lands on that project's tile instead.
  useEffect(() => {
    // Projects with an interactive sim open on it; the rest on their first photo.
    setMediaTab(mode === 'detail' && projects.find((p) => p.slug === projectSlug)?.sim ? 'sim' : 0);
    if (mode === 'detail') {
      window.scrollTo(0, 0);
      lastViewedProjectSlug = projectSlug ?? null;
    } else if (mode === 'all-projects') {
      const returnTile = lastViewedProjectSlug ? document.getElementById(`project-card-${lastViewedProjectSlug}`) : null;
      lastViewedProjectSlug = null;
      if (returnTile) {
        returnTile.scrollIntoView({ block: 'center' });
      } else {
        window.scrollTo(0, 0);
      }
    }
  }, [mode, projectSlug]);

  useEffect(() => {
    if (mode !== 'default') return;

    const scrollToCurrentHash = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'top') {
        window.scrollTo(0, 0);
        return;
      }
      if (!['projects', 'experience', 'skills'].includes(hash)) return;

      window.requestAnimationFrame(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    };

    scrollToCurrentHash();
    window.addEventListener('hashchange', scrollToCurrentHash);
    return () => window.removeEventListener('hashchange', scrollToCurrentHash);
  }, [mode]);

  const renderFeaturedProjects = () => (
    <div className="mt-8 space-y-6">
      {featuredProjects.map((project, index) => (
        <article
          key={project.id}
          className="card card-hover overflow-hidden"
          {...hoverHandlers(project)}
        >
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <a
              href={projectHref(project)}
              tabIndex={-1}
              aria-hidden="true"
              className={`block cursor-target ${index % 2 === 1 ? 'lg:order-2' : ''}`}
            >
              <ProjectPreview
                project={project}
                playing={hoveredSlug === project.slug}
                lazy={index > 0}
                tall
                className="aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[340px]"
              />
            </a>

            <div className="p-6 lg:p-8 flex flex-col">
              {project.award && (
                <p className="award-pill mb-4">
                  <FaTrophy className="h-3 w-3" aria-hidden="true" />
                  {project.award}
                </p>
              )}
              <a href={projectHref(project)} className="cursor-target">
                <h3 className="text-2xl font-medium tracking-tight text-ink mb-3 hover:text-accent transition-colors duration-150">
                  {project.title}
                </h3>
              </a>
              <p className="text-body leading-relaxed mb-5">{project.description}</p>

              {project.highlights && project.highlights.length > 0 && (
                <BulletList
                  items={project.highlights.filter((highlight) => !highlight.startsWith('Awarded')).slice(0, 2)}
                  className="space-y-2 mb-6"
                />
              )}

              <TagList tags={project.technologies.slice(0, 6)} />

              <div className="mt-auto pt-6 flex flex-wrap items-center gap-3">
                <a href={projectHref(project)} className="btn-primary cursor-target">
                  How it works
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </a>
                <ProjectExternalLinks project={project} />
              </div>
            </div>
          </div>
        </article>
      ))}

      <div className="flex justify-end">
        <a href="#all-projects" className="btn-secondary cursor-target">
          View all {projects.length} projects
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </a>
      </div>
    </div>
  );

  const renderProjectTiles = () => (
    <div className="mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {projects.map((project) => (
        <div
          key={project.id}
          id={cardId(project)}
          className="card card-hover flex flex-col overflow-hidden"
          {...hoverHandlers(project)}
        >
          <a href={projectHref(project)} className="block cursor-target overflow-hidden" tabIndex={-1} aria-hidden="true">
            <ProjectPreview
              project={project}
              playing={hoveredSlug === project.slug}
              lazy
              className="aspect-[16/10]"
            />
          </a>
          <div className="p-6 flex flex-1 flex-col">
            {project.award && (
              <p className="award-pill mb-3">
                <FaTrophy className="h-3 w-3" aria-hidden="true" />
                {project.award}
              </p>
            )}
            <a href={projectHref(project)} className="block cursor-target">
              <h3 className="text-lg font-medium tracking-tight text-ink mb-3 hover:text-accent transition-colors duration-150">
                {project.title}
              </h3>
            </a>
            <p className="text-sm leading-relaxed text-muted mb-4">{project.description}</p>
            <TagList tags={project.technologies.slice(0, 5)} />
            <ProjectExternalLinks project={project} className="mt-auto pt-5" />
          </div>
        </div>
      ))}
    </div>
  );

  const renderProjectDetail = (project: Project) => {
    const images = project.images && project.images.length > 0 ? project.images : [project.image];
    // Photos then the video, browsed with arrows; the 3D model stays a separate tab.
    const slideCount = images.length + (project.videoUrl ? 1 : 0);
    const slide = typeof mediaTab === 'number' ? mediaTab : 0;
    const isVideo = Boolean(project.videoUrl) && mediaTab === images.length;
    const goTo = (index: number) => setMediaTab((index + slideCount) % slideCount);
    const tabs: { key: number | 'model' | 'sim'; label: string }[] = [
      ...(project.sim ? [{ key: 'sim' as const, label: 'Interactive Sim' }] : []),
      { key: 0, label: project.videoUrl ? 'Photos & Video' : 'Photos' },
      ...(project.model ? [{ key: 'model' as const, label: '3D Model' }] : [])
    ];
    const arrowClass =
      'absolute top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors duration-150 cursor-target';

    const position = projects.findIndex((p) => p.slug === project.slug);
    const previous = projects[(position - 1 + projects.length) % projects.length];
    const next = projects[(position + 1) % projects.length];

    return (
      <>
        <article className="card rounded-2xl overflow-hidden">
          <div className="relative bg-dark-bg">
            {mediaTab === 'sim' && project.sim ? (
              <Suspense fallback={<div className="h-[340px] lg:h-[460px]" />}>
                <SimReplay baseUrl={project.sim.baseUrl} title={project.title} />
              </Suspense>
            ) : mediaTab === 'model' && project.model ? (
              <Suspense fallback={<div className="h-72 lg:h-[420px]" />}>
                <ModelViewer
                  url={project.model.url}
                  format={project.model.format}
                  color={project.model.color}
                  caption={project.model.caption}
                  title={project.title}
                />
              </Suspense>
            ) : isVideo ? (
              <video
                key={project.videoUrl}
                src={project.videoUrl}
                autoPlay
                muted
                loop
                controls
                playsInline
                className="block h-80 lg:h-[520px] w-full object-contain bg-black"
              >
                <CaptionTrack project={project} />
              </video>
            ) : (
              <ProjectImage project={project} src={images[slide] ?? project.image} whole className="h-80 lg:h-[520px]" />
            )}

            {typeof mediaTab === 'number' && slideCount > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => goTo(slide - 1)}
                  className={`${arrowClass} left-3`}
                  aria-label="Previous photo or video"
                >
                  <FaChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => goTo(slide + 1)}
                  className={`${arrowClass} right-3`}
                  aria-label="Next photo or video"
                >
                  <FaChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex gap-2">
                  {Array.from({ length: slideCount }, (_, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => goTo(index)}
                      aria-label={project.videoUrl && index === images.length ? 'Show video' : `Show photo ${index + 1}`}
                      aria-current={slide === index}
                      className={`h-2 rounded-full transition-all duration-150 cursor-target ${
                        slide === index ? 'w-5 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {tabs.length > 1 && (
            <div className="px-6 pt-4 flex flex-wrap gap-2" role="tablist" aria-label="Project media">
              {tabs.map((tab) => {
                const selected =
                  typeof tab.key === 'number' ? typeof mediaTab === 'number' : tab.key === mediaTab;
                return (
                  <button
                    key={String(tab.key)}
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setMediaTab(tab.key)}
                    className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-150 cursor-target ${
                      selected ? 'bg-dark-elevated text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="p-6 lg:p-8">
            {project.award && (
              <p className="award-pill mb-4">
                <FaTrophy className="h-3 w-3" aria-hidden="true" />
                {project.award}
              </p>
            )}
            <h1 className="text-display-sm lg:text-display-md font-medium text-ink mb-8">{project.title}</h1>
            <div className="mb-8">
              <p className="eyebrow mb-3">Overview</p>
              <p className="text-body text-base leading-relaxed">{project.description}</p>
            </div>

            {project.pipeline && project.pipeline.length > 0 && (
              <div className="mb-8">
                <p className="eyebrow mb-3">How It Works</p>
                <SystemDiagram steps={project.pipeline} />
              </div>
            )}

            {project.highlights && project.highlights.length > 0 && (
              <div className="mb-8">
                <p className="eyebrow mb-3">What I Built</p>
                <BulletList
                  items={project.award ? project.highlights.filter((h) => !h.startsWith('Awarded')) : project.highlights}
                />
              </div>
            )}

            <div className="mb-6">
              <p className="eyebrow mb-3">Technologies Used</p>
              <TagList tags={project.technologies} />
            </div>

            <ProjectExternalLinks project={project} />
          </div>
        </article>

        {/* Browse between projects without going back to the list */}
        <nav className="mt-6 grid grid-cols-2 gap-4" aria-label="More projects">
          {[
            { label: 'Previous', project: previous, align: 'text-left', arrow: 'M15 19l-7-7 7-7' },
            { label: 'Next', project: next, align: 'text-right', arrow: 'M9 5l7 7-7 7' }
          ].map((item) => (
            <a
              key={item.label}
              href={projectHref(item.project)}
              className={`group card card-hover p-5 lg:p-6 cursor-target ${item.align}`}
            >
              <span className={`eyebrow flex items-center gap-1 ${item.label === 'Next' ? 'justify-end' : ''}`}>
                {item.label === 'Previous' && (
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.arrow} />
                  </svg>
                )}
                {item.label} project
                {item.label === 'Next' && (
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.arrow} />
                  </svg>
                )}
              </span>
              <span className="mt-2 block text-sm lg:text-base font-medium text-ink group-hover:text-accent transition-colors duration-150">
                {item.project.title.split(' - ')[0]}
              </span>
            </a>
          ))}
        </nav>
      </>
    );
  };

  if (mode === 'detail' && selectedProject) {
    return <div className="mx-auto max-w-6xl px-4 lg:px-8 py-8 lg:py-12">{renderProjectDetail(selectedProject)}</div>;
  }

  if (mode === 'all-projects') {
    return (
      <div className="mx-auto max-w-6xl px-4 lg:px-8 py-8 lg:py-12">
        <a
          href="#projects"
          className="text-link inline-flex items-center gap-1 text-sm cursor-target"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to home
        </a>
        <SectionHeading id="all-projects" as="h1" className="mt-6">All projects</SectionHeading>
        {renderProjectTiles()}
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 pt-16 lg:pt-8 mt-16">
      <section className="mb-24 max-w-4xl xl:max-w-6xl">
        <div className="xl:flex xl:items-center xl:gap-4">
          <div className="max-w-4xl xl:flex-1">
            <p className="eyebrow mb-4">Bhavya Kurseja</p>
            <h1 className="text-4xl leading-[1.1] tracking-[-0.02em] lg:text-display-lg font-medium text-ink mb-6">
              Mechatronics student building robot perception and embedded systems.
            </h1>
            <p className="text-lg leading-8 text-body max-w-3xl">
              I build across firmware, hardware, and software, with projects focused on real devices,
              controls, sensing, and practical hardware-software integration.
            </p>

            {/* Phones have no sidebar, so show availability here. */}
            <p className="lg:hidden mt-6 inline-flex items-center gap-2 rounded-full border border-dark-border bg-dark-card/80 px-3.5 py-1.5 text-sm text-ink">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              {NEXT_COOP_TERM ? `Open to ${NEXT_COOP_TERM} co-op` : 'Open to co-op opportunities'}
            </p>
          </div>

          {/* Dithered Unitree G1 that turns toward the cursor; wide screens only, where there is room beside the text. */}
          {isWide && (
            <Suspense fallback={<div className="shrink-0 w-[340px] h-[400px] -my-12" />}>
              <DitherHumanoid className="shrink-0 w-[340px] h-[400px] -my-12" />
            </Suspense>
          )}
        </div>

        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {focusTiles.map((tile) => (
            <div key={tile.title} className="card card-hover p-5">
              <p className="text-sm font-medium text-ink">{tile.title}</p>
              <p className="text-xs leading-5 text-muted mt-2">{tile.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <SectionHeading id="projects" className="mb-2">Featured projects</SectionHeading>
      {renderFeaturedProjects()}

      <SectionHeading id="experience" className="mt-24">Experience</SectionHeading>

      <div className="mt-8 relative">
        <div className="absolute left-3 top-3 bottom-3 hidden md:block w-px bg-dark-border" />
        <div className="space-y-6">
          {experiences.map((experience) => (
            <article key={`${experience.org}-${experience.role}`} className="relative md:pl-10">
              <div className="absolute left-0 top-7 hidden md:flex h-6 w-6 items-center justify-center rounded-full border border-dark-border bg-dark-bg">
                <span className="h-2 w-2 rounded-full bg-muted" />
              </div>

              <div className="card card-hover p-6 lg:p-8">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-4">
                  <div className="flex items-start gap-4">
                    <img
                      src={experience.logo}
                      alt={`${experience.org} logo`}
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-12 lg:h-14 lg:w-14 shrink-0 rounded-lg object-contain bg-white"
                    />
                    <div>
                      <p className="eyebrow mb-2">{experience.focus}</p>
                      <h3 className="text-lg lg:text-xl font-medium tracking-tight text-ink">{experience.role}</h3>
                      <p className="text-body">{experience.org}</p>
                    </div>
                  </div>
                  <div className="lg:text-right">
                    <p className="text-sm font-medium text-body">{experience.date}</p>
                    <p className="text-sm text-muted-soft">{experience.location}</p>
                  </div>
                </div>

                <TagList tags={experience.tags} className="mb-5" />
                <BulletList items={experience.bullets} />

                {experience.showcase && (
                  <ExperienceShowcase
                    showcase={experience.showcase}
                    onExpand={() =>
                      setLightbox({
                        type: 'video',
                        src: experience.showcase!.src,
                        poster: experience.showcase!.poster,
                        alt: experience.showcase!.alt
                      })
                    }
                  />
                )}

                {experience.features?.map((feature) => (
                  <FeatureCard
                    key={feature.title}
                    feature={feature}
                    onExpand={() => setLightbox({ src: feature.image, alt: feature.alt })}
                  />
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 cursor-zoom-out"
        >
          {lightbox.type === 'video' ? (
            <video
              src={lightbox.src}
              poster={lightbox.poster}
              autoPlay
              muted
              loop
              controls
              playsInline
              onClick={(event) => event.stopPropagation()}
              className="max-h-[90vh] max-w-full rounded-lg bg-black cursor-auto"
            />
          ) : (
            <img src={lightbox.src} alt={lightbox.alt} className="max-h-[90vh] max-w-full rounded-lg object-contain" />
          )}
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-xl text-white hover:bg-black/80 cursor-target"
            aria-label="Close photo"
          >
            ×
          </button>
        </div>
      )}

      <SectionHeading id="skills" className="mt-24">Skills</SectionHeading>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        {skillGroups.map((group, index) => (
          <div
            key={group.title}
            className={`card card-hover p-6 ${
              skillGroups.length % 2 === 1 && index === skillGroups.length - 1 ? 'md:col-span-2' : ''
            }`}
          >
            <h3 className="eyebrow mb-4">{group.title}</h3>
            <TagList tags={group.skills} />
          </div>
        ))}
      </div>

      <section className="card mt-24 p-6 lg:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div>
          <p className="eyebrow mb-3">Education</p>
          <h2 className="text-xl lg:text-2xl font-medium tracking-tight text-ink">University of Waterloo</h2>
          <p className="text-body mt-2">
            Bachelor of Applied Science in Honours Mechatronics Engineering (Co-op Program)
          </p>
        </div>
        <p className="text-muted text-sm md:text-right shrink-0">
          Sept 2025 - Present
          <br className="hidden md:block" />
          <span className="md:hidden"> | </span>
          Waterloo, ON
        </p>
      </section>

      {/* Contact card: dark surface with a faint accent wash */}
      <section id="contact" className="scroll-mt-8 mt-24 pb-4">
        <div className="card border-accent/25 bg-gradient-to-br from-accent/[0.08] via-dark-card/80 to-dark-card/80 p-8 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-8 lg:items-center">
            <div>
              <p className="eyebrow mb-3">Contact</p>
              <h2 className="text-display-sm lg:text-display-md font-medium text-ink mb-4">Let&apos;s build real systems.</h2>
              <p className="text-lg leading-8 text-body">
                I&apos;m open to co-op opportunities in embedded robotics, computer vision, and
                hardware-software integration.
              </p>
            </div>

            <div>
              <a
                href={emailHref}
                className="btn-primary mb-3 h-11 w-full cursor-target"
              >
                <FaEnvelope className="w-4 h-4" />
                Email me
              </a>
              <p className="mb-4 text-center text-xs text-muted-soft font-mono select-all">{EMAIL}</p>

              <div className="grid grid-cols-2 gap-2">
                {contactLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary h-11 cursor-target"
                  >
                    {link.icon}
                    <span>{link.label}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default ProjectsList;
