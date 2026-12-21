export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'minha_saude_theme';

export const THEME_COLORS: Record<Theme, string> = {
  light: '#F4F7F4',
  dark: '#0D1311',
};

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

/**
 * Resolve o tema inicial do aplicativo:
 * - Respeita estritamente a preferência salva manualmente pelo usuário ('light' ou 'dark').
 * - Na primeira utilização (sem preferência salva), inicia SEMPRE em tema claro ('light'),
 *   independentemente do tema do sistema operacional ou navegador.
 */
export function resolveInitialTheme(
  storage: StorageLike | null = getDefaultStorage()
): Theme {
  return readSavedTheme(storage) ?? 'light';
}

export function saveThemePreference(
  theme: Theme,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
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
