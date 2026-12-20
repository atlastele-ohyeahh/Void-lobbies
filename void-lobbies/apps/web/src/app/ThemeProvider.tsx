import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { THEME_IDS, type ThemeId } from '@void/shared';

const KEY = 'void-theme';

interface ThemeCtx {
  theme: ThemeId; // user choice (may be "system")
  resolved: Exclude<ThemeId, 'system'>;
  setTheme: (t: ThemeId) => void;
}
const Ctx = createContext<ThemeCtx | null>(null);

function systemTheme(): Exclude<ThemeId, 'system'> {
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'pure-white' : 'void-dark';
}
function readSaved(): ThemeId {
  try {
    const v = localStorage.getItem(KEY) as ThemeId | null;
    return v && (THEME_IDS as readonly string[]).includes(v) ? v : 'system';
  } catch {
    return 'system';
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(readSaved);
  const [sys, setSys] = useState(systemTheme);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const on = () => setSys(systemTheme());
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const resolved = theme === 'system' ? sys : theme;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolved);
  }, [resolved]);

  const setTheme = useCallback((t: ThemeId) => {
    const root = document.documentElement;
    root.classList.add('theme-transition');
    window.setTimeout(() => root.classList.remove('theme-transition'), 250);
    setThemeState(t);
    try { localStorage.setItem(KEY, t); } catch { /* storage unavailable */ }
    // Phase 3: also persist to users/{uid}.themePref through the API.
  }, []);

  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTheme must be used inside ThemeProvider');
  return c;
}
