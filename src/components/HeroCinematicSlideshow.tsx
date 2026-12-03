import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import academicAnalyticsImg from '../assets/images/hero_academic_analytics_display_1796310463864.jpg';
import codingMathMentorshipImg from '../assets/images/hero_coding_math_mentorship_1796310464229.jpg';
import collaborativeTechImg from '../assets/images/hero_collaborative_tech_learning_1796310461356.jpg';
import digitalClassroomImg from '../assets/images/hero_digital_classroom_environment_1796310462159.jpg';
import educatorWorkspaceImg from '../assets/images/hero_modern_educator_workspace_1796310461710.jpg';

export interface HeroSlide {
  id: string;
  src: string;
  alt: string;
  label: string;
  caption: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'educator-workspace',
    src: educatorWorkspaceImg,
    alt: 'Educator coordinating curriculum schedules and digital teaching tools on an ultrawide display',
    label: 'Curriculum Planning',
    caption: 'Structured schedules, lesson objectives, and unified teaching plans',
  },
  {
    id: 'academic-analytics',
    src: academicAnalyticsImg,
    alt: 'Modern workstation displaying student academic progress charts and lesson analytics',
    label: 'Progress Analytics',
    caption: 'Real-time concept mastery, completion trends, and academic reports',
  },
  {
    id: 'collaborative-learning',
    src: collaborativeTechImg,
    alt: 'Instructor collaborating with students using laptops in a modern glass learning studio',
    label: 'Collaborative Learning',
    caption: 'Connected classroom sessions with shared digital tools and feedback',
  },
  {
    id: 'digital-campus',
    src: digitalClassroomImg,
    alt: 'Contemporary technology-enabled academic learning room with interactive display wall at dusk',
    label: 'Connected Campus',
    caption: 'Centralized oversight across educators, learners, and families',
  },
  {
    id: 'math-code-mentorship',
    src: codingMathMentorshipImg,
    alt: 'Mathematics and technology mentor guiding a student through analytical diagrams and software',
    label: 'Guided Mentorship',
    caption: 'Personalized Mathematics and Technology instruction with clear milestones',
  },
];

const SLIDE_INTERVAL_MS = 5500;

interface HeroCinematicSlideshowProps {
  children: ReactNode;
}

export function HeroCinematicSlideshow({ children }: HeroCinematicSlideshowProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [mountAllSlides, setMountAllSlides] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [failedIndices, setFailedIndices] = useState<Set<number>>(() => new Set());
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Mount and warm-decode remaining slides immediately after first paint for seamless crossfades
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMountAllSlides(true);
    }, 250);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (reducedMotion || isPaused) return;
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => {
        for (let step = 1; step <= HERO_SLIDES.length; step++) {
          const candidate = (prev + step) % HERO_SLIDES.length;
          if (!failedIndices.has(candidate)) {
            return candidate;
          }
        }
        return prev;
      });
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [reducedMotion, isPaused, failedIndices]);

  const stepSlide = (delta: number) => {
    setMountAllSlides(true);
    setActiveIndex((prev) => {
      for (let step = 1; step <= HERO_SLIDES.length; step++) {
        const candidate =
          (prev + delta * step + HERO_SLIDES.length * 2) % HERO_SLIDES.length;
        if (!failedIndices.has(candidate)) {
          return candidate;
        }
      }
      return prev;
    });
  };

  const handleSelectSlide = (index: number) => {
    setMountAllSlides(true);
    setActiveIndex(index);
  };

  const handleImageError = (index: number) => {
    setFailedIndices((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  };

  const activeSlide = HERO_SLIDES[activeIndex] ?? HERO_SLIDES[0];

  return (
    <section className="relative overflow-hidden bg-[#070D1C]">
      {/* Synchronized full-bleed atmospheric photography backdrop (tasteful dim for text contrast) */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#070E20] via-[#0C1936] to-[#0A2538]" />
        {HERO_SLIDES.map((slide, idx) => {
          const shouldMount = mountAllSlides || idx === 0 || idx === activeIndex;
          const isFailed = failedIndices.has(idx);
          const isActive = idx === activeIndex && !isFailed;
          if (!shouldMount || isFailed) return null;

          return (
            <img
              key={`bg-${slide.id}`}
              src={slide.src}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => handleImageError(idx)}
              className={`absolute inset-0 w-full h-full object-cover object-center scale-105 blur-md transition-opacity duration-1000 ease-in-out motion-reduce:transition-none ${
                isActive ? 'opacity-40' : 'opacity-0'
              }`}
            />
          );
        })}
        {/* Balanced contrast scrim ONLY to keep foreground typography crisp */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#060B18]/90 via-[#081226]/75 to-[#081226]/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060B18]/80 via-transparent to-[#060B18]/35" />
      </div>

      {/* Main Split Product Presentation Container */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: Editorial Headline, Supporting Copy & Actions */}
          <div className="lg:col-span-5">{children}</div>

          {/* Right Column: Prominent Un-Obstructed 16:9 Photographic Showcase */}
          <div className="lg:col-span-7">
            <div className="relative rounded-2xl overflow-hidden bg-[#0B1428] ring-1 ring-white/20 shadow-2xl shadow-black/50">
              {/* Crisp 16:9 photographic viewport — zero heavy dark blanket hiding the scene */}
              <div className="relative aspect-video w-full overflow-hidden">
                {HERO_SLIDES.map((slide, idx) => {
                  const shouldMount = mountAllSlides || idx === 0 || idx === activeIndex;
                  const isFailed = failedIndices.has(idx);
                  const isActive = idx === activeIndex && !isFailed;

                  if (!shouldMount || isFailed) return null;

                  return (
                    <img
                      key={slide.id}
                      src={slide.src}
                      alt={slide.alt}
                      loading={idx === 0 ? 'eager' : 'eager'}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => handleImageError(idx)}
                      className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-1000 ease-out motion-reduce:transition-none ${
                        isActive
                          ? 'opacity-100 scale-[1.02] motion-reduce:scale-100'
                          : 'opacity-0 scale-100'
                      }`}
                    />
                  );
                })}

                {/* Fallback visual if all images fail */}
                {failedIndices.size >= HERO_SLIDES.length && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-8 text-center">
                    <p className="text-sm font-medium text-slate-300">
                      ZetaHub Acad · Academic Management Platform
                    </p>
                  </div>
                )}
              </div>

              {/* Clean Footer Control & Caption Strip Below Unobstructed Photo */}
              <div className="bg-[#0B1428]/95 border-t border-white/10 px-4 py-3 sm:px-5 sm:py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-300">
                      <span className="font-mono tabular-nums shrink-0">
                        0{activeIndex + 1} / 0{HERO_SLIDES.length}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{activeSlide.label}</span>
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-slate-200 mt-0.5 truncate">
                      {activeSlide.caption}
                    </p>
                  </div>

                  {/* Interactive Slide Controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => stepSlide(-1)}
                      aria-label="Previous slide"
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-white border border-white/15 flex items-center justify-center transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPaused((p) => !p)}
                      aria-label={isPaused ? 'Resume slideshow' : 'Pause slideshow'}
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-white border border-white/15 flex items-center justify-center transition-colors"
                    >
                      {isPaused ? (
                        <Play className="w-3.5 h-3.5" />
                      ) : (
                        <Pause className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSlide(1)}
                      aria-label="Next slide"
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-white border border-white/15 flex items-center justify-center transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  className="flex items-center justify-between gap-2"
                  role="tablist"
                  aria-label="Hero showcase scenes"
                >
                  {HERO_SLIDES.map((slide, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={`tab-${slide.id}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`Show ${slide.label}`}
                        onClick={() => handleSelectSlide(idx)}
                        className="flex-1 group py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                      >
                        <span
                          className={`block h-1 rounded-full transition-all duration-300 ${
                            isActive
                              ? 'bg-sky-400'
                              : 'bg-white/20 group-hover:bg-white/45'
                          }`}
                        />
                        <span
                          className={`hidden md:block text-[11px] mt-1.5 truncate transition-colors ${
                            isActive
                              ? 'text-white font-semibold'
                              : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        >
                          {slide.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
