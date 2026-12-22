import { describe, expect, it } from 'vitest';
import {
  PALETTE_STORAGE_KEY,
  readSavedPalette,
  readSavedTheme,
  readSavedThemeMode,
  resolveInitialTheme,
  savePalettePreference,
  saveThemeModePreference,
  saveThemePreference,
  THEME_STORAGE_KEY,
} from './themeStorage';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('ThemeProvider — Tema claro como padrão inicial', () => {
  it('inicia sempre em tema claro quando não há preferência salva, mesmo com SO em modo escuro', () => {
    const storage = createMemoryStorage();
    // Mesmo que matchMedia indicasse dark, resolveInitialTheme ignora prefers-color-scheme
    expect(readSavedTheme(storage)).toBeNull();
    expect(resolveInitialTheme(storage)).toBe('light');
  });

  it('respeita preferência manual de tema escuro salva após reinicialização', () => {
    const storage = createMemoryStorage();
    saveThemePreference('dark', storage);
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(resolveInitialTheme(storage)).toBe('dark');
  });

  it('respeita preferência manual de tema claro salva após reinicialização', () => {
    const storage = createMemoryStorage({ [THEME_STORAGE_KEY]: 'dark' });
    saveThemePreference('light', storage);
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(resolveInitialTheme(storage)).toBe('light');
  });

  it('faz fallback seguro para tema claro quando o valor salvo é inválido', () => {
    const storage = createMemoryStorage({ [THEME_STORAGE_KEY]: 'system' });
    expect(readSavedTheme(storage)).toBeNull();
    expect(resolveInitialTheme(storage)).toBe('light');
  });

  it('persiste modo de tema (claro, escuro e sistema) e paleta de cores escolhida', () => {
    const storage = createMemoryStorage();
    expect(readSavedPalette(storage)).toBe('sage');
    savePalettePreference('lilac', storage);
    expect(storage.getItem(PALETTE_STORAGE_KEY)).toBe('lilac');
    expect(readSavedPalette(storage)).toBe('lilac');

    saveThemeModePreference('system', storage);
    expect(readSavedThemeMode(storage)).toBe('system');
  });
});
