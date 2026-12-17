import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ThemeMode } from '../types';
import { updateUserTheme } from '../services/authService';

export const THEME_STORAGE_KEY = 'zakovat_theme';

function detectInitialTheme(): { mode: ThemeMode; hasStored: boolean } {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return { mode: saved, hasStored: true };
    }
  } catch {
    // Ignore storage access errors
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return { mode: 'dark', hasStored: false };
  }
  return { mode: 'light', hasStored: false };
}

function applyThemeToDom(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
    document.body.className =
      'bg-[#0B1020] text-[#F8FAFC] antialiased selection:bg-[#818CF8]/30 selection:text-[#F8FAFC]';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
    document.body.className =
      'bg-[#F5F7FB] text-[#172033] antialiased selection:bg-[#4F46E5]/20 selection:text-[#172033]';
  }
}

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  setActiveUserUid: (uid: string | null) => void;
  syncThemeFromProfile: (mode?: ThemeMode | null) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  toggleTheme: () => {},
  setTheme: () => {},
  setActiveUserUid: () => {},
  syncThemeFromProfile: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const initialRef = useRef(detectInitialTheme());
  const [theme, setThemeState] = useState<ThemeMode>(initialRef.current.mode);
  const [hasExplicitChoice, setHasExplicitChoice] = useState<boolean>(initialRef.current.hasStored);
  const activeUserUidRef = useRef<string | null>(null);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  // Listen to OS preference changes only if user hasn't explicitly chosen a theme
  useEffect(() => {
    if (hasExplicitChoice || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setThemeState(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [hasExplicitChoice]);

  const setActiveUserUid = useCallback((uid: string | null) => {
    activeUserUidRef.current = uid;
  }, []);

  const persistTheme = useCallback((mode: ThemeMode, syncRemote: boolean) => {
    setHasExplicitChoice(true);
    setThemeState(mode);
    applyThemeToDom(mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
    if (syncRemote && activeUserUidRef.current) {
      void updateUserTheme(activeUserUidRef.current, mode);
    }
  }, []);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      persistTheme(mode, true);
    },
    [persistTheme]
  );

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      setHasExplicitChoice(true);
      applyThemeToDom(next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      if (activeUserUidRef.current) {
        void updateUserTheme(activeUserUidRef.current, next);
      }
      return next;
    });
  }, []);

  const syncThemeFromProfile = useCallback((mode?: ThemeMode | null) => {
    if (mode !== 'light' && mode !== 'dark') return;
    setHasExplicitChoice(true);
    setThemeState(mode);
    applyThemeToDom(mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        setActiveUserUid,
        syncThemeFromProfile,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
