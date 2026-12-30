import {createContext, useContext, useEffect, useState} from 'react';
import {THEMES, type Colors, type Tone} from './themes';

const system = matchMedia('(prefers-color-scheme: dark)');
export const ColorsContext = createContext<Colors>(THEMES[0].dark);
export const useColors = () => useContext(ColorsContext);

export const useTheme = () => {
  const [id, setId] = useState(() => localStorage.getItem('my-via-palette') ?? THEMES[0].id);
  // Chưa kéo thanh trượt lần nào thì theo hệ điều hành
  const [chosen, setChosen] = useState<Tone | undefined>(() => {
    const saved = localStorage.getItem('my-via-theme');
    return saved === 'light' || saved === 'dark' ? saved : undefined;
  });
  const [systemDark, setSystemDark] = useState(system.matches);
  useEffect(() => {
    const listen = () => setSystemDark(system.matches);
    system.addEventListener('change', listen);
    return () => system.removeEventListener('change', listen);
  }, []);

  const tone: Tone = chosen ?? (systemDark ? 'dark' : 'light');
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  const colors = theme[tone];
  const root = document.documentElement.style;
  root.colorScheme = tone;
  for (const [name, value] of Object.entries(colors))
    root.setProperty('--' + name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), value);

  return {
    theme, tone, colors,
    setTheme: (next: string) => {
      localStorage.setItem('my-via-palette', next);
      setId(next);
    },
    setTone: (next: Tone) => {
      localStorage.setItem('my-via-theme', next);
      setChosen(next);
    },
  };
};
