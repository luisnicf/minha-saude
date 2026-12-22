export type Theme = 'light' | 'dark';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ColorPalette = 'sage' | 'rose' | 'purple' | 'lilac' | 'ocean';

export const THEME_STORAGE_KEY = 'minha_saude_theme';
export const THEME_MODE_STORAGE_KEY = 'minha_saude_theme_mode';
export const PALETTE_STORAGE_KEY = 'minha_saude_palette';

export const THEME_COLORS: Record<Theme, string> = {
  light: '#F4F7F4',
  dark: '#0D1311',
};

export interface PaletteMeta {
  id: ColorPalette;
  name: string;
  description: string;
  primaryHex: string;
  secondaryHex: string;
  tintHex: string;
  darkPrimaryHex: string;
}

export const PALETTE_OPTIONS: PaletteMeta[] = [
  {
    id: 'sage',
    name: 'Verde Minha Saúde',
    description: 'Paleta original equilibrada e acolhedora',
    primaryHex: '#1F5B42',
    secondaryHex: '#2B7255',
    tintHex: '#DFF0E6',
    darkPrimaryHex: '#7FD3AE',
  },
  {
    id: 'rose',
    name: 'Rosa Suave',
    description: 'Tons rosados elegantes com alto contraste',
    primaryHex: '#9D2D56',
    secondaryHex: '#B8406B',
    tintHex: '#FBE6EE',
    darkPrimaryHex: '#F59BB9',
  },
  {
    id: 'purple',
    name: 'Roxo Sereno',
    description: 'Roxo profundo moderno e legível',
    primaryHex: '#5B378C',
    secondaryHex: '#724CA6',
    tintHex: '#EFE6FB',
    darkPrimaryHex: '#CBB2F6',
  },
  {
    id: 'lilac',
    name: 'Lilás Calmo',
    description: 'Lavanda suave e harmoniosa para leitura',
    primaryHex: '#625496',
    secondaryHex: '#7869B0',
    tintHex: '#ECE8FA',
    darkPrimaryHex: '#C8BFF8',
  },
  {
    id: 'ocean',
    name: 'Azul Petróleo',
    description: 'Azul clínico clássico e tranquilo',
    primaryHex: '#1D556E',
    secondaryHex: '#2C6F8C',
    tintHex: '#E0EFF6',
    darkPrimaryHex: '#8CC9E6',
  },
];

const VALID_PALETTES = new Set<ColorPalette>([
  'sage',
  'rose',
  'purple',
  'lilac',
  'ocean',
]);

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getSystemTheme(): Theme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function readSavedTheme(
  storage: StorageLike | null = getDefaultStorage()
): Theme | null {
  if (!storage) return null;
  try {
    const saved = storage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch {
    return null;
  }
}

export function readSavedThemeMode(
  storage: StorageLike | null = getDefaultStorage()
): ThemeMode {
  if (!storage) return 'light';
  try {
    const savedMode = storage.getItem(THEME_MODE_STORAGE_KEY);
    if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'system') {
      return savedMode;
    }
    const legacy = readSavedTheme(storage);
    return legacy ?? 'light';
  } catch {
    return 'light';
  }
}

/**
 * Resolve o tema inicial do aplicativo:
 * - Respeita estritamente a preferência salva manualmente pelo usuário ('light' ou 'dark').
 * - Na primeira utilização (sem preferência salva), inicia SEMPRE em tema claro ('light'),
 *   independentemente do tema do sistema operacional ou navegador.
 */
export function resolveInitialTheme(
  storage: StorageLike | null = getDefaultStorage()
): Theme {
  const mode = readSavedThemeMode(storage);
  if (mode === 'system') return getSystemTheme();
  return mode;
}

export function resolveEffectiveTheme(mode: ThemeMode): Theme {
  return mode === 'system' ? getSystemTheme() : mode;
}

export function saveThemePreference(
  theme: Theme,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
    storage.setItem(THEME_MODE_STORAGE_KEY, theme);
  } catch {
    // Ignora falha caso localStorage esteja restrito
  }
}

export function saveThemeModePreference(
  mode: ThemeMode,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_MODE_STORAGE_KEY, mode);
    if (mode === 'light' || mode === 'dark') {
      storage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignora falha caso localStorage esteja restrito
  }
}

export function readSavedPalette(
  storage: StorageLike | null = getDefaultStorage()
): ColorPalette {
  if (!storage) return 'sage';
  try {
    const saved = storage.getItem(PALETTE_STORAGE_KEY) as ColorPalette | null;
    return saved && VALID_PALETTES.has(saved) ? saved : 'sage';
  } catch {
    return 'sage';
  }
}

export function savePalettePreference(
  palette: ColorPalette,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(PALETTE_STORAGE_KEY, palette);
  } catch {
    // Ignora falha caso localStorage esteja restrito
  }
}

export function applyThemeToDocument(
  theme: Theme,
  doc: Document | undefined = typeof document !== 'undefined'
    ? document
    : undefined
): void {
  if (!doc) return;
  doc.documentElement.classList.toggle('dark', theme === 'dark');
  const metaThemeColor = doc.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', THEME_COLORS[theme]);
  }
}

export function applyPaletteToDocument(
  palette: ColorPalette,
  doc: Document | undefined = typeof document !== 'undefined'
    ? document
    : undefined
): void {
  if (!doc) return;
  if (palette === 'sage') {
    doc.documentElement.removeAttribute('data-palette');
  } else {
    doc.documentElement.setAttribute('data-palette', palette);
  }
}
