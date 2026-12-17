import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import uz from '../locales/uz.json';
import ru from '../locales/ru.json';
import en from '../locales/en.json';
import { AppLanguage, Difficulty, GameFormat } from '../types';
import { updateUserLanguage } from '../services/authService';
import { AppError } from '../utils/appError';

export const LANGUAGE_STORAGE_KEY = 'zakovat_language';
export const DEFAULT_LANGUAGE: AppLanguage = 'uz';
export const SUPPORTED_LANGUAGES: AppLanguage[] = ['uz', 'ru', 'en'];

type LocaleTree = typeof uz;

const LOCALES: Record<AppLanguage, LocaleTree> = {
  uz,
  ru,
  en,
};

export function isValidLanguage(value: unknown): value is AppLanguage {
  return value === 'uz' || value === 'ru' || value === 'en';
}

export function getStoredLanguage(): AppLanguage {
  try {
    const raw = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isValidLanguage(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return DEFAULT_LANGUAGE;
}

function getNestedValue(obj: unknown, path: string): string | undefined {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (typeof current !== 'object' || current === null || !(part in current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : undefined;
}

function interpolate(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in params ? String(params[key]) : `{${key}}`
  );
}

export function translateWithLanguage(
  lang: AppLanguage,
  key: string,
  params?: Record<string, string | number>
): string {
  const primary = getNestedValue(LOCALES[lang], key);
  const fallback = primary ?? getNestedValue(LOCALES[DEFAULT_LANGUAGE], key);
  if (!fallback) return key;
  return interpolate(fallback, params);
}

export function translateStatic(
  key: string,
  params?: Record<string, string | number>
): string {
  return translateWithLanguage(getStoredLanguage(), key, params);
}

export interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  syncLanguageFromProfile: (lang?: AppLanguage | null) => void;
  setActiveUserUid: (uid: string | null) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  formatError: (err: unknown, fallbackKey?: string) => string;
  tCategory: (category: string) => string;
  tDifficulty: (difficulty: string) => string;
  tFormatLabel: (format: GameFormat | string) => string;
  tFormatDesc: (format: GameFormat | string) => string;
  tStatus: (
    group:
      | 'room'
      | 'game'
      | 'question'
      | 'report'
      | 'targetType'
      | 'role'
      | 'userState'
      | 'practiceWinner',
    value: string
  ) => string;
  tAchievement: (id: string) => { title: string; description: string };
  tBot: (difficulty: Difficulty) => { name: string; description: string };
}

const LanguageContext = createContext<LanguageContextValue>({
  language: DEFAULT_LANGUAGE,
  setLanguage: async () => {},
  syncLanguageFromProfile: () => {},
  setActiveUserUid: () => {},
  t: (key, params) => translateWithLanguage(DEFAULT_LANGUAGE, key, params),
  formatError: (err) => (err instanceof Error ? err.message : translateWithLanguage(DEFAULT_LANGUAGE, 'errors.generic')),
  tCategory: (c) => c,
  tDifficulty: (d) => d,
  tFormatLabel: (f) => String(f),
  tFormatDesc: (f) => String(f),
  tStatus: (_g, v) => v,
  tAchievement: (id) => ({ title: id, description: '' }),
  tBot: (d) => ({ name: d, description: '' }),
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => getStoredLanguage());
  const activeUserUidRef = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  const setActiveUserUid = useCallback((uid: string | null) => {
    activeUserUidRef.current = uid;
  }, []);

  const syncLanguageFromProfile = useCallback((lang?: AppLanguage | null) => {
    if (isValidLanguage(lang)) {
      setLanguageState(lang);
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const setLanguage = useCallback(async (lang: AppLanguage) => {
    if (!isValidLanguage(lang)) return;
    setLanguageState(lang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    const uid = activeUserUidRef.current;
    if (uid) {
      await updateUserLanguage(uid, lang);
    }
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      translateWithLanguage(language, key, params),
    [language]
  );

  const formatError = useCallback(
    (err: unknown, fallbackKey = 'errors.generic'): string => {
      if (err instanceof AppError) {
        return translateWithLanguage(language, err.code, err.params);
      }
      if (err instanceof Error) {
        const msg = err.message || '';
        if (msg.startsWith('errors.')) {
          return translateWithLanguage(language, msg);
        }
        // Check if JSON FirestoreError wrapper
        if (msg.includes('Missing or insufficient permissions')) {
          return translateWithLanguage(language, fallbackKey);
        }
        if (msg.trim().length > 0) {
          return msg;
        }
      }
      return translateWithLanguage(language, fallbackKey);
    },
    [language]
  );

  const tCategory = useCallback(
    (category: string) => {
      const key = `categories.${category}`;
      const val = getNestedValue(LOCALES[language], key) ?? getNestedValue(LOCALES.uz, key);
      return val || category;
    },
    [language]
  );

  const tDifficulty = useCallback(
    (difficulty: string) => {
      const key = `difficulties.${difficulty}`;
      const val = getNestedValue(LOCALES[language], key) ?? getNestedValue(LOCALES.uz, key);
      return val || difficulty;
    },
    [language]
  );

  const tFormatLabel = useCallback(
    (format: GameFormat | string) => {
      const key = `formats.${format}.label`;
      const val = getNestedValue(LOCALES[language], key) ?? getNestedValue(LOCALES.uz, key);
      return val || String(format);
    },
    [language]
  );

  const tFormatDesc = useCallback(
    (format: GameFormat | string) => {
      const key = `formats.${format}.description`;
      const val = getNestedValue(LOCALES[language], key) ?? getNestedValue(LOCALES.uz, key);
      return val || String(format);
    },
    [language]
  );

  const tStatus = useCallback(
    (
      group:
        | 'room'
        | 'game'
        | 'question'
        | 'report'
        | 'targetType'
        | 'role'
        | 'userState'
        | 'practiceWinner',
      value: string
    ) => {
      const key = `statuses.${group}.${value}`;
      const val = getNestedValue(LOCALES[language], key) ?? getNestedValue(LOCALES.uz, key);
      return val || value;
    },
    [language]
  );

  const tAchievement = useCallback(
    (id: string) => ({
      title: translateWithLanguage(language, `achievements.${id}.title`),
      description: translateWithLanguage(language, `achievements.${id}.description`),
    }),
    [language]
  );

  const tBot = useCallback(
    (difficulty: Difficulty) => ({
      name: translateWithLanguage(language, `bots.${difficulty}.name`),
      description: translateWithLanguage(language, `bots.${difficulty}.description`),
    }),
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        syncLanguageFromProfile,
        setActiveUserUid,
        t,
        formatError,
        tCategory,
        tDifficulty,
        tFormatLabel,
        tFormatDesc,
        tStatus,
        tAchievement,
        tBot,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}
