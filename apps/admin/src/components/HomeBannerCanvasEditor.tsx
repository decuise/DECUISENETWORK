import React, { useCallback, useEffect, useRef, useState } from 'react';

export type BannerAnimation =
  | 'none'
  | 'fade'
  | 'slide-up'
  | 'slide-left'
  | 'slide-right'
  | 'zoom'
  | 'float'
  | 'pulse'
  | 'bounce'
  | 'spin-slow';

export type BannerElementType = 'text' | 'button' | 'image' | 'badge' | 'shape';
export type BannerFontFamily = 'sans' | 'display' | 'serif' | 'mono' | 'script';
export type BannerShapeKind = 'rect' | 'circle' | 'line';

export interface BannerCanvasElement {
  id: string;
  name?: string;
  type: BannerElementType;
  x: number; // % from left
  y: number; // % from top
  w: number; // % width
  h: number; // % height
  zIndex: number;
  hidden?: boolean;
  locked?: boolean;
  text?: string;
  color?: string;
  bgColor?: string;
  fontSize?: number; // px
  fontFamily?: BannerFontFamily;
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
  italic?: boolean;
  underline?: boolean;
  uppercase?: boolean;
  letterSpacing?: number; // px
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  textShadow?: boolean;
  borderColor?: string;
  borderWidth?: number; // px
  borderRadius?: number; // px
  opacity?: number; // 0-1
  rotation?: number; // deg
  flipH?: boolean;
  flipV?: boolean;
  ctaTarget?: string;
  imageUrl?: string;
  objectFit?: 'cover' | 'contain';
  brightness?: number; // % default 100
  contrast?: number; // % default 100
  saturate?: number; // % default 100
  blur?: number; // px default 0
  grayscale?: number; // % default 0
  shapeKind?: BannerShapeKind;
  shadow?: boolean;
  animation?: BannerAnimation;
  animDuration?: number; // seconds
  animDelay?: number; // seconds
}

export interface BannerCanvasData {
  version: 1;
  height: number; // px (130 - 340)
  borderRadius: number; // px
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

export interface HomeBannerConfig {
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

const ANIMATION_OPTIONS: Array<{ value: BannerAnimation; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'fade', label: 'Fade In' },
  { value: 'slide-up', label: 'Slide Up' },
  { value: 'slide-left', label: 'Slide Left' },
  { value: 'slide-right', label: 'Slide Right' },
  { value: 'zoom', label: 'Zoom In' },
  { value: 'float', label: 'Float (Loop)' },
  { value: 'pulse', label: 'Pulse (Loop)' },
  { value: 'bounce', label: 'Bounce (Loop)' },
  { value: 'spin-slow', label: 'Spin Slow (Loop)' },
];

const FONT_OPTIONS: Array<{ value: BannerFontFamily; label: string; css: string }> = [
  { value: 'sans', label: 'Modern Sans', css: 'system-ui, -apple-system, sans-serif' },
  { value: 'display', label: 'Display Bold', css: '"Plus Jakarta Sans", system-ui, sans-serif' },
  { value: 'serif', label: 'Classic Serif', css: 'Georgia, "Times New Roman", serif' },
  { value: 'mono', label: 'Mono Code', css: 'ui-monospace, SFMono-Regular, monospace' },
  { value: 'script', label: 'Script Accent', css: '"Brush Script MT", "Segoe Script", cursive' },
];

export function getFontCss(family?: BannerFontFamily): string {
  return FONT_OPTIONS.find((f) => f.value === family)?.css || FONT_OPTIONS[0].css;
}

export const BANNER_ANIMATION_CSS = `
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

export function getAnimationStyle(el: BannerCanvasElement): React.CSSProperties {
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

export function getImageFilterCss(el: BannerCanvasElement): string | undefined {
  const parts: string[] = [];
  if ((el.brightness ?? 100) !== 100) parts.push(`brightness(${el.brightness}%)`);
  if ((el.contrast ?? 100) !== 100) parts.push(`contrast(${el.contrast}%)`);
  if ((el.saturate ?? 100) !== 100) parts.push(`saturate(${el.saturate}%)`);
  if ((el.blur ?? 0) > 0) parts.push(`blur(${el.blur}px)`);
  if ((el.grayscale ?? 0) > 0) parts.push(`grayscale(${el.grayscale}%)`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultCanvas(banner?: Partial<HomeBannerConfig>): BannerCanvasData {
  const bg = banner?.bg_color || '#181512';
  const text = banner?.text_color || '#FAF7F2';
  const accent = banner?.accent_color || '#E63E0E';
  const elements: BannerCanvasElement[] = [
    {
      id: 'el_headline',
      name: 'Main Headline',
      type: 'text',
      x: 5,
      y: 18,
      w: 68,
      h: 40,
      zIndex: 2,
      text: banner?.headline || 'Craving something fresh? Order in minutes.',
      color: text,
      fontSize: 22,
      fontFamily: 'display',
      fontWeight: 'bold',
      textAlign: 'left',
      lineHeight: 1.15,
      opacity: 1,
      animation: 'slide-up',
      animDuration: 0.65,
      animDelay: 0,
    },
    {
      id: 'el_cta',
      name: 'CTA Button',
      type: 'button',
      x: 5,
      y: 62,
      w: 36,
      h: 22,
      zIndex: 3,
      text: banner?.cta_label || 'Explore Kitchens',
      ctaTarget: banner?.cta_target || '#featured',
      color: '#FFFFFF',
      bgColor: accent,
      fontSize: 13,
      fontWeight: 'bold',
      textAlign: 'center',
      borderRadius: 999,
      opacity: 1,
      shadow: true,
      animation: 'fade',
      animDuration: 0.7,
      animDelay: 0.15,
    },
  ];
  if (banner?.badge_text?.trim()) {
    elements.push({
      id: 'el_badge',
      name: 'Badge',
      type: 'badge',
      x: 5,
      y: 6,
      w: 28,
      h: 12,
      zIndex: 4,
      text: banner.badge_text.trim(),
      color: '#FFFFFF',
      bgColor: accent,
      fontSize: 10,
      fontWeight: 'extrabold',
      textAlign: 'center',
      borderRadius: 999,
      opacity: 1,
      animation: 'pulse',
      animDuration: 2,
      animDelay: 0,
    });
  }
  return {
    version: 1,
    height: 175,
    borderRadius: 18,
    bgMode: 'solid',
    bgColor: bg,
    bgColor2: '#2D241E',
    gradientAngle: 135,
    bgImageUrl: banner?.image_url || '',
    bgImageOpacity: 0.35,
    bgBlur: 0,
    bgBrightness: 100,
    elements,
  };
}

const TEMPLATES: Array<{ id: string; label: string; canvas: BannerCanvasData }> = [
  { id: 'default', label: 'DECuise Dark', canvas: createDefaultCanvas() },
  {
    id: 'flash-deal',
    label: 'Flash Deal',
    canvas: {
      version: 1,
      height: 180,
      borderRadius: 18,
      bgMode: 'gradient',
      bgColor: '#E63E0E',
      bgColor2: '#7C1D05',
      gradientAngle: 120,
      bgImageUrl: '',
      bgImageOpacity: 0.25,
      bgBlur: 0,
      bgBrightness: 100,
      elements: [
        {
          id: 't_glow',
          name: 'Accent Circle',
          type: 'shape',
          shapeKind: 'circle',
          x: 68,
          y: -12,
          w: 36,
          h: 124,
          zIndex: 1,
          bgColor: '#FF8A5B',
          opacity: 0.25,
          borderRadius: 999,
          animation: 'pulse',
          animDuration: 4,
        },
        {
          id: 't_badge',
          name: 'Limited Badge',
          type: 'badge',
          x: 5,
          y: 12,
          w: 28,
          h: 13,
          zIndex: 3,
          text: 'LIMITED TIME',
          color: '#E63E0E',
          bgColor: '#FFFFFF',
          fontSize: 10,
          fontWeight: 'extrabold',
          textAlign: 'center',
          borderRadius: 999,
          opacity: 1,
          animation: 'pulse',
          animDuration: 1.8,
        },
        {
          id: 't_title',
          name: 'Deal Title',
          type: 'text',
          x: 5,
          y: 28,
          w: 62,
          h: 34,
          zIndex: 4,
          text: 'Flat ₹75 OFF on your first Biryani order!',
          color: '#FFFFFF',
          fontSize: 21,
          fontFamily: 'display',
          fontWeight: 'extrabold',
          textAlign: 'left',
          lineHeight: 1.12,
          textShadow: true,
          opacity: 1,
          animation: 'slide-up',
          animDuration: 0.6,
        },
        {
          id: 't_btn',
          name: 'Order CTA',
          type: 'button',
          x: 5,
          y: 66,
          w: 32,
          h: 21,
          zIndex: 5,
          text: 'Order Now',
          ctaTarget: '/search',
          color: '#FFFFFF',
          bgColor: '#181512',
          fontSize: 13,
          fontWeight: 'bold',
          textAlign: 'center',
          borderRadius: 999,
          shadow: true,
          opacity: 1,
          animation: 'zoom',
          animDuration: 0.6,
          animDelay: 0.12,
        },
        {
          id: 't_img',
          name: 'Biryani Dish',
          type: 'image',
          x: 70,
          y: 14,
          w: 25,
          h: 72,
          zIndex: 2,
          imageUrl: '/categories/biryani.jpg',
          objectFit: 'cover',
          borderRadius: 999,
          borderColor: '#FFFFFF',
          borderWidth: 2,
          opacity: 1,
          shadow: true,
          animation: 'float',
          animDuration: 3.2,
        },
      ],
    },
  },
  {
    id: 'festival',
    label: 'Festival Promo',
    canvas: {
      version: 1,
      height: 195,
      borderRadius: 18,
      bgMode: 'gradient',
      bgColor: '#1A0B05',
      bgColor2: '#7C2D12',
      gradientAngle: 115,
      bgImageUrl: '',
      bgImageOpacity: 0.3,
      bgBlur: 0,
      bgBrightness: 100,
      elements: [
        {
          id: 'fs_sub',
          name: 'Top Greeting',
          type: 'text',
          x: 5,
          y: 10,
          w: 62,
          h: 12,
          zIndex: 3,
          text: 'Wishing you and your family a very',
          color: '#FDE68A',
          fontSize: 12,
          fontWeight: 'medium',
          textAlign: 'left',
          opacity: 1,
          animation: 'fade',
          animDuration: 0.6,
        },
        {
          id: 'fs_title',
          name: 'Festival Heading',
          type: 'text',
          x: 5,
          y: 22,
          w: 60,
          h: 34,
          zIndex: 4,
          text: 'Happy Festival!',
          color: '#FFFFFF',
          fontSize: 28,
          fontFamily: 'display',
          fontWeight: 'extrabold',
          textAlign: 'left',
          lineHeight: 1.05,
          textShadow: true,
          opacity: 1,
          animation: 'slide-up',
          animDuration: 0.7,
        },
        {
          id: 'fs_desc',
          name: 'Message',
          type: 'text',
          x: 5,
          y: 55,
          w: 58,
          h: 16,
          zIndex: 4,
          text: 'Special festive meals delivered hot & fresh.',
          color: '#FED7AA',
          fontSize: 11,
          fontWeight: 'normal',
          textAlign: 'left',
          opacity: 0.95,
          animation: 'fade',
          animDuration: 0.8,
          animDelay: 0.15,
        },
        {
          id: 'fs_btn',
          name: 'Festival CTA',
          type: 'button',
          x: 5,
          y: 74,
          w: 38,
          h: 18,
          zIndex: 5,
          text: 'Celebrate Now',
          ctaTarget: '/search',
          color: '#FFFFFF',
          bgColor: '#E63E0E',
          fontSize: 12,
          fontWeight: 'bold',
          textAlign: 'center',
          borderRadius: 999,
          shadow: true,
          opacity: 1,
          animation: 'zoom',
          animDuration: 0.6,
          animDelay: 0.2,
        },
        {
          id: 'fs_sun',
          name: 'Glow Sun',
          type: 'shape',
          shapeKind: 'circle',
          x: 68,
          y: 12,
          w: 28,
          h: 76,
          zIndex: 1,
          bgColor: '#F59E0B',
          opacity: 0.28,
          borderRadius: 999,
          animation: 'pulse',
          animDuration: 3.5,
        },
      ],
    },
  },
  {
    id: 'free-delivery',
    label: 'Free Delivery',
    canvas: {
      version: 1,
      height: 170,
      borderRadius: 18,
      bgMode: 'gradient',
      bgColor: '#0F3D2E',
      bgColor2: '#14532D',
      gradientAngle: 135,
      bgImageUrl: '',
      bgImageOpacity: 0.2,
      bgBlur: 0,
      bgBrightness: 100,
      elements: [
        {
          id: 'fd_badge',
          name: 'Free Delivery Badge',
          type: 'badge',
          x: 5,
          y: 12,
          w: 28,
          h: 13,
          zIndex: 2,
          text: 'FREE DELIVERY',
          color: '#0F3D2E',
          bgColor: '#6EE7B7',
          fontSize: 10,
          fontWeight: 'extrabold',
          textAlign: 'center',
          borderRadius: 999,
          opacity: 1,
          animation: 'fade',
          animDuration: 0.5,
        },
        {
          id: 'fd_title',
          name: 'Headline',
          type: 'text',
          x: 5,
          y: 30,
          w: 70,
          h: 30,
          zIndex: 3,
          text: 'Hot food delivered fast from local kitchens.',
          color: '#F4FAF6',
          fontSize: 20,
          fontFamily: 'display',
          fontWeight: 'bold',
          textAlign: 'left',
          opacity: 1,
          animation: 'slide-right',
          animDuration: 0.65,
          animDelay: 0.08,
        },
        {
          id: 'fd_btn',
          name: 'Explore Button',
          type: 'button',
          x: 5,
          y: 65,
          w: 36,
          h: 22,
          zIndex: 4,
          text: 'Explore Kitchens',
          ctaTarget: '#featured',
          color: '#0F3D2E',
          bgColor: '#FFFFFF',
          fontSize: 12,
          fontWeight: 'bold',
          textAlign: 'center',
          borderRadius: 999,
          shadow: true,
          opacity: 1,
          animation: 'slide-up',
          animDuration: 0.65,
          animDelay: 0.16,
        },
      ],
    },
  },
];

async function fileToResizedDataUrl(file: File, maxDim = 1000, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface Props {
  banner: HomeBannerConfig;
  saving: boolean;
  message: string;
  error: string;
  onSave: (next: HomeBannerConfig) => Promise<void>;
}

export const HomeBannerCanvasEditor: React.FC<Props> = ({ banner, saving, message, error, onSave }) => {
  const initialCanvas =
    banner.canvas && Array.isArray(banner.canvas.elements)
      ? { ...createDefaultCanvas(banner), ...banner.canvas }
      : createDefaultCanvas(banner);

  const [enabled, setEnabled] = useState(banner.enabled ?? true);
  const [canvas, setCanvasRaw] = useState<BannerCanvasData>(initialCanvas);
  const [history, setHistory] = useState<BannerCanvasData[]>([initialCanvas]);
  const [histIdx, setHistIdx] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'mobile' | 'desktop'>('mobile');
  const [zoom, setZoom] = useState<number>(1);
  const [showGrid, setShowGrid] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'design' | 'animate' | 'layers'>('design');
  const [animKey, setAnimKey] = useState(0);
  const [uploadErr, setUploadErr] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    rectW: number;
    rectH: number;
  } | null>(null);

  useEffect(() => {
    const next =
      banner.canvas && Array.isArray(banner.canvas.elements)
        ? { ...createDefaultCanvas(banner), ...banner.canvas }
        : createDefaultCanvas(banner);
    setEnabled(banner.enabled ?? true);
    setCanvasRaw(next);
    setHistory([next]);
    setHistIdx(0);
  }, [banner]);

  const commitCanvas = useCallback(
    (updater: BannerCanvasData | ((prev: BannerCanvasData) => BannerCanvasData)) => {
      setCanvasRaw((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        setHistory((h) => {
          const sliced = h.slice(0, histIdx + 1);
          const appended = [...sliced, next].slice(-30);
          setHistIdx(appended.length - 1);
          return appended;
        });
        return next;
      });
    },
    [histIdx]
  );

  const canUndo = histIdx > 0;
  const canRedo = histIdx < history.length - 1;

  const undo = useCallback(() => {
    if (histIdx <= 0) return;
    const nextIdx = histIdx - 1;
    setHistIdx(nextIdx);
    setCanvasRaw(history[nextIdx]);
  }, [histIdx, history]);

  const redo = useCallback(() => {
    if (histIdx >= history.length - 1) return;
    const nextIdx = histIdx + 1;
    setHistIdx(nextIdx);
    setCanvasRaw(history[nextIdx]);
  }, [histIdx, history]);

  const selectedEl = canvas.elements.find((e) => e.id === selectedId) || null;

  const updateElLive = (id: string, patch: Partial<BannerCanvasElement>) => {
    setCanvasRaw((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const updateEl = (id: string, patch: Partial<BannerCanvasElement>) => {
    commitCanvas((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const addElement = (type: BannerElementType, shapeKind?: BannerShapeKind) => {
    const maxZ = canvas.elements.reduce((m, e) => Math.max(m, e.zIndex), 1);
    const id = makeId(type);
    const base: BannerCanvasElement =
      type === 'text'
        ? {
            id,
            name: 'Text Layer',
            type: 'text',
            x: 10,
            y: 25,
            w: 58,
            h: 26,
            zIndex: maxZ + 1,
            text: 'Your headline here',
            color: '#FFFFFF',
            fontSize: 20,
            fontFamily: 'display',
            fontWeight: 'bold',
            textAlign: 'left',
            lineHeight: 1.15,
            opacity: 1,
            animation: 'slide-up',
            animDuration: 0.6,
            animDelay: 0,
          }
        : type === 'button'
        ? {
            id,
            name: 'Button',
            type: 'button',
            x: 10,
            y: 62,
            w: 34,
            h: 20,
            zIndex: maxZ + 1,
            text: 'Order Now',
            ctaTarget: '/search',
            color: '#FFFFFF',
            bgColor: '#E63E0E',
            fontSize: 13,
            fontWeight: 'bold',
            textAlign: 'center',
            borderRadius: 999,
            shadow: true,
            opacity: 1,
            animation: 'zoom',
            animDuration: 0.5,
            animDelay: 0.1,
          }
        : type === 'image'
        ? {
            id,
            name: 'Image',
            type: 'image',
            x: 68,
            y: 16,
            w: 26,
            h: 68,
            zIndex: maxZ + 1,
            imageUrl: '/categories/biryani.jpg',
            objectFit: 'cover',
            borderRadius: 16,
            brightness: 100,
            contrast: 100,
            saturate: 100,
            blur: 0,
            grayscale: 0,
            opacity: 1,
            shadow: true,
            animation: 'float',
            animDuration: 3,
            animDelay: 0,
          }
        : type === 'shape'
        ? {
            id,
            name: shapeKind === 'circle' ? 'Circle' : shapeKind === 'line' ? 'Divider Line' : 'Shape Box',
            type: 'shape',
            shapeKind: shapeKind || 'rect',
            x: shapeKind === 'line' ? 10 : 60,
            y: shapeKind === 'line' ? 50 : 18,
            w: shapeKind === 'line' ? 40 : 28,
            h: shapeKind === 'line' ? 2 : 55,
            zIndex: maxZ + 1,
            bgColor: '#E63E0E',
            borderRadius: shapeKind === 'circle' ? 999 : 14,
            opacity: shapeKind === 'line' ? 0.9 : 0.35,
            animation: 'fade',
            animDuration: 0.6,
          }
        : {
            id,
            name: 'Badge',
            type: 'badge',
            x: 10,
            y: 8,
            w: 28,
            h: 13,
            zIndex: maxZ + 1,
            text: 'NEW OFFER',
            color: '#FFFFFF',
            bgColor: '#E63E0E',
            fontSize: 10,
            fontWeight: 'extrabold',
            textAlign: 'center',
            borderRadius: 999,
            opacity: 1,
            animation: 'pulse',
            animDuration: 2,
            animDelay: 0,
          };
    commitCanvas((prev) => ({ ...prev, elements: [...prev.elements, base] }));
    setSelectedId(id);
    setInspectorTab('design');
  };

  const duplicateEl = useCallback(
    (id: string) => {
      const src = canvas.elements.find((e) => e.id === id);
      if (!src) return;
      const maxZ = canvas.elements.reduce((m, e) => Math.max(m, e.zIndex), 1);
      const copy: BannerCanvasElement = {
        ...src,
        id: makeId(src.type),
        name: `${src.name || src.type} Copy`,
        x: Math.min(88, src.x + 3),
        y: Math.min(85, src.y + 3),
        zIndex: maxZ + 1,
      };
      commitCanvas((prev) => ({ ...prev, elements: [...prev.elements, copy] }));
      setSelectedId(copy.id);
    },
    [canvas.elements, commitCanvas]
  );

  const deleteEl = useCallback(
    (id: string) => {
      commitCanvas((prev) => ({ ...prev, elements: prev.elements.filter((e) => e.id !== id) }));
      if (selectedId === id) setSelectedId(null);
    },
    [commitCanvas, selectedId]
  );

  const shiftZ = (id: string, dir: 1 | -1) => {
    commitCanvas((prev) => ({
      ...prev,
      elements: prev.elements.map((e) => (e.id === id ? { ...e, zIndex: Math.max(0, e.zIndex + dir) } : e)),
    }));
  };

  const alignSelected = (kind: 'left' | 'cx' | 'right' | 'top' | 'cy' | 'bottom') => {
    if (!selectedEl || selectedEl.locked) return;
    if (kind === 'left') updateEl(selectedEl.id, { x: 4 });
    if (kind === 'cx') updateEl(selectedEl.id, { x: Math.round((50 - selectedEl.w / 2) * 2) / 2 });
    if (kind === 'right') updateEl(selectedEl.id, { x: Math.round((96 - selectedEl.w) * 2) / 2 });
    if (kind === 'top') updateEl(selectedEl.id, { y: 6 });
    if (kind === 'cy') updateEl(selectedEl.id, { y: Math.round((50 - selectedEl.h / 2) * 2) / 2 });
    if (kind === 'bottom') updateEl(selectedEl.id, { y: Math.round((94 - selectedEl.h) * 2) / 2 });
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || editingTextId) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedId) {
        e.preventDefault();
        duplicateEl(selectedId);
        return;
      }
      if (!selectedId || !selectedEl || selectedEl.locked) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteEl(selectedId);
        return;
      }
      const step = e.shiftKey ? 4 : 1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateElLive(selectedId, { x: Math.max(-10, selectedEl.x - step) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateElLive(selectedId, { x: Math.min(96, selectedEl.x + step) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateElLive(selectedId, { y: Math.max(-10, selectedEl.y - step) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateElLive(selectedId, { y: Math.min(96, selectedEl.y + step) });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, selectedEl, editingTextId, undo, redo, duplicateEl, deleteEl]);

  const startDrag = (e: React.PointerEvent, el: BannerCanvasElement, mode: 'move' | 'resize') => {
    e.stopPropagation();
    setSelectedId(el.id);
    if (el.locked || editingTextId === el.id) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      id: el.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.w,
      origH: el.h,
      rectW: rect.width,
      rectH: rect.height,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dxPct = ((e.clientX - d.startX) / d.rectW) * 100;
    const dyPct = ((e.clientY - d.startY) / d.rectH) * 100;
    if (d.mode === 'move') {
      let nextX = Math.max(-10, Math.min(95, Math.round((d.origX + dxPct) * 2) / 2));
      let nextY = Math.max(-10, Math.min(95, Math.round((d.origY + dyPct) * 2) / 2));
      let snapX: number | null = null;
      let snapY: number | null = null;
      const cx = nextX + d.origW / 2;
      const cy = nextY + d.origH / 2;
      if (Math.abs(cx - 50) < 2) {
        nextX = Math.round((50 - d.origW / 2) * 2) / 2;
        snapX = 50;
      } else if (Math.abs(nextX - 5) < 1.5) {
        nextX = 5;
        snapX = 5;
      }
      if (Math.abs(cy - 50) < 2.2) {
        nextY = Math.round((50 - d.origH / 2) * 2) / 2;
        snapY = 50;
      }
      setSnapGuides({ x: snapX, y: snapY });
      updateElLive(d.id, { x: nextX, y: nextY });
    } else {
      const nextW = Math.max(4, Math.min(100, Math.round((d.origW + dxPct) * 2) / 2));
      const nextH = Math.max(2, Math.min(120, Math.round((d.origH + dyPct) * 2) / 2));
      updateElLive(d.id, { w: nextW, h: nextH });
    }
  };

  const endDrag = () => {
    if (dragRef.current) {
      commitCanvas(canvas);
    }
    dragRef.current = null;
    setSnapGuides({ x: null, y: null });
  };

  const handleSave = async () => {
    const firstText = canvas.elements.find((e) => e.type === 'text' && !e.hidden)?.text?.trim();
    const firstBtn = canvas.elements.find((e) => e.type === 'button' && !e.hidden);
    await onSave({
      ...banner,
      enabled,
      headline: firstText || banner.headline || 'Craving something fresh? Order in minutes.',
      cta_label: firstBtn?.text?.trim() || banner.cta_label || 'Explore Kitchens',
      cta_target: firstBtn?.ctaTarget?.trim() || banner.cta_target || '#featured',
      bg_color: canvas.bgColor,
      accent_color: firstBtn?.bgColor || banner.accent_color || '#E63E0E',
      image_url: canvas.bgImageUrl?.trim() || null,
      canvas,
    });
  };

  const handleImageFile = async (file: File, target: 'bg' | 'element') => {
    setUploadErr('');
    setInfoMsg('');
    try {
      const dataUrl = await fileToResizedDataUrl(file);
      if (target === 'bg') {
        commitCanvas((prev) => ({
          ...prev,
          bgImageUrl: dataUrl,
          bgImageOpacity: prev.bgImageOpacity ?? 0.85,
        }));
        setInfoMsg('Background image loaded! Adjust opacity/blur or add Text, Buttons & Shapes on top.');
      } else if (selectedEl) {
        updateEl(selectedEl.id, { imageUrl: dataUrl });
        setInfoMsg('Image layer updated!');
      }
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Image upload failed');
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(canvas, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'decuise-home-banner.json';
    a.click();
    URL.revokeObjectURL(url);
    setInfoMsg('Design exported as decuise-home-banner.json');
  };

  const importJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BannerCanvasData;
      if (!Array.isArray(parsed.elements)) throw new Error('Invalid canvas JSON');
      commitCanvas(parsed);
      setSelectedId(null);
      setAnimKey((k) => k + 1);
      setInfoMsg('Design imported!');
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Failed to import JSON');
    }
  };

  const bgStyle: React.CSSProperties =
    canvas.bgMode === 'gradient'
      ? { background: `linear-gradient(${canvas.gradientAngle}deg, ${canvas.bgColor}, ${canvas.bgColor2})` }
      : { backgroundColor: canvas.bgColor };

  return (
    <div className="flex flex-col gap-3.5">
      <style>{BANNER_ANIMATION_CSS}</style>

      {/* Pro Top Studio Toolbar */}
      <div className="bg-surface border border-brand-light rounded-2xl p-3 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Add Elements */}
          <button
            type="button"
            onClick={() => addElement('text')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-brand-orange/10 border border-brand-light text-brand-dark font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px] text-brand-orange">title</span>
            Text
          </button>
          <button
            type="button"
            onClick={() => addElement('button')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-brand-orange/10 border border-brand-light text-brand-dark font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px] text-brand-orange">smart_button</span>
            Button
          </button>
          <button
            type="button"
            onClick={() => addElement('image')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-brand-orange/10 border border-brand-light text-brand-dark font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px] text-brand-orange">image</span>
            Image
          </button>
          <button
            type="button"
            onClick={() => addElement('badge')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-brand-orange/10 border border-brand-light text-brand-dark font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px] text-brand-orange">label</span>
            Badge
          </button>
          <button
            type="button"
            onClick={() => addElement('shape', 'rect')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-brand-orange/10 border border-brand-light text-brand-dark font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px] text-brand-orange">rectangle</span>
            Box
          </button>
          <button
            type="button"
            onClick={() => addElement('shape', 'circle')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-brand-orange/10 border border-brand-light text-brand-dark font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px] text-brand-orange">circle</span>
            Circle
          </button>
          <button
            type="button"
            onClick={() => addElement('shape', 'line')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-brand-orange/10 border border-brand-light text-brand-dark font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px] text-brand-orange">horizontal_rule</span>
            Line
          </button>

          <span className="h-5 w-px bg-brand-light mx-0.5 hidden sm:inline-block" />

          {/* Undo / Redo */}
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-lg border border-brand-light bg-surface hover:bg-surface-subtle disabled:opacity-35"
          >
            <span className="material-symbols-outlined text-[16px]">undo</span>
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-lg border border-brand-light bg-surface hover:bg-surface-subtle disabled:opacity-35"
          >
            <span className="material-symbols-outlined text-[16px]">redo</span>
          </button>

          <button
            type="button"
            onClick={() => setAnimKey((k) => k + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-label text-[11px] font-semibold"
          >
            <span className="material-symbols-outlined text-[15px]">play_arrow</span>
            Play
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportJson}
            title="Export JSON"
            className="p-1.5 rounded-lg border border-brand-light hover:bg-surface-subtle text-brand-dark"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
          </button>
          <label
            title="Import JSON"
            className="p-1.5 rounded-lg border border-brand-light hover:bg-surface-subtle text-brand-dark cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">upload_file</span>
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importJson(f);
                e.target.value = '';
              }}
            />
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-1">
            <span className="font-label text-[11px] text-brand-dark font-semibold">
              {enabled ? 'Live' : 'Hidden'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => setEnabled((v) => !v)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                enabled ? 'bg-emerald-600' : 'bg-gray-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  enabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
          </label>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-brand-orange text-white font-label text-xs font-bold hover:bg-orange-hover disabled:opacity-60 shadow-sm"
          >
            <span className="material-symbols-outlined text-[15px]">save</span>
            {saving ? 'Saving...' : 'Save to Home'}
          </button>
        </div>
      </div>

      {(message || infoMsg) && (
        <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
          {infoMsg || message}
        </div>
      )}
      {(error || uploadErr) && (
        <div className="px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
          {error || uploadErr}
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Interactive Canvas Stage */}
        <div className="xl:col-span-8 flex flex-col gap-3">
          <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            {/* Stage Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] text-muted-text">
                <span className="font-headline text-sm font-bold text-brand-dark">Canvas</span>
                <span className="hidden sm:inline">Double-click text to edit · Arrow keys nudge · Ctrl+Z undo</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-label ${
                    showGrid ? 'bg-brand-orange/10 border-brand-orange text-brand-orange font-bold' : 'border-brand-light text-muted-text'
                  }`}
                >
                  Grid
                </button>
                <select
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="rounded-lg border border-brand-light bg-surface-subtle px-2 py-1 text-[11px] font-mono"
                >
                  <option value={0.8}>80%</option>
                  <option value={1}>100%</option>
                  <option value={1.15}>115%</option>
                </select>
                <div className="inline-flex rounded-xl border border-brand-light p-0.5 bg-surface-subtle">
                  {(['mobile', 'desktop'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPreviewMode(m)}
                      className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-semibold ${
                        previewMode === m ? 'bg-surface text-brand-dark shadow-sm' : 'text-muted-text'
                      }`}
                    >
                      {m === 'mobile' ? 'Mobile' : 'Desktop'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Selected Element Quick Action Bar */}
            {selectedEl && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-surface-subtle border border-brand-light">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-label font-semibold text-muted-text mr-1">Align:</span>
                  {([
                    { k: 'left', icon: 'align_horizontal_left', t: 'Align Left' },
                    { k: 'cx', icon: 'align_horizontal_center', t: 'Center Horizontally' },
                    { k: 'right', icon: 'align_horizontal_right', t: 'Align Right' },
                    { k: 'top', icon: 'align_vertical_top', t: 'Align Top' },
                    { k: 'cy', icon: 'align_vertical_center', t: 'Center Vertically' },
                    { k: 'bottom', icon: 'align_vertical_bottom', t: 'Align Bottom' },
                  ] as const).map((a) => (
                    <button
                      key={a.k}
                      type="button"
                      title={a.t}
                      onClick={() => alignSelected(a.k)}
                      className="p-1 rounded-md hover:bg-surface text-brand-dark"
                    >
                      <span className="material-symbols-outlined text-[15px]">{a.icon}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title={selectedEl.locked ? 'Unlock' : 'Lock'}
                    onClick={() => updateEl(selectedEl.id, { locked: !selectedEl.locked })}
                    className={`p-1 rounded-md ${selectedEl.locked ? 'bg-amber-100 text-amber-700' : 'hover:bg-surface text-brand-dark'}`}
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      {selectedEl.locked ? 'lock' : 'lock_open'}
                    </span>
                  </button>
                  <button
                    type="button"
                    title="Bring Forward"
                    onClick={() => shiftZ(selectedEl.id, 1)}
                    className="p-1 rounded-md hover:bg-surface text-brand-dark"
                  >
                    <span className="material-symbols-outlined text-[15px]">flip_to_front</span>
                  </button>
                  <button
                    type="button"
                    title="Send Backward"
                    onClick={() => shiftZ(selectedEl.id, -1)}
                    className="p-1 rounded-md hover:bg-surface text-brand-dark"
                  >
                    <span className="material-symbols-outlined text-[15px]">flip_to_back</span>
                  </button>
                  <button
                    type="button"
                    title="Duplicate (Ctrl+D)"
                    onClick={() => duplicateEl(selectedEl.id)}
                    className="p-1 rounded-md hover:bg-surface text-brand-dark"
                  >
                    <span className="material-symbols-outlined text-[15px]">content_copy</span>
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    onClick={() => deleteEl(selectedEl.id)}
                    className="p-1 rounded-md hover:bg-red-100 text-red-600"
                  >
                    <span className="material-symbols-outlined text-[15px]">delete</span>
                  </button>
                </div>
              </div>
            )}

            {/* Artboard Workspace */}
            <div
              className="rounded-2xl bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-neutral-100 p-4 sm:p-6 flex items-center justify-center min-h-[250px] overflow-auto"
              onClick={() => {
                setSelectedId(null);
                setEditingTextId(null);
              }}
            >
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                  width: '100%',
                  maxWidth: previewMode === 'mobile' ? '390px' : '100%',
                }}
              >
                <div
                  ref={canvasRef}
                  onPointerMove={onPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  style={{
                    ...bgStyle,
                    height: `${canvas.height}px`,
                    borderRadius: `${canvas.borderRadius}px`,
                  }}
                  className="relative w-full overflow-hidden shadow-xl select-none touch-none"
                >
                  {/* Background Image */}
                  {canvas.bgImageUrl?.trim() && (
                    <img
                      src={canvas.bgImageUrl.trim()}
                      alt=""
                      draggable={false}
                      style={{
                        opacity: canvas.bgImageOpacity ?? 0.35,
                        filter:
                          (canvas.bgBlur ?? 0) > 0 || (canvas.bgBrightness ?? 100) !== 100
                            ? `blur(${canvas.bgBlur ?? 0}px) brightness(${canvas.bgBrightness ?? 100}%)`
                            : undefined,
                      }}
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />
                  )}

                  {/* Optional Grid */}
                  {showGrid && (
                    <div
                      className="absolute inset-0 pointer-events-none z-[1]"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.18) 1px, transparent 1px)',
                        backgroundSize: '10% 25%',
                      }}
                    />
                  )}

                  {/* Snap Guides */}
                  {snapGuides.x !== null && (
                    <div
                      className="absolute top-0 bottom-0 w-px bg-pink-500 z-[999] pointer-events-none"
                      style={{ left: `${snapGuides.x}%` }}
                    />
                  )}
                  {snapGuides.y !== null && (
                    <div
                      className="absolute left-0 right-0 h-px bg-pink-500 z-[999] pointer-events-none"
                      style={{ top: `${snapGuides.y}%` }}
                    />
                  )}

                  {/* Elements */}
                  {canvas.elements
                    .filter((el) => !el.hidden)
                    .slice()
                    .sort((a, b) => a.zIndex - b.zIndex)
                    .map((el) => {
                      const isSelected = el.id === selectedId;
                      const isEditing = editingTextId === el.id;
                      const animStyle = isEditing ? {} : getAnimationStyle(el);
                      const flipTransform =
                        el.flipH || el.flipV ? `scale(${el.flipH ? -1 : 1}, ${el.flipV ? -1 : 1})` : '';
                      const rotateTransform = el.rotation ? `rotate(${el.rotation}deg)` : '';

                      return (
                        <div
                          key={`${el.id}_${animKey}`}
                          onPointerDown={(e) => startDrag(e, el, 'move')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(el.id);
                          }}
                          onDoubleClick={(e) => {
                            if (el.type === 'text' || el.type === 'button' || el.type === 'badge') {
                              e.stopPropagation();
                              setEditingTextId(el.id);
                            }
                          }}
                          style={{
                            position: 'absolute',
                            left: `${el.x}%`,
                            top: `${el.y}%`,
                            width: `${el.w}%`,
                            height: `${el.h}%`,
                            zIndex: el.zIndex,
                            opacity: el.opacity ?? 1,
                            transform: `${rotateTransform} ${flipTransform}`.trim() || undefined,
                            cursor: el.locked ? 'default' : isEditing ? 'text' : 'move',
                          }}
                          className={
                            isSelected
                              ? el.locked
                                ? 'ring-2 ring-amber-400'
                                : 'ring-2 ring-brand-orange'
                              : 'hover:ring-1 hover:ring-white/60'
                          }
                        >
                          <div className="w-full h-full" style={animStyle}>
                            {el.type === 'text' &&
                              (isEditing ? (
                                <textarea
                                  autoFocus
                                  value={el.text ?? ''}
                                  onChange={(e) => updateElLive(el.id, { text: e.target.value })}
                                  onBlur={() => {
                                    setEditingTextId(null);
                                    commitCanvas(canvas);
                                  }}
                                  style={{
                                    color: el.color || '#FFFFFF',
                                    fontSize: `${el.fontSize || 20}px`,
                                    fontFamily: getFontCss(el.fontFamily),
                                    textAlign: el.textAlign || 'left',
                                    lineHeight: el.lineHeight ?? 1.15,
                                  }}
                                  className="w-full h-full bg-black/25 outline-none resize-none p-1 rounded"
                                />
                              ) : (
                                <div
                                  style={{
                                    color: el.color || '#FFFFFF',
                                    fontSize: `${el.fontSize || 20}px`,
                                    fontFamily: getFontCss(el.fontFamily),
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
                                  <span className="w-full">{el.text || 'Text'}</span>
                                </div>
                              ))}

                            {el.type === 'button' && (
                              <div
                                style={{
                                  backgroundColor: el.bgColor || '#E63E0E',
                                  color: el.color || '#FFFFFF',
                                  borderRadius: `${el.borderRadius ?? 999}px`,
                                  border:
                                    (el.borderWidth ?? 0) > 0
                                      ? `${el.borderWidth}px solid ${el.borderColor || '#FFFFFF'}`
                                      : undefined,
                                  fontSize: `${el.fontSize || 13}px`,
                                  fontFamily: getFontCss(el.fontFamily),
                                  fontWeight: el.fontWeight === 'extrabold' ? 800 : 700,
                                }}
                                className={`w-full h-full flex items-center justify-center px-3 truncate ${
                                  el.shadow ? 'shadow-md' : ''
                                }`}
                              >
                                {isEditing ? (
                                  <input
                                    autoFocus
                                    value={el.text ?? ''}
                                    onChange={(e) => updateElLive(el.id, { text: e.target.value })}
                                    onBlur={() => {
                                      setEditingTextId(null);
                                      commitCanvas(canvas);
                                    }}
                                    className="w-full bg-transparent text-center outline-none"
                                  />
                                ) : (
                                  el.text || 'Button'
                                )}
                              </div>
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
                                {el.text || 'BADGE'}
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

                            {el.type === 'image' && (
                              <img
                                src={el.imageUrl || '/categories/biryani.jpg'}
                                alt=""
                                draggable={false}
                                style={{
                                  objectFit: el.objectFit || 'cover',
                                  borderRadius: `${el.borderRadius ?? 12}px`,
                                  border:
                                    (el.borderWidth ?? 0) > 0
                                      ? `${el.borderWidth}px solid ${el.borderColor || '#FFFFFF'}`
                                      : undefined,
                                  filter: getImageFilterCss(el),
                                }}
                                className={`w-full h-full pointer-events-none ${el.shadow ? 'shadow-xl' : ''}`}
                              />
                            )}
                          </div>

                          {/* Resize Handle */}
                          {isSelected && !el.locked && (
                            <div
                              onPointerDown={(e) => startDrag(e, el, 'resize')}
                              title="Drag to resize"
                              className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-white border-2 border-brand-orange cursor-nwse-resize shadow"
                            />
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Templates Strip */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-label text-[11px] text-muted-text uppercase font-semibold">Templates:</span>
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    commitCanvas(JSON.parse(JSON.stringify(tpl.canvas)) as BannerCanvasData);
                    setSelectedId(null);
                    setAnimKey((k) => k + 1);
                  }}
                  className="px-3 py-1 rounded-full border border-brand-light bg-surface-subtle hover:border-brand-orange text-xs font-label text-brand-dark transition-colors"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Tabbed Pro Inspector Panel */}
        <div className="xl:col-span-4 bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden flex flex-col">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-3 border-b border-brand-light bg-surface-subtle/60">
            {([
              { k: 'design', label: 'Design', icon: 'tune' },
              { k: 'animate', label: 'Animate', icon: 'animation' },
              { k: 'layers', label: `Layers (${canvas.elements.length})`, icon: 'layers' },
            ] as const).map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setInspectorTab(t.k)}
                className={`py-2.5 px-2 inline-flex items-center justify-center gap-1 font-label text-[11px] font-semibold border-b-2 transition-colors ${
                  inspectorTab === t.k
                    ? 'border-brand-orange text-brand-orange bg-surface'
                    : 'border-transparent text-muted-text hover:text-brand-dark'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 flex flex-col gap-3.5 max-h-[560px] overflow-y-auto">
            {/* TAB: LAYERS */}
            {inspectorTab === 'layers' && (
              <div className="flex flex-col gap-2">
                {canvas.elements.length === 0 ? (
                  <p className="text-xs text-muted-text text-center py-6">No layers yet. Add Text, Button, Image, or Shapes above.</p>
                ) : (
                  canvas.elements
                    .slice()
                    .sort((a, b) => b.zIndex - a.zIndex)
                    .map((el) => (
                      <div
                        key={el.id}
                        onClick={() => setSelectedId(el.id)}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          selectedId === el.id
                            ? 'bg-brand-orange/10 border-brand-orange'
                            : 'bg-surface-subtle/70 border-brand-light hover:border-brand-dark/30'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="material-symbols-outlined text-[16px] text-brand-orange shrink-0">
                            {el.type === 'text'
                              ? 'title'
                              : el.type === 'button'
                              ? 'smart_button'
                              : el.type === 'image'
                              ? 'image'
                              : el.type === 'shape'
                              ? el.shapeKind === 'circle'
                                ? 'circle'
                                : 'rectangle'
                              : 'label'}
                          </span>
                          <input
                            type="text"
                            value={el.name ?? el.text ?? el.type}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => updateElLive(el.id, { name: e.target.value })}
                            className="bg-transparent text-xs font-label font-semibold text-brand-dark truncate outline-none w-full"
                          />
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateEl(el.id, { hidden: !el.hidden });
                            }}
                            title={el.hidden ? 'Show' : 'Hide'}
                            className="p-1 rounded hover:bg-surface text-muted-text"
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              {el.hidden ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateEl(el.id, { locked: !el.locked });
                            }}
                            title={el.locked ? 'Unlock' : 'Lock'}
                            className={`p-1 rounded hover:bg-surface ${el.locked ? 'text-amber-600' : 'text-muted-text'}`}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              {el.locked ? 'lock' : 'lock_open'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteEl(el.id);
                            }}
                            title="Delete"
                            className="p-1 rounded hover:bg-red-100 text-red-500"
                          >
                            <span className="material-symbols-outlined text-[15px]">delete</span>
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>
            )}

            {/* TAB: ANIMATE */}
            {inspectorTab === 'animate' && (
              <div className="flex flex-col gap-3">
                {!selectedEl ? (
                  <p className="text-xs text-muted-text text-center py-6">
                    Click any element on the canvas to customize its animation.
                  </p>
                ) : (
                  <>
                    <div className="text-xs font-label font-bold text-brand-dark">
                      Animating: <span className="text-brand-orange">{selectedEl.name || selectedEl.type}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {ANIMATION_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            updateEl(selectedEl.id, { animation: opt.value });
                            setAnimKey((k) => k + 1);
                          }}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-label transition-colors ${
                            (selectedEl.animation || 'none') === opt.value
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-indigo-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {selectedEl.animation && selectedEl.animation !== 'none' && (
                      <div className="flex flex-col gap-3 pt-2 border-t border-brand-light">
                        <div>
                          <label className="block text-[11px] text-muted-text mb-1">
                            Duration ({(selectedEl.animDuration ?? 0.7).toFixed(1)}s)
                          </label>
                          <input
                            type="range"
                            min={0.2}
                            max={6}
                            step={0.1}
                            value={selectedEl.animDuration ?? 0.7}
                            onChange={(e) => updateEl(selectedEl.id, { animDuration: Number(e.target.value) })}
                            className="w-full accent-indigo-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-muted-text mb-1">
                            Delay ({(selectedEl.animDelay ?? 0).toFixed(1)}s)
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={3}
                            step={0.1}
                            value={selectedEl.animDelay ?? 0}
                            onChange={(e) => updateEl(selectedEl.id, { animDelay: Number(e.target.value) })}
                            className="w-full accent-indigo-600"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setAnimKey((k) => k + 1)}
                          className="w-full py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 font-label text-xs font-semibold hover:bg-indigo-100"
                        >
                          Preview Animation
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB: DESIGN */}
            {inspectorTab === 'design' && !selectedEl && (
              <div className="flex flex-col gap-3">
                <h4 className="font-headline text-xs font-bold uppercase text-muted-text">Canvas Background</h4>

                <div className="grid grid-cols-2 gap-2">
                  {(['solid', 'gradient'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => commitCanvas((prev) => ({ ...prev, bgMode: mode }))}
                      className={`py-2 rounded-xl border font-label text-xs capitalize ${
                        canvas.bgMode === mode
                          ? 'bg-brand-orange text-white border-brand-orange'
                          : 'bg-surface-subtle border-brand-light text-brand-dark'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-brand-dark mb-1">
                      {canvas.bgMode === 'gradient' ? 'Color 1' : 'Color'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={canvas.bgColor}
                        onChange={(e) => commitCanvas((prev) => ({ ...prev, bgColor: e.target.value }))}
                        className="h-8 w-9 rounded border border-brand-light cursor-pointer"
                      />
                      <input
                        type="text"
                        value={canvas.bgColor}
                        onChange={(e) => commitCanvas((prev) => ({ ...prev, bgColor: e.target.value }))}
                        className="w-full rounded-lg bg-surface-subtle border border-brand-light px-2 py-1 text-[11px] font-mono"
                      />
                    </div>
                  </div>
                  {canvas.bgMode === 'gradient' && (
                    <div>
                      <label className="block text-[11px] text-brand-dark mb-1">Color 2</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={canvas.bgColor2}
                          onChange={(e) => commitCanvas((prev) => ({ ...prev, bgColor2: e.target.value }))}
                          className="h-8 w-9 rounded border border-brand-light cursor-pointer"
                        />
                        <input
                          type="text"
                          value={canvas.bgColor2}
                          onChange={(e) => commitCanvas((prev) => ({ ...prev, bgColor2: e.target.value }))}
                          className="w-full rounded-lg bg-surface-subtle border border-brand-light px-2 py-1 text-[11px] font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {canvas.bgMode === 'gradient' && (
                  <div>
                    <label className="block text-[11px] text-brand-dark mb-1">Angle ({canvas.gradientAngle}°)</label>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={canvas.gradientAngle}
                      onChange={(e) => commitCanvas((prev) => ({ ...prev, gradientAngle: Number(e.target.value) }))}
                      className="w-full accent-brand-orange"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-brand-dark mb-1">Height ({canvas.height}px)</label>
                    <input
                      type="range"
                      min={130}
                      max={320}
                      value={canvas.height}
                      onChange={(e) => commitCanvas((prev) => ({ ...prev, height: Number(e.target.value) }))}
                      className="w-full accent-brand-orange"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-brand-dark mb-1">Radius ({canvas.borderRadius}px)</label>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={canvas.borderRadius}
                      onChange={(e) => commitCanvas((prev) => ({ ...prev, borderRadius: Number(e.target.value) }))}
                      className="w-full accent-brand-orange"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-brand-light flex flex-col gap-2">
                  <label className="block text-[11px] font-bold text-brand-dark">Background Image</label>
                  <input
                    type="text"
                    value={canvas.bgImageUrl ?? ''}
                    onChange={(e) => commitCanvas((prev) => ({ ...prev, bgImageUrl: e.target.value }))}
                    placeholder="Paste URL or upload"
                    className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3 py-1.5 text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-brand-light bg-surface-subtle hover:border-brand-orange cursor-pointer text-xs font-label text-brand-dark">
                      <span className="material-symbols-outlined text-[15px]">upload</span>
                      Upload BG
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleImageFile(f, 'bg');
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {canvas.bgImageUrl && (
                      <button
                        type="button"
                        onClick={() => commitCanvas((prev) => ({ ...prev, bgImageUrl: '' }))}
                        className="text-xs text-red-600 hover:underline font-label"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {canvas.bgImageUrl && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div>
                        <label className="block text-[10px] text-muted-text">Opacity</label>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={canvas.bgImageOpacity ?? 0.35}
                          onChange={(e) =>
                            commitCanvas((prev) => ({ ...prev, bgImageOpacity: Number(e.target.value) }))
                          }
                          className="w-full accent-brand-orange"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-muted-text">Blur</label>
                        <input
                          type="range"
                          min={0}
                          max={12}
                          value={canvas.bgBlur ?? 0}
                          onChange={(e) => commitCanvas((prev) => ({ ...prev, bgBlur: Number(e.target.value) }))}
                          className="w-full accent-brand-orange"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-muted-text">Bright</label>
                        <input
                          type="range"
                          min={40}
                          max={160}
                          value={canvas.bgBrightness ?? 100}
                          onChange={(e) =>
                            commitCanvas((prev) => ({ ...prev, bgBrightness: Number(e.target.value) }))
                          }
                          className="w-full accent-brand-orange"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: DESIGN (ELEMENT SELECTED) */}
            {inspectorTab === 'design' && selectedEl && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-xs font-bold uppercase text-brand-orange">
                    {selectedEl.type} Properties
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="text-[11px] text-muted-text hover:text-brand-dark font-label"
                  >
                    ← Canvas BG
                  </button>
                </div>

                {/* Text Content */}
                {(selectedEl.type === 'text' || selectedEl.type === 'button' || selectedEl.type === 'badge') && (
                  <textarea
                    rows={selectedEl.type === 'text' ? 2 : 1}
                    value={selectedEl.text ?? ''}
                    onChange={(e) => updateEl(selectedEl.id, { text: e.target.value })}
                    className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3 py-2 text-xs"
                  />
                )}

                {/* Typography */}
                {(selectedEl.type === 'text' || selectedEl.type === 'button') && (
                  <div className="flex flex-col gap-2">
                    <select
                      value={selectedEl.fontFamily || 'sans'}
                      onChange={(e) => updateEl(selectedEl.id, { fontFamily: e.target.value as BannerFontFamily })}
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light px-2.5 py-1.5 text-xs"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateEl(selectedEl.id, {
                            fontWeight: selectedEl.fontWeight === 'extrabold' ? 'normal' : 'extrabold',
                          })
                        }
                        className={`flex-1 py-1.5 rounded-lg border text-xs font-bold ${
                          selectedEl.fontWeight === 'bold' || selectedEl.fontWeight === 'extrabold'
                            ? 'bg-brand-orange text-white border-brand-orange'
                            : 'bg-surface-subtle border-brand-light'
                        }`}
                      >
                        B
                      </button>
                      {selectedEl.type === 'text' && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateEl(selectedEl.id, { italic: !selectedEl.italic })}
                            className={`flex-1 py-1.5 rounded-lg border text-xs italic ${
                              selectedEl.italic
                                ? 'bg-brand-orange text-white border-brand-orange'
                                : 'bg-surface-subtle border-brand-light'
                            }`}
                          >
                            I
                          </button>
                          <button
                            type="button"
                            onClick={() => updateEl(selectedEl.id, { underline: !selectedEl.underline })}
                            className={`flex-1 py-1.5 rounded-lg border text-xs underline ${
                              selectedEl.underline
                                ? 'bg-brand-orange text-white border-brand-orange'
                                : 'bg-surface-subtle border-brand-light'
                            }`}
                          >
                            U
                          </button>
                          <button
                            type="button"
                            onClick={() => updateEl(selectedEl.id, { uppercase: !selectedEl.uppercase })}
                            className={`flex-1 py-1.5 rounded-lg border text-[11px] font-bold ${
                              selectedEl.uppercase
                                ? 'bg-brand-orange text-white border-brand-orange'
                                : 'bg-surface-subtle border-brand-light'
                            }`}
                          >
                            AA
                          </button>
                          <button
                            type="button"
                            onClick={() => updateEl(selectedEl.id, { textShadow: !selectedEl.textShadow })}
                            title="Text Shadow"
                            className={`flex-1 py-1.5 rounded-lg border text-[11px] font-bold ${
                              selectedEl.textShadow
                                ? 'bg-brand-orange text-white border-brand-orange'
                                : 'bg-surface-subtle border-brand-light'
                            }`}
                          >
                            S
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Button CTA Target */}
                {selectedEl.type === 'button' && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] text-brand-dark">Button Action</label>
                    <select
                      value={
                        ['#featured', '/search', '/orders', '/favourites'].includes(selectedEl.ctaTarget || '')
                          ? selectedEl.ctaTarget
                          : '__custom__'
                      }
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') {
                          updateEl(selectedEl.id, { ctaTarget: e.target.value });
                        }
                      }}
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light px-2.5 py-1.5 text-xs"
                    >
                      <option value="#featured">Scroll to Restaurants (#featured)</option>
                      <option value="/search">Open Search (/search)</option>
                      <option value="/orders">Open Orders (/orders)</option>
                      <option value="/favourites">Open Saved (/favourites)</option>
                      <option value="__custom__">Custom URL / Path</option>
                    </select>
                    <input
                      type="text"
                      value={selectedEl.ctaTarget ?? '#featured'}
                      onChange={(e) => updateEl(selectedEl.id, { ctaTarget: e.target.value })}
                      className="w-full rounded-lg bg-surface-subtle border border-brand-light px-2.5 py-1 text-[11px] font-mono"
                    />
                  </div>
                )}

                {/* Image Controls & Filters */}
                {selectedEl.type === 'image' && (
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={selectedEl.imageUrl ?? ''}
                      onChange={(e) => updateEl(selectedEl.id, { imageUrl: e.target.value })}
                      placeholder="Image URL"
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-brand-light bg-surface-subtle hover:border-brand-orange cursor-pointer text-xs font-label">
                        <span className="material-symbols-outlined text-[14px]">upload</span>
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleImageFile(f, 'element');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => updateEl(selectedEl.id, { flipH: !selectedEl.flipH })}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] ${
                          selectedEl.flipH ? 'bg-brand-orange text-white border-brand-orange' : 'bg-surface-subtle border-brand-light'
                        }`}
                      >
                        Flip H
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEl(selectedEl.id, { flipV: !selectedEl.flipV })}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] ${
                          selectedEl.flipV ? 'bg-brand-orange text-white border-brand-orange' : 'bg-surface-subtle border-brand-light'
                        }`}
                      >
                        Flip V
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['cover', 'contain'] as const).map((fit) => (
                        <button
                          key={fit}
                          type="button"
                          onClick={() => updateEl(selectedEl.id, { objectFit: fit })}
                          className={`py-1 rounded-lg border text-[11px] capitalize ${
                            (selectedEl.objectFit || 'cover') === fit
                              ? 'bg-brand-orange text-white border-brand-orange'
                              : 'bg-surface-subtle border-brand-light'
                          }`}
                        >
                          {fit}
                        </button>
                      ))}
                    </div>

                    <div className="pt-1 border-t border-brand-light grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-muted-text">Brightness ({selectedEl.brightness ?? 100}%)</label>
                        <input type="range" min={30} max={180} value={selectedEl.brightness ?? 100} onChange={(e) => updateEl(selectedEl.id, { brightness: Number(e.target.value) })} className="w-full accent-brand-orange" />
                      </div>
                      <div>
                        <label className="block text-[10px] text-muted-text">Contrast ({selectedEl.contrast ?? 100}%)</label>
                        <input type="range" min={40} max={200} value={selectedEl.contrast ?? 100} onChange={(e) => updateEl(selectedEl.id, { contrast: Number(e.target.value) })} className="w-full accent-brand-orange" />
                      </div>
                      <div>
                        <label className="block text-[10px] text-muted-text">Saturate ({selectedEl.saturate ?? 100}%)</label>
                        <input type="range" min={0} max={200} value={selectedEl.saturate ?? 100} onChange={(e) => updateEl(selectedEl.id, { saturate: Number(e.target.value) })} className="w-full accent-brand-orange" />
                      </div>
                      <div>
                        <label className="block text-[10px] text-muted-text">Blur ({selectedEl.blur ?? 0}px)</label>
                        <input type="range" min={0} max={14} value={selectedEl.blur ?? 0} onChange={(e) => updateEl(selectedEl.id, { blur: Number(e.target.value) })} className="w-full accent-brand-orange" />
                      </div>
                    </div>
                  </div>
                )}

                {/* Colors */}
                <div className="grid grid-cols-2 gap-2.5">
                  {selectedEl.type !== 'image' && selectedEl.type !== 'shape' && (
                    <div>
                      <label className="block text-[11px] text-brand-dark mb-1">Text Color</label>
                      <input
                        type="color"
                        value={selectedEl.color || '#FFFFFF'}
                        onChange={(e) => updateEl(selectedEl.id, { color: e.target.value })}
                        className="h-8 w-full rounded-lg border border-brand-light cursor-pointer"
                      />
                    </div>
                  )}
                  {(selectedEl.type === 'button' || selectedEl.type === 'badge' || selectedEl.type === 'shape' || selectedEl.type === 'text') && (
                    <div>
                      <label className="block text-[11px] text-brand-dark mb-1">
                        {selectedEl.type === 'text' ? 'Highlight BG' : 'Fill Color'}
                      </label>
                      <input
                        type="color"
                        value={selectedEl.bgColor || '#E63E0E'}
                        onChange={(e) => updateEl(selectedEl.id, { bgColor: e.target.value })}
                        className="h-8 w-full rounded-lg border border-brand-light cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                {/* Border & Radius */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-brand-dark mb-1">
                      Border ({selectedEl.borderWidth ?? 0}px)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      value={selectedEl.borderWidth ?? 0}
                      onChange={(e) => updateEl(selectedEl.id, { borderWidth: Number(e.target.value) })}
                      className="w-full accent-brand-orange"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-brand-dark mb-1">Border Color</label>
                    <input
                      type="color"
                      value={selectedEl.borderColor || '#FFFFFF'}
                      onChange={(e) => updateEl(selectedEl.id, { borderColor: e.target.value })}
                      className="h-7 w-full rounded-lg border border-brand-light cursor-pointer"
                    />
                  </div>
                </div>

                {/* Font Size / Align / Spacing */}
                {selectedEl.type !== 'image' && selectedEl.type !== 'shape' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-brand-dark mb-1">
                        Size ({selectedEl.fontSize ?? 16}px)
                      </label>
                      <input
                        type="range"
                        min={9}
                        max={48}
                        value={selectedEl.fontSize ?? 16}
                        onChange={(e) => updateEl(selectedEl.id, { fontSize: Number(e.target.value) })}
                        className="w-full accent-brand-orange"
                      />
                    </div>
                    {selectedEl.type === 'text' && (
                      <div>
                        <label className="block text-[11px] text-brand-dark mb-1">Align</label>
                        <div className="flex gap-1">
                          {(['left', 'center', 'right'] as const).map((al) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() => updateEl(selectedEl.id, { textAlign: al })}
                              className={`flex-1 py-1 rounded border text-[11px] uppercase ${
                                (selectedEl.textAlign || 'left') === al
                                  ? 'bg-brand-orange text-white border-brand-orange'
                                  : 'bg-surface-subtle border-brand-light'
                              }`}
                            >
                              {al[0]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Radius, Opacity, Rotate */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-muted-text">Radius</label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.min(100, selectedEl.borderRadius ?? 12)}
                      onChange={(e) => updateEl(selectedEl.id, { borderRadius: Number(e.target.value) })}
                      className="w-full accent-brand-orange"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-muted-text">Opacity</label>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={selectedEl.opacity ?? 1}
                      onChange={(e) => updateEl(selectedEl.id, { opacity: Number(e.target.value) })}
                      className="w-full accent-brand-orange"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-muted-text">Rotate</label>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={selectedEl.rotation ?? 0}
                      onChange={(e) => updateEl(selectedEl.id, { rotation: Number(e.target.value) })}
                      className="w-full accent-brand-orange"
                    />
                  </div>
                </div>

                {/* Shadow toggle */}
                <label className="inline-flex items-center gap-2 text-xs text-brand-dark cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedEl.shadow)}
                    onChange={(e) => updateEl(selectedEl.id, { shadow: e.target.checked })}
                    className="rounded accent-brand-orange"
                  />
                  Drop Shadow
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
