import {expect, it} from 'vitest';
import {contrast, THEMES} from '../src/lib/themes';

it.each(THEMES.flatMap((t) => (['light', 'dark'] as const).map((m) => [`${t.name} ${m}`, t[m]] as const)))(
  '%s đủ tương phản',
  (_, c) => {
    const low: string[] = [];
    const need = (a: keyof typeof c, b: keyof typeof c, min: number) => {
      const v = contrast(c[a], c[b]);
      if (v < min) low.push(`${a}/${b} ${v.toFixed(2)} < ${min}`);
    };
    for (const bg of ['bg', 'surface', 'raised'] as const) need('ink', bg, 4.5);
    for (const bg of ['bg', 'surface'] as const) need('muted', bg, 4.5);
    need('onBrand', 'brand', 4.5);
    need('onHot', 'hot', 4.5);
    need('ink', 'alpha', 4.5);
    need('ink', 'mod', 4.5);
    expect(low).toEqual([]);
  },
);
