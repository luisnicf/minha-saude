import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  applyPaletteToDocument,
  applyThemeToDocument,
  readSavedPalette,
  readSavedThemeMode,
  resolveEffectiveTheme,
  savePalettePreference,
  saveThemeModePreference,
  saveThemePreference,
  type ColorPalette,
  type Theme,
  type ThemeMode,
} from './themeStorage';

interface ThemeContextData {
  theme: Theme;
  themeMode: ThemeMode;
  palette: ColorPalette;
  setTheme: (next: Theme) => void;
  setThemeMode: (next: ThemeMode) => void;
  toggleTheme: () => void;
  setPalette: (next: ColorPalette) => void;
}

const ThemeContext = createContext<ThemeContextData>({
  theme: 'light',
  themeMode: 'light',
  palette: 'sage',
  setTheme: () => {},
  setThemeMode: () => {},
  toggleTheme: () => {},
  setPalette: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() =>
    readSavedThemeMode()
  );
  const [theme, setThemeState] = useState<Theme>(() =>
    resolveEffectiveTheme(readSavedThemeMode())
  );
  const [palette, setPaletteState] = useState<ColorPalette>(() =>
    readSavedPalette()
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    if (
      themeMode !== 'system' ||
      typeof window === 'undefined' ||
      !window.matchMedia
    ) {
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      const next = media.matches ? 'dark' : 'light';
      setThemeState(next);
      applyThemeToDocument(next);
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [themeMode]);

  useEffect(() => {
    applyPaletteToDocument(palette);
  }, [palette]);

  const setTheme = useCallback((next: Theme) => {
    saveThemePreference(next);
    setThemeModeState(next);
    setThemeState(next);
  }, []);

  const setThemeMode = useCallback((next: ThemeMode) => {
    saveThemeModePreference(next);
    setThemeModeState(next);
    const effective = resolveEffectiveTheme(next);
    setThemeState(effective);
    applyThemeToDocument(effective);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === 'light' ? 'dark' : 'light';
      saveThemePreference(next);
      setThemeModeState(next);
      return next;
    });
  }, []);

  const setPalette = useCallback((next: ColorPalette) => {
    savePalettePreference(next);
    setPaletteState(next);
    applyPaletteToDocument(next);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        themeMode,
        palette,
        setTheme,
        setThemeMode,
        toggleTheme,
        setPalette,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const useTheme = () => useContext(ThemeContext);
