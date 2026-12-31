import { useEffect, useState } from 'react';
import { Circle, Moon, Sparkles, Sun } from 'lucide-react';
import { type ThemeName, applyTheme } from '../theme/tokens';

const THEMES: Array<{ name: ThemeName; label: string; icon: React.ReactNode }> = [
  { name: 'light', label: 'Light theme', icon: <Sun size={16} aria-hidden /> },
  { name: 'dark', label: 'Dark theme', icon: <Moon size={16} aria-hidden /> },
  { name: 'aurora', label: 'Aurora theme', icon: <Sparkles size={16} aria-hidden /> },
  { name: 'amoled', label: 'AMOLED black theme', icon: <Circle size={16} fill="currentColor" aria-hidden /> },
];

function loadTheme(): ThemeName {
  try {
    const t = localStorage.getItem('pn-theme') as ThemeName | null;
    if (t && THEMES.some((x) => x.name === t)) return t;
  } catch {
    /* storage unavailable */
  }
  return 'aurora';
}

/** The app's theme, remembered on this device. */
export function useTheme(): [ThemeName, (t: ThemeName) => void] {
  const [theme, setTheme] = useState<ThemeName>(loadTheme);
  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem('pn-theme', theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);
  return [theme, setTheme];
}

export function ThemeSwitch({ theme, onChange }: { theme: ThemeName; onChange: (t: ThemeName) => void }) {
  return (
    <div role="group" aria-label="Theme" className="flex gap-0.5 rounded-card border border-border bg-surface-2 p-[3px]">
      {THEMES.map((t) => (
        <button
          key={t.name}
          type="button"
          aria-label={t.label}
          aria-pressed={theme === t.name}
          onClick={() => onChange(t.name)}
          className="flex h-7 w-8 items-center justify-center rounded-md text-muted aria-pressed:bg-surface aria-pressed:text-text aria-pressed:shadow-soft"
        >
          {t.icon}
        </button>
      ))}
    </div>
  );
}
