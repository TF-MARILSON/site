export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  bg: string;
  surface: string;
  elevated: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentLight: string;
  accentRgb: string;
}

export interface SavedTheme {
  presetId: string;
  customHex?: string;
}

export const THEME_STORAGE_KEY = 'tfanimes_theme_v1';
export const DEFAULT_THEME_ID = 'tf-blue';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'tf-blue',
    name: 'Azul TF',
    description: 'Inspirado na logo TFanimes',
    bg: '#070b11',
    surface: '#0f1621',
    elevated: '#161f2e',
    accent: '#1c8fe3',
    accentHover: '#1477c4',
    accentSoft: '#38bdf8',
    accentLight: '#7dd3fc',
    accentRgb: '28, 143, 227',
  },
  {
    id: 'ocean-cyan',
    name: 'Ciano Oceano',
    description: 'Brilho frio da aura da logo',
    bg: '#060c10',
    surface: '#0d171f',
    elevated: '#13222d',
    accent: '#0891b2',
    accentHover: '#0e7490',
    accentSoft: '#22d3ee',
    accentLight: '#67e8f9',
    accentRgb: '8, 145, 178',
  },
  {
    id: 'crimson',
    name: 'Carmesim',
    description: 'Destaque intenso em vermelho',
    bg: '#0c0709',
    surface: '#180f13',
    elevated: '#23161c',
    accent: '#e11d48',
    accentHover: '#be123c',
    accentSoft: '#fb7185',
    accentLight: '#fda4af',
    accentRgb: '225, 29, 72',
  },
  {
    id: 'violet',
    name: 'Violeta',
    description: 'Visual clássico noturno',
    bg: '#090b10',
    surface: '#11151f',
    elevated: '#171c28',
    accent: '#7c5cff',
    accentHover: '#6d4aff',
    accentSoft: '#a78bfa',
    accentLight: '#c4b5fd',
    accentRgb: '124, 92, 255',
  },
  {
    id: 'emerald',
    name: 'Esmeralda',
    description: 'Contraste vivo em verde',
    bg: '#060c0a',
    surface: '#0d1814',
    elevated: '#14241e',
    accent: '#059669',
    accentHover: '#047857',
    accentSoft: '#34d399',
    accentLight: '#6ee7b7',
    accentRgb: '5, 150, 105',
  },
  {
    id: 'amber',
    name: 'Âmbar Dourado',
    description: 'Tom quente e cinematográfico',
    bg: '#0c0905',
    surface: '#19130b',
    elevated: '#241c10',
    accent: '#d97706',
    accentHover: '#b45309',
    accentSoft: '#fbbf24',
    accentLight: '#fde68a',
    accentRgb: '217, 119, 6',
  },
];

export const DEFAULT_THEME_PRESET: ThemePreset = THEME_PRESETS[0];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const { r: r255, g: g255, b: b255 } = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = ((g - b) / delta) % 6;
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      default:
        h = (r - g) / delta + 4;
        break;
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  return { h, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Generates a cohesive dark-mode palette from a user-selected hex color.
 * Lightness is gently clamped so white text on primary buttons stays legible.
 */
export function deriveThemeFromCustomHex(rawHex: string): ThemePreset {
  const validHex = HEX_COLOR_RE.test(rawHex) ? rawHex.toLowerCase() : DEFAULT_THEME_PRESET.accent;
  const { h, s, l } = hexToHsl(validHex);
  const accentS = clamp(s, 28, 92);
  const accentL = clamp(l, 36, 52);
  const accent = hslToHex(h, accentS, accentL);
  const accentHover = hslToHex(h, accentS, Math.max(28, accentL - 8));
  const accentSoft = hslToHex(h, clamp(accentS + 6, 40, 96), Math.min(72, accentL + 18));
  const accentLight = hslToHex(h, clamp(accentS, 38, 95), Math.min(84, accentL + 30));

  // Subtle tinted dark surfaces aligned with the chosen hue
  const surfS = clamp(s * 0.35, 10, 28);
  const bg = hslToHex(h, surfS, 4.5);
  const surface = hslToHex(h, surfS, 9.2);
  const elevated = hslToHex(h, surfS, 13.5);

  const { r, g, b } = hexToRgb(accent);
  return {
    id: 'custom',
    name: 'Personalizado',
    description: validHex.toUpperCase(),
    bg,
    surface,
    elevated,
    accent,
    accentHover,
    accentSoft,
    accentLight,
    accentRgb: `${r}, ${g}, ${b}`,
  };
}

export function resolveThemePreset(saved: SavedTheme): ThemePreset {
  if (saved.presetId === 'custom' && saved.customHex && HEX_COLOR_RE.test(saved.customHex)) {
    return deriveThemeFromCustomHex(saved.customHex);
  }
  return THEME_PRESETS.find((t) => t.id === saved.presetId) ?? DEFAULT_THEME_PRESET;
}

export function loadSavedTheme(): SavedTheme {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return { presetId: DEFAULT_THEME_ID };
    const parsed = JSON.parse(raw) as Partial<SavedTheme>;
    if (parsed && typeof parsed.presetId === 'string') {
      if (parsed.presetId === 'custom' && typeof parsed.customHex === 'string' && HEX_COLOR_RE.test(parsed.customHex)) {
        return { presetId: 'custom', customHex: parsed.customHex.toLowerCase() };
      }
      if (THEME_PRESETS.some((p) => p.id === parsed.presetId)) {
        return { presetId: parsed.presetId };
      }
    }
  } catch {
    // Ignore storage read failures
  }
  return { presetId: DEFAULT_THEME_ID };
}

export function saveTheme(saved: SavedTheme): ThemePreset {
  const preset = resolveThemePreset(saved);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Ignore storage write failures
  }
  applyThemeToDocument(saved);
  window.dispatchEvent(new CustomEvent('tfanimes-theme-change', { detail: saved }));
  return preset;
}

export function resetTheme(): ThemePreset {
  return saveTheme({ presetId: DEFAULT_THEME_ID });
}

export function applyThemeToDocument(saved: SavedTheme): void {
  if (typeof document === 'undefined') return;
  const preset = resolveThemePreset(saved);
  const root = document.documentElement;
  root.style.setProperty('--theme-bg', preset.bg);
  root.style.setProperty('--theme-surface', preset.surface);
  root.style.setProperty('--theme-elevated', preset.elevated);
  root.style.setProperty('--theme-accent', preset.accent);
  root.style.setProperty('--theme-accent-hover', preset.accentHover);
  root.style.setProperty('--theme-accent-soft', preset.accentSoft);
  root.style.setProperty('--theme-accent-light', preset.accentLight);
  root.style.setProperty('--theme-accent-rgb', preset.accentRgb);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', preset.bg);
  }
}
