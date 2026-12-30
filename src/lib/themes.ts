/**
 * Bảng màu theo các theme quen thuộc của giới lập trình. Mỗi theme có bản sáng
 * và bản tối. Vài màu chữ phụ được chỉnh đậm/nhạt hơn bản gốc để đạt tương phản
 * 4.5:1 (xem test/themes.test.ts).
 */
export type Tone = 'light' | 'dark';

export type Colors = {
  bg: string; surface: string; raised: string; line: string;
  ink: string; muted: string;
  brand: string; onBrand: string; hot: string; onHot: string;
  ok: string; warn: string; bad: string;
  case: string; alpha: string; mod: string;
};

export type Theme = {id: string; name: string; light: Colors; dark: Colors};

const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const readableOn = (hex: string) =>
  contrast(hex, '#ffffff') >= contrast(hex, '#14141a') ? '#ffffff' : '#14141a';

/** Thứ tự: bg surface raised line ink muted brand hot ok warn bad [case] */
const palette = (tone: Tone, list: string): Colors => {
  const [bg, surface, raised, line, ink, muted, brand, hot, ok, warn, bad, dark] = list
    .split(' ')
    .map((h) => '#' + h);
  return {
    bg, surface, raised, line, ink, muted, brand, hot, ok, warn, bad,
    onBrand: readableOn(brand),
    onHot: readableOn(hot),
    ...(tone === 'dark'
      ? {case: dark, alpha: raised, mod: surface}
      : {case: line, alpha: surface, mod: raised}),
  };
};

const theme = (id: string, name: string, light: string, dark: string): Theme => ({
  id, name, light: palette('light', light), dark: palette('dark', dark),
});

export const THEMES: Theme[] = [
  theme('catppuccin', 'Catppuccin',
    'e6e9ef eff1f5 dce0e8 ccd0da 4c4f69 5c5f77 8839ef fe640b 40a02b df8e1d d20f39',
    '181825 1e1e2e 313244 45475a cdd6f4 a6adc8 cba6f7 fab387 a6e3a1 f9e2af f38ba8 11111b'),
  theme('tokyo-night', 'Tokyo Night',
    'e1e2e7 ebecf1 d0d5e3 c4c8da 343b58 4e5579 2e7de9 b15c00 587539 8c6c3e f52a65',
    '16161e 1a1b26 292e42 3b4261 c0caf5 9aa5ce 7aa2f7 ff9e64 9ece6a e0af68 f7768e 0c0e14'),
  theme('gruvbox', 'Gruvbox',
    'f2e5bc fbf1c7 ebdbb2 d5c4a1 3c3836 665c54 427b58 af3a03 79740e b57614 9d0006',
    '1d2021 282828 3c3836 504945 ebdbb2 bdae93 8ec07c fe8019 b8bb26 fabd2f fb4934 141617'),
  theme('ayu', 'Ayu',
    'f3f4f5 fcfcfc e7eaed d8dbdf 4b5157 5f666d f29718 e65050 6cbf49 f2ae49 e65050',
    '1a1f29 1f2430 2d3441 3d4455 cccac2 a0a6b0 ffcc66 f28779 87d96c ffad66 ff6666 12151c'),
  theme('rose-pine', 'Rosé Pine',
    'faf4ed fffaf3 f2e9e1 dfdad9 575279 6a6685 907aa9 d7827e 286983 ea9d34 b4637a',
    '191724 1f1d2e 312e45 403d52 e0def4 a5a1bf c4a7e7 ebbcba 9ccfd8 f6c177 eb6f92 100e18'),
  theme('nord', 'Nord',
    'e5e9f0 eceff4 d8dee9 c5cedd 2e3440 4c566a 5e81ac d08770 6f8f57 b8862f bf616a',
    '292e39 2e3440 3b4252 4c566a eceff4 b8c0cf 88c0d0 d08770 a3be8c ebcb8b d9828a 1d2129'),
  theme('everforest', 'Everforest',
    'f4f0d9 fdf6e3 e6e2cc ddd8be 4d5a61 5a666c 8da101 f57d26 35a77c dfa000 f85552',
    '232a2e 2d353b 3d484d 475258 d3c6aa a9b3a4 a7c080 e69875 83c092 dbbc7f e67e80 1a2024'),
  theme('kanagawa', 'Kanagawa',
    'f2ecbc f8f4d4 e5ddb0 d5cea3 454555 5a5866 624c83 cc6d00 6f894e de9800 c84053',
    '16161d 1f1f28 2a2a37 43435a dcd7ba a6a69c 7e9cd8 ffa066 98bb6c e6c384 e46876 0d0c0c'),
];
