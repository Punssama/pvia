import {createContext, useContext, useEffect, useState} from 'react';

export type ThemeChoice = 'auto' | 'light' | 'dark';
const KEY = 'my-via-theme';
const dark = matchMedia('(prefers-color-scheme: dark)');

export const ThemeContext = createContext<'light' | 'dark'>('light');
export const useTheme = () => useContext(ThemeContext);

export const useThemeChoice = () => {
  const [choice, setChoice] = useState<ThemeChoice>(() => {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  });
  const [system, setSystem] = useState(dark.matches);
  useEffect(() => {
    const listen = () => setSystem(dark.matches);
    dark.addEventListener('change', listen);
    return () => dark.removeEventListener('change', listen);
  }, []);
  const theme: 'light' | 'dark' = choice === 'auto' ? (system ? 'dark' : 'light') : choice;
  // Đặt ngay lúc render để cảnh 3D đọc đúng màu mới trong effect của nó
  document.documentElement.style.colorScheme = theme;
  return {
    theme,
    choice,
    setChoice: (c: ThemeChoice) => {
      localStorage.setItem(KEY, c);
      setChoice(c);
    },
  };
};
