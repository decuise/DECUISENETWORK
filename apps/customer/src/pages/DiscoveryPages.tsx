import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FoodCategory, MenuItem, Restaurant } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

const CATEGORY_PILLS: Array<{ label: string; cuisine: string; match?: string[]; icon: string; image?: string }> = [
  { label: 'All', cuisine: '', icon: 'restaurant', image: '/categories/all-foods.jpg' },
  { label: 'Biryani', cuisine: 'Biryani', match: ['biryani', 'biriyani', 'dum', 'hyderabadi', 'pulao', 'mandi'], icon: 'rice_bowl', image: '/categories/biryani.jpg' },
  { label: 'Fast Food', cuisine: 'Fast Food', match: ['fast food', 'pizza', 'burger', 'ramen'], icon: 'fastfood', image: '/categories/fast-food.jpg' },
  { label: 'Tiffins', cuisine: 'South Indian', match: ['south indian', 'tiffin', 'dosa', 'idli', 'vada', 'poori', 'pongal', 'uthappam', 'breakfast'], icon: 'breakfast_dining', image: '/categories/tiffins.jpg' },
  { label: 'Chinese', cuisine: 'Chinese', match: ['chinese', 'noodle', 'chowmein', 'fried rice', 'manchurian', 'momo', 'chilli'], icon: 'ramen_dining', image: '/categories/chinese.jpg' },
  { label: 'Rolls', cuisine: 'Rolls', match: ['roll', 'wrap', 'shawarma', 'kathi', 'frankie'], icon: 'lunch_dining', image: '/categories/rolls.jpg' },
  { label: 'Thalis', cuisine: 'Thali', match: ['thali', 'meal', 'andhra meal', 'veg meal', 'combo', 'homely'], icon: 'dinner_dining', image: '/categories/thalis.jpg' },
  { label: 'Kebabs', cuisine: 'Kebabs', match: ['kebab', 'tandoor', 'grill', 'bbq', 'mandi', 'tikka', 'wings'], icon: 'outdoor_grill', image: '/categories/kebabs.jpg' },
  { label: 'Snacks', cuisine: 'Street Food', match: ['street food', 'snack', 'chaat', 'samosa', 'pav bhaji', 'vada pav', 'pani puri', 'chole'], icon: 'bakery_dining', image: '/categories/snacks.jpg' },
  { label: 'Desserts', cuisine: 'Desserts', match: ['dessert', 'cake', 'pastry', 'sweet', 'mithai', 'gulab jamun', 'brownie', 'waffle'], icon: 'cake', image: '/categories/desserts.jpg' },
  { label: 'Ice Cream', cuisine: 'Ice Cream', match: ['ice cream', 'gelato', 'sundae', 'kulfi', 'frozen'], icon: 'icecream', image: '/categories/ice-cream.jpg' },
  { label: 'Beverages', cuisine: 'Beverages', match: ['beverage', 'shake', 'milkshake', 'juice', 'lassi', 'smoothie', 'cold coffee', 'drink'], icon: 'local_cafe', image: '/categories/beverages.jpg' },
  { label: 'Bakery', cuisine: 'Bakery', match: ['bakery', 'cafe', 'coffee', 'sandwich', 'croissant', 'cupcake', 'donut', 'doughnut'], icon: 'storefront', image: '/categories/bakery.jpg' },
  { label: 'Healthy', cuisine: 'Healthy', match: ['healthy', 'salad', 'diet', 'protein', 'keto', 'fit', 'oat'], icon: 'eco', image: '/categories/healthy.jpg' },
  { label: 'Bowls', cuisine: 'Bowls', match: ['bowl', 'bowls', 'rice bowl', 'buddha', 'poke', 'khichdi'], icon: 'bowl_food', image: '/categories/bowls.jpg' },
  { label: 'Multi Cuisine', cuisine: 'Multi Cuisine', match: ['multi', 'continental', 'italian', 'chinese', 'indian', 'north indian', 'south indian'], icon: 'dinner_dining', image: '/categories/multi-cuisine.jpg' },
];

type SortKey = 'default' | 'rating' | 'eta';

interface BannerCanvasElement {
  id: string;
  name?: string;
  type: 'text' | 'button' | 'image' | 'badge' | 'shape';
  x: number;
  y: number;
  w: number;
  h: number;
  zIndex: number;
  hidden?: boolean;
  text?: string;
  color?: string;
  bgColor?: string;
  fontSize?: number;
  fontFamily?: 'sans' | 'display' | 'serif' | 'mono' | 'script';
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
  italic?: boolean;
  underline?: boolean;
  uppercase?: boolean;
  letterSpacing?: number;
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  textShadow?: boolean;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  opacity?: number;
  rotation?: number;
  flipH?: boolean;
  flipV?: boolean;
  ctaTarget?: string;
  imageUrl?: string;
  objectFit?: 'cover' | 'contain';
  brightness?: number;
  contrast?: number;
  saturate?: number;
  blur?: number;
  grayscale?: number;
  shapeKind?: 'rect' | 'circle' | 'line';
  shadow?: boolean;
  animation?: 'none' | 'fade' | 'slide-up' | 'slide-left' | 'slide-right' | 'zoom' | 'float' | 'pulse' | 'bounce' | 'spin-slow';
  animDuration?: number;
  animDelay?: number;
}

interface BannerCanvasData {
  version: 1;
  height: number;
  borderRadius: number;
  bgMode: 'solid' | 'gradient';
  bgColor: string;
  bgColor2: string;
  gradientAngle: number;
  bgImageUrl?: string;
  bgImageOpacity?: number;
  bgBlur?: number;
  bgBrightness?: number;
  elements: BannerCanvasElement[];
}

interface HomeBannerConfig {
  enabled: boolean;
  headline: string;
  subtitle?: string | null;
  badge_text?: string | null;
  cta_label: string;
  cta_target: string;
  bg_color: string;
  text_color: string;
  accent_color: string;
  image_url?: string | null;
  canvas?: BannerCanvasData | null;
}

const CUSTOMER_BANNER_ANIM_CSS = `
@keyframes decuiseBannerFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes decuiseBannerSlideUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
@keyframes decuiseBannerSlideLeft { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }
@keyframes decuiseBannerSlideRight { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: translateX(0); } }
@keyframes decuiseBannerZoom { from { opacity: 0; transform: scale(0.82); } to { opacity: 1; transform: scale(1); } }
@keyframes decuiseBannerFloat { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-7px); } }
@keyframes decuiseBannerPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }
@keyframes decuiseBannerBounce { 0%, 100% { transform: translateY(0); } 40% { transform: translateY(-8px); } 65% { transform: translateY(-3px); } }
@keyframes decuiseBannerSpinSlow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
`;

function getBannerFontCss(family?: BannerCanvasElement['fontFamily']): string {
  switch (family) {
    case 'display':
      return '"Plus Jakarta Sans", system-ui, sans-serif';
    case 'serif':
      return 'Georgia, "Times New Roman", serif';
    case 'mono':
      return 'ui-monospace, SFMono-Regular, monospace';
    case 'script':
      return '"Brush Script MT", "Segoe Script", cursive';
    default:
      return 'system-ui, -apple-system, sans-serif';
  }
}

function getBannerImgFilterCss(el: BannerCanvasElement): string | undefined {
  const parts: string[] = [];
  if ((el.brightness ?? 100) !== 100) parts.push(`brightness(${el.brightness}%)`);
  if ((el.contrast ?? 100) !== 100) parts.push(`contrast(${el.contrast}%)`);
  if ((el.saturate ?? 100) !== 100) parts.push(`saturate(${el.saturate}%)`);
  if ((el.blur ?? 0) > 0) parts.push(`blur(${el.blur}px)`);
  if ((el.grayscale ?? 0) > 0) parts.push(`grayscale(${el.grayscale}%)`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function getBannerAnimStyle(el: BannerCanvasElement): React.CSSProperties {
  const anim = el.animation || 'none';
  if (anim === 'none') return {};
  const dur = el.animDuration && el.animDuration > 0 ? el.animDuration : anim === 'float' ? 3 : anim === 'spin-slow' ? 12 : 0.7;
  const delay = el.animDelay && el.animDelay >= 0 ? el.animDelay : 0;
  switch (anim) {
    case 'fade':
      return { animation: `decuiseBannerFade ${dur}s ease-out ${delay}s both` };
    case 'slide-up':
      return { animation: `decuiseBannerSlideUp ${dur}s ease-out ${delay}s both` };
    case 'slide-left':
      return { animation: `decuiseBannerSlideLeft ${dur}s ease-out ${delay}s both` };
    case 'slide-right':
      return { animation: `decuiseBannerSlideRight ${dur}s ease-out ${delay}s both` };
    case 'zoom':
      return { animation: `decuiseBannerZoom ${dur}s cubic-bezier(0.22,1,0.36,1) ${delay}s both` };
    case 'float':
      return { animation: `decuiseBannerFloat ${dur}s ease-in-out ${delay}s infinite` };
    case 'pulse':
      return { animation: `decuiseBannerPulse ${dur}s ease-in-out ${delay}s infinite` };
    case 'bounce':
      return { animation: `decuiseBannerBounce ${Math.max(dur, 1.2)}s ease-in-out ${delay}s infinite` };
    case 'spin-slow':
      return { animation: `decuiseBannerSpinSlow ${Math.max(dur, 3)}s linear ${delay}s infinite` };
    default:
      return {};
  }
}

const DEFAULT_HOME_BANNER: HomeBannerConfig = {
  enabled: true,
  headline: 'Craving something fresh? Order in minutes.',
  subtitle: null,
  badge_text: null,
  cta_label: 'Explore Kitchens',
  cta_target: '#featured',
  bg_color: '#181512',
  text_color: '#FAF7F2',
  accent_color: '#E63E0E',
  image_url: null,
};

const RestaurantFoodCarousel: React.FC<{
  images: string[];
  fallbackCover?: string | null;
  alt: string;
}> = ({ images, fallbackCover, alt }) => {
  const slides = images.length > 0 ? images.slice(0, 7) : fallbackCover ? [fallbackCover] : [];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
    if (slides.length <= 1) return;
    const t = setInterval(() => {
      setIdx((prev) => (prev + 1) % slides.length);
    }, 3000);
    return () => clearInterval(t);
  }, [slides.length]);

  if (slides.length === 0) {
    return (
      <div className="w-full h-full bg-brand-dark flex items-center justify-center">
        <span className="material-symbols-outlined text-[48px] text-brand-yellow/80" aria-hidden="true">
          restaurant
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {slides.map((src, i) => (
        <img
          key={`${i}-${src.slice(0, 24)}`}
          src={src}
          alt={alt}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 group-hover:scale-105 ${
            i === idx ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />
      ))}
      {slides.length > 1 && (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1">
          {slides.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/55'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const HomeDiscoveryPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [menuSearchMap, setMenuSearchMap] = useState<Record<string, string>>({});
  const [menuImagesMap, setMenuImagesMap] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(params.get('q') || '');
  const [cuisine, setCuisine] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [rating4Plus, setRating4Plus] = useState(false);
  const [fastOnly, setFastOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [homeBanner, setHomeBanner] = useState<HomeBannerConfig>(DEFAULT_HOME_BANNER);
  const categoryScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<HomeBannerConfig>('/api/v1/public/home-banner')
      .then((res) => {
        if (!cancelled && res.data) {
          setHomeBanner({ ...DEFAULT_HOME_BANNER, ...res.data });
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_HOME_BANNER if endpoint unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const scrollCategories = (direction: 'left' | 'right') => {
    categoryScrollRef.current?.scrollBy({
      left: direction === 'left' ? -360 : 360,
      behavior: 'smooth',
    });
  };

  const activePill = CATEGORY_PILLS.find((p) => p.cuisine === cuisine);

  const load = async (qVal = query, openVal = openOnly) => {
    setLoading(true);
    try {
      const res = await apiClient.get<Restaurant[]>('/api/v1/restaurants', {
        q: qVal,
        open_only: openVal ? 'true' : undefined,
      });
      const list = res.data ?? [];
      setRestaurants(list);

      // Index each restaurant's actual menu category & item names so category filters match added recipes
      if (list.length > 0) {
        const entries = await Promise.allSettled(
          list.map(async (r) => {
            const mRes = await apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(`/api/v1/restaurants/${r.id}/menu`);
            const availableItems = (mRes.data?.items ?? []).filter((it) => it.is_available !== false);
            const catNames = (mRes.data?.categories ?? []).map((c) => c.name).join(' ');
            const itemNames = availableItems
              .map((it) => `${it.name} ${it.description || ''}`)
              .join(' ');
            const foodImages = Array.from(
              new Set(
                availableItems
                  .map((it) => (it.image_url || '').trim())
                  .filter(Boolean)
              )
            ).slice(0, 7);
            return [r.id, `${catNames} ${itemNames}`, foodImages] as const;
          })
        );
        const nextMap: Record<string, string> = {};
        const nextImages: Record<string, string[]> = {};
        for (const entry of entries) {
          if (entry.status === 'fulfilled') {
            nextMap[entry.value[0]] = entry.value[1];
            nextImages[entry.value[0]] = entry.value[2];
          }
        }
        setMenuSearchMap(nextMap);
        setMenuImagesMap(nextImages);
      } else {
        setMenuSearchMap({});
        setMenuImagesMap({});
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qParam = params.get('q') || '';
    setQuery(qParam);
    void load(qParam, openOnly);
  }, [params, openOnly]);

  const isSearching = Boolean(query.trim());

  const filteredRestaurants = useMemo(() => {
    let list = [...restaurants];
    // On default home browsing (no search), show only online kitchens.
    // When the user searches, show both online and offline kitchens (labeled Offline).
    if (!isSearching) {
      list = list.filter((r) => r.is_open);
    }
    if (activePill?.cuisine) {
      const terms = activePill.match ?? [activePill.cuisine.toLowerCase()];
      list = list.filter((r) => {
        const hay = `${r.cuisine_types.join(' ')} ${r.name} ${r.description || ''} ${menuSearchMap[r.id] || ''}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      });
    }
    if (rating4Plus) list = list.filter((r) => r.rating_avg >= 4.0);
    if (fastOnly) list = list.filter((r) => r.estimated_prep_minutes <= 30);
    if (sortBy === 'rating') list.sort((a, b) => b.rating_avg - a.rating_avg);
    else if (sortBy === 'eta') list.sort((a, b) => a.estimated_prep_minutes - b.estimated_prep_minutes);
    return list;
  }, [restaurants, isSearching, activePill, menuSearchMap, rating4Plus, fastOnly, sortBy]);

  const hasActiveFilters = Boolean(cuisine || openOnly || fastOnly || rating4Plus || sortBy !== 'default');

  const resetAllFilters = () => {
    setCuisine('');
    setOpenOnly(false);
    setFastOnly(false);
    setRating4Plus(false);
    setSortBy('default');
  };

  return (
    <div>
      {/* "What's on your mind?" Category Strip (Single-Row Carousel with Desktop Arrows) */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md mb-3">
          <h2 className="font-headline text-headline-sm md:text-headline-md text-brand-dark">What&apos;s on your mind?</h2>
          <div className="flex items-center gap-3">
            {cuisine && (
              <button
                type="button"
                onClick={() => setCuisine('')}
                className="font-label text-label-sm text-brand-purple hover:underline"
              >
                Clear category
              </button>
            )}
            <div className="hidden lg:flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollCategories('left')}
                aria-label="Scroll categories left"
                className="w-8 h-8 rounded-full border border-brand-light bg-surface hover:bg-surface-subtle hover:border-brand-dark flex items-center justify-center text-brand-dark transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
              </button>
              <button
                type="button"
                onClick={() => scrollCategories('right')}
                aria-label="Scroll categories right"
                className="w-8 h-8 rounded-full border border-brand-light bg-surface hover:bg-surface-subtle hover:border-brand-dark flex items-center justify-center text-brand-dark transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
              </button>
            </div>
          </div>
        </div>

        <div
          ref={categoryScrollRef}
          className="flex items-start gap-3 md:gap-5 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {CATEGORY_PILLS.map((cat) => {
            const active = cuisine === cat.cuisine;
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => setCuisine(cat.cuisine)}
                className="group shrink-0 w-[82px] sm:w-[92px] lg:w-[108px] flex flex-col items-center justify-start gap-1.5 bg-transparent py-1 transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none"
              >
                {cat.image ? (
                  <>
                    <span
                      className={`w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center transition-all duration-150 ${
                        active
                          ? 'bg-brand-yellow/45 ring-2 ring-brand-orange/35'
                          : 'bg-transparent group-hover:bg-surface-subtle/60'
                      }`}
                    >
                      <img
                        src={cat.image}
                        alt={cat.label}
                        className={`w-[74px] h-[74px] md:w-[88px] md:h-[88px] object-contain mix-blend-multiply transition-transform duration-150 ${
                          active ? 'scale-105' : 'group-hover:scale-105'
                        }`}
                      />
                    </span>
                    <span
                      className={`font-label text-label-sm md:text-label-md text-center transition-colors ${
                        active
                          ? 'text-brand-orange font-semibold border-b-2 border-brand-orange pb-0.5'
                          : 'text-brand-dark group-hover:text-brand-orange'
                      }`}
                    >
                      {cat.label}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className={`w-14 h-14 md:w-16 md:h-16 rounded-full flex items-center justify-center transition-colors ${
                        active ? 'bg-brand-dark text-brand-yellow' : 'bg-surface-subtle text-brand-orange'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[24px] md:text-[26px]" aria-hidden="true">{cat.icon}</span>
                    </span>
                    <span
                      className={`font-label text-label-sm md:text-label-md truncate w-full text-center transition-colors ${
                        active
                          ? 'text-brand-orange font-semibold border-b-2 border-brand-orange pb-0.5'
                          : 'text-brand-dark group-hover:text-brand-orange'
                      }`}
                    >
                      {cat.label}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Discovery Promo Strip (Admin Canva-style Banner) */}
      {homeBanner.enabled && homeBanner.canvas && Array.isArray(homeBanner.canvas.elements) && homeBanner.canvas.elements.length > 0 ? (
        <section className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-md">
          <style>{CUSTOMER_BANNER_ANIM_CSS}</style>
          <div
            className="relative w-full overflow-hidden shadow-sm"
            style={{
              height: `${homeBanner.canvas.height || 170}px`,
              borderRadius: `${homeBanner.canvas.borderRadius ?? 18}px`,
              ...(homeBanner.canvas.bgMode === 'gradient'
                ? {
                    background: `linear-gradient(${homeBanner.canvas.gradientAngle ?? 135}deg, ${homeBanner.canvas.bgColor || '#181512'}, ${homeBanner.canvas.bgColor2 || '#2D241E'})`,
                  }
                : { backgroundColor: homeBanner.canvas.bgColor || '#181512' }),
            }}
          >
            {homeBanner.canvas.bgImageUrl && (
              <img
                src={homeBanner.canvas.bgImageUrl}
                alt=""
                aria-hidden="true"
                style={{
                  opacity: homeBanner.canvas.bgImageOpacity ?? 0.35,
                  filter:
                    (homeBanner.canvas.bgBlur ?? 0) > 0 || (homeBanner.canvas.bgBrightness ?? 100) !== 100
                      ? `blur(${homeBanner.canvas.bgBlur ?? 0}px) brightness(${homeBanner.canvas.bgBrightness ?? 100}%)`
                      : undefined,
                }}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            )}

            {homeBanner.canvas.elements
              .filter((el) => !el.hidden)
              .slice()
              .sort((a, b) => a.zIndex - b.zIndex)
              .map((el) => {
                const handleCta = () => {
                  const target = (el.ctaTarget || '#featured').trim();
                  if (target.startsWith('#')) {
                    document.getElementById(target.slice(1))?.scrollIntoView({ behavior: 'smooth' });
                  } else if (/^https?:\/\//i.test(target)) {
                    window.open(target, '_blank', 'noopener,noreferrer');
                  } else {
                    navigate(target);
                  }
                };
                const flipTransform =
                  el.flipH || el.flipV ? `scale(${el.flipH ? -1 : 1}, ${el.flipV ? -1 : 1})` : '';
                const rotateTransform = el.rotation ? `rotate(${el.rotation}deg)` : '';

                return (
                  <div
                    key={el.id}
                    style={{
                      position: 'absolute',
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${el.w}%`,
                      height: `${el.h}%`,
                      zIndex: el.zIndex,
                      opacity: el.opacity ?? 1,
                      transform: `${rotateTransform} ${flipTransform}`.trim() || undefined,
                    }}
                  >
                    <div className="w-full h-full" style={getBannerAnimStyle(el)}>
                      {el.type === 'text' && (
                        <div
                          style={{
                            color: el.color || '#FFFFFF',
                            fontSize: `${el.fontSize || 20}px`,
                            fontFamily: getBannerFontCss(el.fontFamily),
                            textAlign: el.textAlign || 'left',
                            fontStyle: el.italic ? 'italic' : 'normal',
                            textDecoration: el.underline ? 'underline' : 'none',
                            textTransform: el.uppercase ? 'uppercase' : 'none',
                            letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
                            lineHeight: el.lineHeight ?? 1.15,
                            textShadow: el.textShadow ? '0 2px 10px rgba(0,0,0,0.45)' : undefined,
                            backgroundColor: el.bgColor || 'transparent',
                            borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                            fontWeight:
                              el.fontWeight === 'extrabold'
                                ? 800
                                : el.fontWeight === 'bold'
                                ? 700
                                : el.fontWeight === 'semibold'
                                ? 600
                                : el.fontWeight === 'medium'
                                ? 500
                                : 400,
                          }}
                          className="w-full h-full flex items-center overflow-hidden break-words px-0.5"
                        >
                          <span className="w-full">{el.text}</span>
                        </div>
                      )}

                      {el.type === 'button' && (
                        <button
                          type="button"
                          onClick={handleCta}
                          style={{
                            backgroundColor: el.bgColor || '#E63E0E',
                            color: el.color || '#FFFFFF',
                            borderRadius: `${el.borderRadius ?? 999}px`,
                            border:
                              (el.borderWidth ?? 0) > 0
                                ? `${el.borderWidth}px solid ${el.borderColor || '#FFFFFF'}`
                                : undefined,
                            fontSize: `${el.fontSize || 13}px`,
                            fontFamily: getBannerFontCss(el.fontFamily),
                            fontWeight: el.fontWeight === 'extrabold' ? 800 : 700,
                          }}
                          className={`w-full h-full flex items-center justify-center px-3 hover:opacity-90 active:scale-[0.98] transition-all truncate ${
                            el.shadow ? 'shadow-md' : ''
                          }`}
                        >
                          {el.text || 'Explore'}
                        </button>
                      )}

                      {el.type === 'badge' && (
                        <div
                          style={{
                            backgroundColor: el.bgColor || '#E63E0E',
                            color: el.color || '#FFFFFF',
                            borderRadius: `${el.borderRadius ?? 999}px`,
                            border:
                              (el.borderWidth ?? 0) > 0
                                ? `${el.borderWidth}px solid ${el.borderColor || '#FFFFFF'}`
                                : undefined,
                            fontSize: `${el.fontSize || 10}px`,
                            fontWeight: 800,
                            letterSpacing: `${el.letterSpacing ?? 0.8}px`,
                          }}
                          className="w-full h-full flex items-center justify-center px-2 uppercase truncate"
                        >
                          {el.text}
                        </div>
                      )}

                      {el.type === 'shape' && (
                        <div
                          style={{
                            backgroundColor: el.bgColor || '#E63E0E',
                            borderRadius:
                              el.shapeKind === 'circle'
                                ? '9999px'
                                : `${el.borderRadius ?? (el.shapeKind === 'line' ? 999 : 14)}px`,
                            border:
                              (el.borderWidth ?? 0) > 0
                                ? `${el.borderWidth}px solid ${el.borderColor || '#FFFFFF'}`
                                : undefined,
                          }}
                          className={`w-full h-full ${el.shadow ? 'shadow-lg' : ''}`}
                        />
                      )}

                      {el.type === 'image' && el.imageUrl && (
                        <img
                          src={el.imageUrl}
                          alt=""
                          style={{
                            objectFit: el.objectFit || 'cover',
                            borderRadius: `${el.borderRadius ?? 12}px`,
                            border:
                              (el.borderWidth ?? 0) > 0
                                ? `${el.borderWidth}px solid ${el.borderColor || '#FFFFFF'}`
                                : undefined,
                            filter: getBannerImgFilterCss(el),
                          }}
                          className={`w-full h-full pointer-events-none ${el.shadow ? 'shadow-xl' : ''}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      ) : homeBanner.enabled ? (
        <section className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-md">
          <div
            className="relative overflow-hidden rounded-2xl px-gutter-lg py-5 md:px-8 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-3"
            style={{
              backgroundColor: homeBanner.bg_color || '#181512',
              color: homeBanner.text_color || '#FAF7F2',
            }}
          >
            {homeBanner.image_url && (
              <>
                <img
                  src={homeBanner.image_url}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(90deg, ${homeBanner.bg_color || '#181512'}E8 0%, ${homeBanner.bg_color || '#181512'}99 65%, ${homeBanner.bg_color || '#181512'}55 100%)`,
                  }}
                />
              </>
            )}

            <div className="relative z-10 flex flex-col gap-1.5 max-w-xl">
              {homeBanner.badge_text && (
                <span
                  className="self-start px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: homeBanner.accent_color || '#E63E0E' }}
                >
                  {homeBanner.badge_text}
                </span>
              )}
              <h1
                className="font-display text-headline-md md:text-headline-lg text-balance"
                style={{ color: homeBanner.text_color || '#FAF7F2' }}
              >
                {homeBanner.headline}
              </h1>
              {homeBanner.subtitle && (
                <p
                  className="font-body text-body-sm md:text-body-md opacity-85"
                  style={{ color: homeBanner.text_color || '#FAF7F2' }}
                >
                  {homeBanner.subtitle}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const target = (homeBanner.cta_target || '#featured').trim();
                if (target.startsWith('#')) {
                  document.getElementById(target.slice(1))?.scrollIntoView({ behavior: 'smooth' });
                } else if (/^https?:\/\//i.test(target)) {
                  window.open(target, '_blank', 'noopener,noreferrer');
                } else {
                  navigate(target);
                }
              }}
              className="relative z-10 self-start md:self-center inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-white font-label text-label-md hover:opacity-90 transition-opacity shrink-0"
              style={{ backgroundColor: homeBanner.accent_color || '#E63E0E' }}
            >
              <span>{homeBanner.cta_label || 'Explore Kitchens'}</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {(homeBanner.cta_target || '#featured').startsWith('#') ? 'arrow_downward' : 'arrow_forward'}
              </span>
            </button>
          </div>
        </section>
      ) : null}

      {/* Sticky Single-Row Filter & Sort Bar */}
      <div className="sticky top-[104px] md:top-16 z-30 bg-surface/95 backdrop-blur border-y border-brand-light mt-gutter-lg">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {activePill && activePill.cuisine && (
            <button
              type="button"
              onClick={() => setCuisine('')}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm whitespace-nowrap shadow-sm hover:bg-orange-hover transition-colors"
            >
              <span>{activePill.label}</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">close</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              openOnly
                ? 'bg-brand-dark text-brand-light border-brand-dark'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Open Now
          </button>
          <button
            type="button"
            onClick={() => setFastOnly((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              fastOnly
                ? 'bg-brand-dark text-brand-light border-brand-dark'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Fast Delivery (&le;30 min)
          </button>
          <button
            type="button"
            onClick={() => setRating4Plus((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              rating4Plus
                ? 'bg-brand-dark text-brand-light border-brand-dark'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Ratings 4.0+
          </button>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'rating' ? 'default' : 'rating'))}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              sortBy === 'rating'
                ? 'bg-brand-purple text-brand-white border-brand-purple'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Sort: Top Rated
          </button>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'eta' ? 'default' : 'eta'))}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              sortBy === 'eta'
                ? 'bg-brand-purple text-brand-white border-brand-purple'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Sort: Fastest
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="ml-auto px-3.5 py-1.5 rounded-full border border-brand-light bg-surface-subtle text-brand-dark font-label text-label-sm whitespace-nowrap hover:border-brand-dark transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Restaurants Grid */}
      <section id="featured" className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md mb-4">
          <h2 className="font-headline text-headline-md text-brand-dark">
            {cuisine ? `${cuisine} restaurants` : 'Restaurants to explore'}
          </h2>
          <span className="font-label text-label-md text-muted-text tabular-nums">
            {filteredRestaurants.length === 1 ? '1 place' : `${filteredRestaurants.length} places`}
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="rounded-2xl border border-brand-light bg-surface overflow-hidden animate-pulse">
                <div className="aspect-[16/10] bg-surface-subtle" />
                <div className="p-4 space-y-2.5">
                  <div className="h-5 w-2/3 rounded bg-surface-subtle" />
                  <div className="h-4 w-1/2 rounded bg-surface-subtle" />
                  <div className="h-4 w-3/4 rounded bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredRestaurants.length === 0 ? (
          <div className="p-12 text-center bg-surface-subtle border border-brand-light rounded-2xl">
            <span className="material-symbols-outlined text-[40px] text-muted-text mb-2" aria-hidden="true">storefront</span>
            <p className="font-headline text-headline-sm text-brand-dark">No restaurants matched your filter</p>
            <p className="font-body text-body-md text-muted-text mt-1">Try clearing your search or filters to see all kitchens.</p>
            <button
              type="button"
              onClick={() => {
                setCuisine('');
                setOpenOnly(false);
                setRating4Plus(false);
                setFastOnly(false);
                setSortBy('default');
              }}
              className="mt-4 px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            {filteredRestaurants.map((r) => {
              const cover = r.cover_url || r.logo_url;
              return (
                <article
                  key={r.id}
                  onClick={() => navigate(`/restaurants/${r.id}`)}
                  className="cursor-pointer group bg-surface border border-brand-light rounded-2xl overflow-hidden hover:shadow-md hover:border-brand-dark transition-all duration-150 flex flex-col"
                >
                  {/* 16:10 Food Item Image Carousel (up to 7 photos) + Bottom Scrim & Offer/Status Badge */}
                  <div className={`relative aspect-[16/10] bg-surface-subtle overflow-hidden ${!r.is_open ? 'grayscale opacity-75' : ''}`}>
                    <RestaurantFoodCarousel
                      images={menuImagesMap[r.id] ?? []}
                      fallbackCover={cover}
                      alt={r.name}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-yellow text-brand-dark font-label text-label-sm">
                        {r.min_order_minor > 0 ? `Min ${formatMoney(r.min_order_minor)}` : 'No Min Order'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          r.is_open ? 'bg-brand-purple text-brand-white' : 'bg-error text-on-error'
                        }`}
                      >
                        {r.is_open ? 'ONLINE' : 'OFFLINE'}
                      </span>
                    </div>
                  </div>

                  {/* Strictly 3 Compact Metadata Lines */}
                  <div className="p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-headline text-title-md text-brand-dark group-hover:text-brand-orange transition-colors truncate">
                        {r.name}
                      </h3>
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-success/15 text-success font-label text-label-sm shrink-0 tabular-nums">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">star</span>
                        {r.rating_avg.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 font-label text-label-sm text-brand-dark tabular-nums">
                      <span>{r.estimated_prep_minutes}–{r.estimated_prep_minutes + 10} mins</span>
                      <span className="text-muted-text">•</span>
                      <span className="text-muted-text truncate">{r.city || 'Local Delivery'}</span>
                    </div>

                    <p className="font-body text-body-sm text-muted-text truncate">
                      {r.cuisine_types.join(', ') || r.description || 'Freshly prepared meals'}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export const RestaurantMenuPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem, updateQty, items: cartItems } = useCart();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [variantId, setVariantId] = useState('');
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [instructions, setInstructions] = useState('');
  const [isRestaurantSaved, setIsRestaurantSaved] = useState(false);
  const [togglingRestFav, setTogglingRestFav] = useState(false);
  const [savedItemIds, setSavedItemIds] = useState<Record<string, boolean>>({});
  const [togglingItemFavs, setTogglingItemFavs] = useState<Record<string, boolean>>({});
  const [dishQuery, setDishQuery] = useState('');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiClient.get<{ restaurant: Restaurant }>(`/api/v1/restaurants/${id}`),
      apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(`/api/v1/restaurants/${id}/menu`),
    ])
      .then(([rRes, mRes]) => {
        setRestaurant(rRes.data?.restaurant ?? null);
        setCategories(mRes.data?.categories ?? []);
        setMenuItems(mRes.data?.items ?? []);
      })
      .finally(() => setLoading(false));
  }, [id]);

  // Sync saved state for this restaurant and its food items from user's favourites
  useEffect(() => {
    if (!user || !id) {
      setIsRestaurantSaved(false);
      setSavedItemIds({});
      return;
    }
    let cancelled = false;
    apiClient
      .get<Array<{ id: string; target_type: string; target_id: string }>>('/api/v1/customers/favourites')
      .then((res) => {
        if (cancelled) return;
        const list = res.data ?? [];
        setIsRestaurantSaved(list.some((f) => f.target_type === 'RESTAURANT' && f.target_id === id));
        const itemMap: Record<string, boolean> = {};
        for (const f of list) {
          if (f.target_type === 'MENU_ITEM') {
            itemMap[f.target_id] = true;
          }
        }
        setSavedItemIds(itemMap);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, id]);

  if (loading) return <div className="p-12 text-center text-muted-text">Loading restaurant menu...</div>;
  if (!restaurant) return <div className="p-12 text-center text-muted-text">Restaurant not found.</div>;

  const openCustomize = (item: MenuItem) => {
    if (item.variants.length === 0 && item.addons.length === 0) {
      addItem(restaurant.id, restaurant.name, {
        menu_item_id: item.id,
        variant_id: null,
        addon_ids: [],
        quantity: 1,
        instructions: null,
        name: item.name,
        unit_price_minor: item.price_minor,
      });
      return;
    }
    setSelectedItem(item);
    const def = item.variants.find((v) => v.is_default) || item.variants[0];
    setVariantId(def ? def.id : '');
    setAddonIds([]);
    setInstructions('');
  };

  const confirmAdd = () => {
    if (!selectedItem) return;
    const v = selectedItem.variants.find((x) => x.id === variantId);
    const addonsTotal = selectedItem.addons
      .filter((a) => addonIds.includes(a.id))
      .reduce((sum, a) => sum + a.price_minor, 0);
    const unitPrice = selectedItem.price_minor + (v?.price_delta_minor ?? 0) + addonsTotal;

    addItem(restaurant.id, restaurant.name, {
      menu_item_id: selectedItem.id,
      variant_id: variantId || null,
      addon_ids: addonIds,
      quantity: 1,
      instructions: instructions.trim() || null,
      name: v ? `${selectedItem.name} (${v.name})` : selectedItem.name,
      unit_price_minor: unitPrice,
    });
    setSelectedItem(null);
  };

  const toggleFav = async () => {
    if (!user) return navigate('/login');
    if (togglingRestFav) return;
    const prev = isRestaurantSaved;
    setIsRestaurantSaved(!prev);
    setTogglingRestFav(true);
    try {
      const res = await apiClient.post<{ favourited: boolean }>('/api/v1/customers/favourites/toggle', {
        target_type: 'RESTAURANT',
        target_id: restaurant.id,
      });
      if (typeof res.data?.favourited === 'boolean') {
        setIsRestaurantSaved(res.data.favourited);
      }
    } catch {
      setIsRestaurantSaved(prev);
    } finally {
      setTogglingRestFav(false);
    }
  };

  const toggleItemFav = async (menuItemId: string) => {
    if (!user) return navigate('/login');
    if (togglingItemFavs[menuItemId]) return;
    const prev = Boolean(savedItemIds[menuItemId]);
    setSavedItemIds((cur) => ({ ...cur, [menuItemId]: !prev }));
    setTogglingItemFavs((cur) => ({ ...cur, [menuItemId]: true }));
    try {
      const res = await apiClient.post<{ favourited: boolean }>('/api/v1/customers/favourites/toggle', {
        target_type: 'MENU_ITEM',
        target_id: menuItemId,
      });
      if (typeof res.data?.favourited === 'boolean') {
        setSavedItemIds((cur) => ({ ...cur, [menuItemId]: res.data!.favourited }));
      }
    } catch {
      setSavedItemIds((cur) => ({ ...cur, [menuItemId]: prev }));
    } finally {
      setTogglingItemFavs((cur) => {
        const next = { ...cur };
        delete next[menuItemId];
        return next;
      });
    }
  };

  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  const cartSubtotal = cartItems.reduce((s, i) => s + i.unit_price_minor * i.quantity, 0);

  const getItemQtyInCart = (menuItemId: string) =>
    cartItems.filter((c) => c.menu_item_id === menuItemId).reduce((s, c) => s + c.quantity, 0);

  const stepSimpleItem = (menuItemId: string, delta: number) => {
    const idx = cartItems.findIndex((c) => c.menu_item_id === menuItemId);
    if (idx >= 0) updateQty(idx, cartItems[idx].quantity + delta);
  };

  const matchesFilter = (item: MenuItem) => {
    if (dietFilter === 'VEG' && !item.is_veg) return false;
    if (dietFilter === 'NON_VEG' && item.is_veg) return false;
    if (dishQuery.trim()) {
      const q = dishQuery.trim().toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    }
    return true;
  };

  return (
    <div className="max-w-4xl mx-auto px-gutter-md pt-gutter-md pb-24">
      <Link to="/" className="inline-flex items-center gap-1 font-label text-label-md text-muted-text hover:text-brand-dark mb-3">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
        Back to restaurants
      </Link>

      {/* Swiggy-Style Restaurant Summary Card */}
      <div className="bg-surface border border-brand-light rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-brand-dark">{restaurant.name}</h1>
              <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${restaurant.is_open ? 'bg-brand-purple text-brand-white' : 'bg-brand-dark text-brand-light'}`}>
                {restaurant.is_open ? 'OPEN' : 'CLOSED'}
              </span>
            </div>
            <p className="font-body text-body-sm text-muted-text mt-1">
              {restaurant.cuisine_types.join(', ')} • {restaurant.address_line1}, {restaurant.city}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-success/15 text-success font-label text-label-sm tabular-nums">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">star</span>
              {restaurant.rating_avg.toFixed(1)} ({restaurant.rating_count})
            </span>
            <button
              type="button"
              disabled={togglingRestFav}
              onClick={() => void toggleFav()}
              aria-pressed={isRestaurantSaved}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-label-sm transition-all active:scale-95 disabled:opacity-60 ${
                isRestaurantSaved
                  ? 'bg-orange-tint border-brand-orange/35 text-brand-orange font-bold shadow-xs'
                  : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-brand-dark'
              }`}
            >
              <span
                className="material-symbols-outlined text-[16px] text-brand-orange"
                style={{ fontVariationSettings: isRestaurantSaved ? "'FILL' 1" : "'FILL' 0" }}
                aria-hidden="true"
              >
                favorite
              </span>
              <span>{isRestaurantSaved ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-brand-light font-label text-label-sm text-brand-dark">
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px] text-brand-orange" aria-hidden="true">schedule</span>
            {restaurant.estimated_prep_minutes}–{restaurant.estimated_prep_minutes + 10} mins
          </span>
          <span className="text-muted-text">•</span>
          <span>Min order {formatMoney(restaurant.min_order_minor)}</span>
        </div>
      </div>

      {/* In-Menu Dish Search & Veg/Non-Veg Filter Bar */}
      <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex items-center gap-2 flex-1 bg-surface-subtle border border-brand-light rounded-full px-4 py-2 focus-within:border-brand-dark">
          <span className="material-symbols-outlined text-[18px] text-muted-text" aria-hidden="true">search</span>
          <input
            type="search"
            value={dishQuery}
            onChange={(e) => setDishQuery(e.target.value)}
            placeholder="Search for dishes..."
            className="w-full bg-transparent border-0 p-0 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
          />
        </div>
        <div className="flex items-center gap-2">
          {(['ALL', 'VEG', 'NON_VEG'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setDietFilter(f)}
              className={`px-3.5 py-2 rounded-full border font-label text-label-sm transition-colors ${
                dietFilter === f
                  ? 'bg-brand-dark text-brand-light border-brand-dark'
                  : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
              }`}
            >
              {f === 'ALL' ? 'All' : f === 'VEG' ? 'Veg Only' : 'Non-Veg'}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Categories & Swiggy-Style Item Cards */}
      <div className="mt-6 flex flex-col gap-6">
        {categories.map((cat) => {
          const catItems = menuItems.filter((m) => m.category_id === cat.id && matchesFilter(m));
          if (catItems.length === 0) return null;
          const isCollapsed = Boolean(collapsedCats[cat.id]);
          return (
            <section key={cat.id} className="border-b border-brand-light pb-6">
              <button
                type="button"
                onClick={() => setCollapsedCats((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))}
                className="w-full flex items-center justify-between py-2 text-left"
              >
                <h2 className="font-headline text-headline-sm md:text-headline-md text-brand-dark">
                  {cat.name} ({catItems.length})
                </h2>
                <span className="material-symbols-outlined text-[22px] text-brand-dark" aria-hidden="true">
                  {isCollapsed ? 'expand_more' : 'expand_less'}
                </span>
              </button>

              {!isCollapsed && (
                <div className="divide-y divide-brand-light">
                  {catItems.map((item) => {
                    const qtyInCart = getItemQtyInCart(item.id);
                    const hasCustom = item.variants.length > 0 || item.addons.length > 0;
                    return (
                      <div key={item.id} className="py-5 flex items-start justify-between gap-4">
                        {/* Left ~70%: FSSAI Indicator + Title + Price + Description */}
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span
                              aria-label={item.is_veg ? 'Veg' : 'Non-Veg'}
                              className={`inline-flex items-center justify-center w-4 h-4 rounded-sm border ${
                                item.is_veg ? 'border-success' : 'border-error'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  item.is_veg ? 'bg-success' : 'bg-error'
                                }`}
                              />
                            </span>
                            {item.prep_time_minutes > 0 && (
                              <span className="font-label text-label-sm text-muted-text">
                                {item.prep_time_minutes} min{item.calories ? ` • ${item.calories} kcal` : ''}
                              </span>
                            )}
                          </div>
                          <h3 className="font-headline text-title-md text-brand-dark">{item.name}</h3>
                          <div className="font-headline text-label-lg text-brand-dark tabular-nums">
                            {formatMoney(item.price_minor)}
                          </div>
                          {item.description && (
                            <p className="font-body text-body-sm text-muted-text line-clamp-2 mt-0.5">
                              {item.description}
                            </p>
                          )}
                          <div className="mt-1.5">
                            {(() => {
                              const isItemSaved = Boolean(savedItemIds[item.id]);
                              const itemBusy = Boolean(togglingItemFavs[item.id]);
                              return (
                                <button
                                  type="button"
                                  disabled={itemBusy}
                                  onClick={() => void toggleItemFav(item.id)}
                                  aria-pressed={isItemSaved}
                                  aria-label={isItemSaved ? `Remove ${item.name} from saved` : `Save ${item.name}`}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-label text-[11px] transition-all active:scale-95 disabled:opacity-60 ${
                                    isItemSaved
                                      ? 'bg-orange-tint border-brand-orange/35 text-brand-orange font-bold'
                                      : 'bg-surface-subtle border-brand-light text-muted-text hover:text-brand-dark hover:border-brand-dark/40'
                                  }`}
                                >
                                  <span
                                    className="material-symbols-outlined text-[14px] text-brand-orange"
                                    style={{ fontVariationSettings: isItemSaved ? "'FILL' 1" : "'FILL' 0" }}
                                    aria-hidden="true"
                                  >
                                    favorite
                                  </span>
                                  <span>{isItemSaved ? 'Saved' : 'Save'}</span>
                                </button>
                              );
                            })()}
                          </div>
                        </div>

                        {/* Right ~30%: Thumbnail + Overlapping ADD / Stepper */}
                        <div className="flex flex-col items-center shrink-0 w-28 sm:w-32">
                          <div className="w-28 h-24 sm:w-32 sm:h-28 rounded-xl overflow-hidden bg-surface-subtle border border-brand-light flex items-center justify-center">
                            {item.image_url ? (
                              <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="material-symbols-outlined text-[32px] text-muted-text" aria-hidden="true">lunch_dining</span>
                            )}
                          </div>
                          <div className="-mt-4 z-10">
                            {!item.is_available || !restaurant.is_open ? (
                              <span className="inline-block px-3 py-1 rounded-lg bg-surface border border-brand-light font-label text-label-sm text-muted-text shadow-sm">
                                Unavailable
                              </span>
                            ) : qtyInCart > 0 && !hasCustom ? (
                              <div className="inline-flex items-center bg-surface border border-brand-orange rounded-lg shadow-sm overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => stepSimpleItem(item.id, -1)}
                                  className="px-2.5 py-1 font-label text-label-md text-brand-orange hover:bg-orange-tint"
                                  aria-label="Decrease quantity"
                                >
                                  −
                                </button>
                                <span className="px-2 font-label text-label-md text-brand-dark tabular-nums">{qtyInCart}</span>
                                <button
                                  type="button"
                                  onClick={() => stepSimpleItem(item.id, 1)}
                                  className="px-2.5 py-1 font-label text-label-md text-brand-orange hover:bg-orange-tint"
                                  aria-label="Increase quantity"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openCustomize(item)}
                                className="px-6 py-1.5 rounded-lg bg-surface border border-brand-light text-brand-orange font-label text-label-md shadow-sm hover:border-brand-orange transition-colors"
                              >
                                {qtyInCart > 0 ? `ADD (${qtyInCart})` : 'ADD'}
                              </button>
                            )}
                          </div>
                          {hasCustom && (
                            <span className="font-body text-[11px] text-muted-text mt-1">Customisable</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Floating Sticky Bottom View Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-16 md:bottom-4 inset-x-0 z-40 px-gutter-md pointer-events-none">
          <div className="max-w-4xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="w-full flex items-center justify-between px-5 py-3.5 rounded-2xl bg-brand-orange text-on-brand-orange shadow-lg hover:bg-orange-hover transition-colors"
            >
              <span className="font-label text-label-md tabular-nums">
                {cartCount === 1 ? '1 item' : `${cartCount} items`} • {formatMoney(cartSubtotal)}
              </span>
              <span className="inline-flex items-center gap-1 font-label text-label-md">
                View Cart
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Item Customization Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-brand-dark/40 flex items-end sm:items-center justify-center p-0 sm:p-gutter-md">
          <div className="w-full sm:max-w-md bg-surface border border-brand-light rounded-t-2xl sm:rounded-2xl p-gutter-lg flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-headline text-headline-sm text-brand-dark">{selectedItem.name}</h3>
                <p className="font-label text-label-sm text-muted-text">{formatMoney(selectedItem.price_minor)}</p>
              </div>
              <button type="button" onClick={() => setSelectedItem(null)} className="text-muted-text hover:text-brand-dark">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {selectedItem.variants.length > 0 && (
              <div>
                <div className="font-label text-label-md text-brand-dark mb-2">Choose Size / Variant</div>
                <div className="flex flex-col gap-2">
                  {selectedItem.variants.map((v) => (
                    <label key={v.id} className="flex items-center justify-between p-3 rounded-xl bg-surface-subtle border border-brand-light cursor-pointer">
                      <span className="flex items-center gap-2 font-body text-body-md">
                        <input type="radio" name="variant" checked={variantId === v.id} onChange={() => setVariantId(v.id)} />
                        {v.name}
                      </span>
                      <span className="font-label text-label-md tabular-nums">+{formatMoney(v.price_delta_minor)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {selectedItem.addons.length > 0 && (
              <div>
                <div className="font-label text-label-md text-brand-dark mb-2">Optional Add-ons</div>
                <div className="flex flex-col gap-2">
                  {selectedItem.addons.map((a) => (
                    <label key={a.id} className="flex items-center justify-between p-3 rounded-xl bg-surface-subtle border border-brand-light cursor-pointer">
                      <span className="flex items-center gap-2 font-body text-body-md">
                        <input
                          type="checkbox"
                          checked={addonIds.includes(a.id)}
                          onChange={(e) =>
                            setAddonIds((prev) => (e.target.checked ? [...prev, a.id] : prev.filter((x) => x !== a.id)))
                          }
                        />
                        {a.name}
                      </span>
                      <span className="font-label text-label-md tabular-nums">+{formatMoney(a.price_minor)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block font-label text-label-md text-brand-dark mb-1.5">Special instructions</label>
              <input
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Less spicy, no onions..."
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md focus:border-brand-dark focus:ring-0"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2.5 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAdd}
                className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover"
              >
                Add Item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
