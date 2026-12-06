import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { VISUAL_ASSETS } from '../lib/visualAssets';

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
    src: VISUAL_ASSETS.heroWorkspace.src,
    alt: VISUAL_ASSETS.heroWorkspace.alt,
    label: 'Curriculum Planning',
    caption: 'Structured schemes of work, lesson objectives, and unified teaching plans',
  },
  {
    id: 'academic-analytics',
    src: VISUAL_ASSETS.educatorAnalytics.src,
    alt: VISUAL_ASSETS.educatorAnalytics.alt,
    label: 'Progress Analytics',
    caption: 'Real-time concept mastery, completion trends, and official monthly reports',
  },
  {
    id: 'collaborative-learning',
    src: VISUAL_ASSETS.mentorshipSession.src,
    alt: VISUAL_ASSETS.mentorshipSession.alt,
    label: 'Collaborative Learning',
    caption: 'Connected classroom sessions with live activity capture and mentor feedback',
  },
  {
    id: 'digital-campus',
    src: VISUAL_ASSETS.programmingLab.src,
    alt: VISUAL_ASSETS.programmingLab.alt,
    label: 'Technology & Coding',
    caption: 'Hands-on programming, cybersecurity, digital media, and emerging tech tracks',
  },
  {
    id: 'math-code-mentorship',
    src: VISUAL_ASSETS.mathematicsStudy.src,
    alt: VISUAL_ASSETS.mathematicsStudy.alt,
    label: 'Academic Excellence',
    caption: 'Personalized Mathematics and STEM instruction aligned to global frameworks',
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
    <section className="relative z-0 overflow-hidden bg-[#172033]">
      {/* Synchronized full-bleed atmospheric backdrop in Deep Navy & Deep Purple */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#172033] via-[#27194E] to-[#4C1D95]" />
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
              className={`absolute inset-0 w-full h-full object-cover object-center scale-105 blur-sm transition-opacity duration-1000 ease-in-out motion-reduce:transition-none ${
                isActive ? 'opacity-40' : 'opacity-0'
              }`}
            />
          );
        })}
        <div className="absolute inset-0 bg-gradient-to-r from-[#172033]/92 via-[#1E1B4B]/78 to-[#4C1D95]/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/85 via-transparent to-[#172033]/30" />
        <div className="absolute -bottom-32 -left-24 w-96 h-96 rounded-full bg-[#6D28D9]/30 blur-3xl" />
        <div className="absolute -top-24 right-1/4 w-72 h-72 rounded-full bg-[#F97316]/15 blur-3xl" />
      </div>

      {/* Main Split Product Presentation Container */}
      <div className="relative z-10 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-8 lg:gap-12 items-center">
          {/* Left Column: Editorial Headline, Supporting Copy & Actions */}
          <div className="lg:col-span-5">{children}</div>

          {/* Right Column: Crisp 16:9 Photographic Showcase */}
          <div className="lg:col-span-7">
            <div className="relative rounded-2xl overflow-hidden bg-[#172033] ring-1 ring-white/20 shadow-[0_24px_60px_-15px_rgba(10,14,28,0.75)]">
              <div className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-[#172033] via-[#4C1D95] to-[#6D28D9]">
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
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => handleImageError(idx)}
                      className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-1000 ease-out motion-reduce:transition-none ${
                        isActive
                          ? 'opacity-100 scale-[1.015] motion-reduce:scale-100'
                          : 'opacity-0 scale-100'
                      }`}
                    />
                  );
                })}

                {failedIndices.size >= HERO_SLIDES.length && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#172033] via-[#4C1D95] to-[#6D28D9] p-8 text-center">
                    <p className="text-sm font-medium text-[#F3E8FF]">
                      ZetaHub Acad · Academic Management Platform
                    </p>
                  </div>
                )}
              </div>

              {/* Footer Control & Caption Strip */}
              <div className="bg-[#172033]/96 border-t border-white/10 px-3.5 py-3 sm:px-5 sm:py-4 space-y-2.5 sm:space-y-3">
                <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                      <span className="font-mono tabular-nums shrink-0">
                        0{activeIndex + 1} / 0{HERO_SLIDES.length}
                      </span>
                      <span aria-hidden="true" className="text-white/40">
                        ·
                      </span>
                      <span className="truncate text-[#DDD6FE]">{activeSlide.label}</span>
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-slate-100 mt-0.5 line-clamp-2 sm:truncate">
                      {activeSlide.caption}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end min-[380px]:self-auto">
                    <button
                      type="button"
                      onClick={() => stepSlide(-1)}
                      aria-label="Previous slide"
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-lg bg-white/8 hover:bg-[#6D28D9] text-white border border-white/15 flex items-center justify-center transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPaused((p) => !p)}
                      aria-label={isPaused ? 'Resume slideshow' : 'Pause slideshow'}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-lg bg-white/8 hover:bg-[#6D28D9] text-white border border-white/15 flex items-center justify-center transition-colors"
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
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-lg bg-white/8 hover:bg-[#6D28D9] text-white border border-white/15 flex items-center justify-center transition-colors"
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
                        className="flex-1 group py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FB923C]"
                      >
                        <span
                          className={`block h-1 rounded-full transition-all duration-300 ${
                            isActive
                              ? 'bg-[#F97316]'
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
