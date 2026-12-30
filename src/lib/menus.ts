import type {Definition} from './definitions';
import {getCommonMenu} from '../vendor/via/rgb-matrix-menu';

export type Control = {
  label: string;
  type?: 'button' | 'toggle' | 'dropdown' | 'range' | 'keycode' | 'color' | 'color-palette' | 'label';
  /** [tên, kênh, mã lệnh, ...] với điều khiển, chuỗi với dòng chữ */
  content: [string, ...number[]] | string;
  options?: any[];
  showIf?: string;
};
export type MenuNode = {label?: string; showIf?: string; content: (MenuNode | Control)[]};

/** Menu của hãng cộng các menu dùng chung như "qmk_rgb_matrix". Bản v2 không có. */
export const resolveMenus = (d: Definition, protocol: number): MenuNode[] => {
  if ('lighting' in d) return [];
  return d.menus.flatMap((m) =>
    typeof m === 'string' ? ((getCommonMenu(m, protocol) ?? []) as MenuNode[]) : [m as MenuNode],
  );
};

export const isControl = (n: MenuNode | Control): n is Control =>
  'type' in n || !Array.isArray(n.content);

/** Điều khiển có địa chỉ trên bàn phím (đọc/ghi được). */
export const addressOf = (c: Control): number[] | undefined =>
  Array.isArray(c.content) && c.content.length >= 3 ? (c.content.slice(1) as number[]) : undefined;

export const collectControls = (nodes: (MenuNode | Control)[]): Control[] =>
  nodes.flatMap((n) => (isControl(n) ? [n] : collectControls(n.content)));

const box = (v: number | number[]) => (Array.isArray(v) ? v : [v]);

/** Range có giá trị tối đa trên 255 dùng hai byte, byte cao trước. */
export const decodeRange = (value: number[], max: number) =>
  max > 255 ? (value[0] << 8) | value[1] : value[0];
export const encodeRange = (value: number, max: number) =>
  max > 255 ? [value >> 8, value & 0xff] : [value];

export const toggleBytes = (c: Control, on: boolean) => box((c.options ?? [0, 1])[+on]);
export const isToggled = (c: Control, value: number[]) =>
  toggleBytes(c, true).every((b, i) => b === value[i]);

export const dropdownOptions = (c: Control) =>
  (c.options ?? []).map((o, i) =>
    typeof o === 'string' ? {label: o, value: i} : {label: String(o[0]), value: (o[1] ?? i) as number},
  );
