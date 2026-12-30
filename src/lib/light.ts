import {collectControls, decodeRange, dropdownOptions, type MenuNode} from './menus';

/** Màu VIA (hue, sat 0-255, sáng tối đa) sang HSL với các thành phần 0-1. */
export const toHsl = (hue: number, sat: number): [number, number, number] => {
  const s = sat / 255;
  const l = 1 - s / 2;
  return [hue / 255, l === 1 ? 0 : (1 - l) / Math.min(l, 1 - l), l];
};

export const toCss = (hue: number, sat: number) => {
  const [h, s, l] = toHsl(hue, sat);
  return `hsl(${h * 360} ${s * 100}% ${l * 100}%)`;
};

export type Light = {
  mode: 'off' | 'solid' | 'breathing' | 'rainbow';
  hue: number;
  sat: number;
  /** 0-1 */
  level: number;
  speed: number;
};

/** Đoán đèn đang hiện thế nào từ menu của hãng, đủ để mô phỏng gần đúng. */
export const readLight = (menus: MenuNode[], values: Record<string, number[]>): Light | undefined => {
  const controls = collectControls(menus);
  const find = (type: string, name: RegExp) => {
    const c = controls.find(
      (x) => x.type === type && Array.isArray(x.content) && name.test(`${x.content[0]} ${x.label}`),
    );
    const value = c && values[c.content[0] as string];
    return c && value ? {c, value} : undefined;
  };
  const ratio = (r: ReturnType<typeof find>) =>
    r ? Math.min(1, decodeRange(r.value, r.c.options![1]) / r.c.options![1]) : undefined;

  const effect = find('dropdown', /effect/i);
  const brightness = ratio(find('range', /bright/i));
  if (!effect && brightness === undefined) return undefined;
  const color = find('color', /./)?.value ?? [0, 0];
  const name = effect
    ? (dropdownOptions(effect.c).find((o) => o.value === effect.value[0])?.label ?? '')
    : '';
  return {
    mode: /^(none|off|all off)$/i.test(name)
      ? 'off'
      : /breath/i.test(name)
        ? 'breathing'
        : /rainbow|cycle|beacon|pinwheel|spiral|gradient|jelly|pixel|hue|swirl/i.test(name)
          ? 'rainbow'
          : 'solid',
    hue: color[0],
    sat: color[1],
    level: brightness ?? 1,
    speed: ratio(find('range', /speed/i)) ?? 0.5,
  };
};
