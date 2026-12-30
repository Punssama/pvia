import {effectKey, type LedConfig} from './leds';
import {addressOf, collectControls, decodeRange, dropdownOptions, type Control, type MenuNode} from './menus';

/** Màu VIA (hue, sat 0-255, sáng tối đa) sang màu CSS. */
export const toCss = (hue: number, sat: number) => {
  const s = sat / 255;
  const l = 1 - s / 2;
  const sl = l === 1 ? 0 : (1 - l) / Math.min(l, 1 - l);
  return `hsl(${(hue / 255) * 360} ${sl * 100}% ${l * 100}%)`;
};

export type Light = LedConfig & {
  /** false: không nhận ra hiệu ứng, đang hiện màu tĩnh thay thế */
  known: boolean;
};

type Found = {effect?: Control; brightness?: Control; speed?: Control; color?: Control};

const findControls = (menus: MenuNode[]): Found => {
  const list = collectControls(menus).filter(addressOf);
  const find = (type: string, name: RegExp) =>
    list.find((c) => c.type === type && name.test(`${c.content[0]} ${c.label}`));
  return {
    effect: find('dropdown', /effect/i),
    brightness: find('range', /bright/i),
    speed: find('range', /speed/i),
    color: find('color', /./),
  };
};

export const lightControls = (menus: MenuNode[]): Control[] =>
  Object.values(findControls(menus)).filter((c): c is Control => !!c);

/** Cấu hình đèn hiện tại, suy ra từ menu của hãng. */
export const readLight = (menus: MenuNode[], values: Record<string, number[]>): Light | undefined => {
  const found = findControls(menus);
  const value = (c?: Control) => c && values[c.content[0] as string];
  const byte = (c?: Control) => {
    const v = value(c);
    if (!c || !v) return undefined;
    const max = c.options![1] as number;
    return Math.round(Math.min(1, decodeRange(v, max) / max) * 255);
  };
  const mode = value(found.effect);
  const val = byte(found.brightness);
  if (!mode && val === undefined) return undefined;
  const label = mode && dropdownOptions(found.effect!).find((o) => o.value === mode[0])?.label;
  const effect = label === undefined ? undefined : effectKey(label);
  const [hue, sat] = value(found.color) ?? [0, 0];
  return {effect: effect ?? 'solidcolor', known: !!effect || !mode, hue, sat, val: val ?? 255, speed: byte(found.speed) ?? 127};
};
