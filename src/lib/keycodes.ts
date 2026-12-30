import type {Definition} from './definitions';
import {t} from './i18n';
import {getBasicKeyDict} from '../vendor/via/key-to-byte/dictionary-store';
import deprecated from '../vendor/via/key-to-byte/deprecated-keycodes';
import {
  getByteForCode,
  getByteToKey,
  getCodeForByte,
  getKeycodes,
  getOtherMenu,
  getQMKLightingKeycodes,
  keycodeInMaster,
  type IKeycode,
} from '../vendor/via/key';

export type KeycodeGroup = {id: string; label: string; keycodes: IKeycode[]};

const LABELS: Record<string, [string, string]> = {
  basic: ['Cơ bản', 'Basic'],
  iso_jis: ['ISO/JIS', 'ISO/JIS'],
  modifiers: ['Phím bổ trợ', 'Modifiers'],
  media: ['Media', 'Media'],
  mouse: ['Chuột', 'Mouse'],
  macro: ['Macro', 'Macro'],
  layers: ['Layer', 'Layers'],
  special: ['Đặc biệt', 'Special'],
  lighting: ['Đèn', 'Lighting'],
  custom: ['Của hãng', 'Vendor'],
  other: ['Khác', 'Other'],
};
export const groupLabel = (g: KeycodeGroup) => (LABELS[g.id] ? t(...LABELS[g.id]) : g.label);

export class Keycodes {
  readonly dict: Record<string, number>;
  private names: Record<number, string>;
  private info = new Map<string, IKeycode>();
  private codes = new Map<number, string>();
  readonly groups: KeycodeGroup[];

  constructor(
    definition: Definition,
    protocol: number,
    keycodesVersion: number | undefined,
    limits: {layers: number; macros: number},
  ) {
    this.dict = getBasicKeyDict(protocol, keycodesVersion);
    this.names = getByteToKey(this.dict);

    const custom: IKeycode[] = (definition.customKeycodes ?? []).map((k, i) => ({
      name: k.name,
      title: k.title,
      shortName: k.shortName,
      code: `CUSTOM(${i})`,
    }));
    const wt = 'lighting' in definition
      ? JSON.stringify(definition.lighting).includes('wt_')
      : definition.keycodes.includes('wt_lighting' as never);
    const known = (k: IKeycode) => keycodeInMaster(k.code, this.dict);
    const inLayers = (k: IKeycode) => {
      const n = k.code.match(/^\w+\((\d+)/)?.[1];
      return n === undefined || +n < limits.layers;
    };

    this.groups = getKeycodes(limits.macros)
      .flatMap((menu): KeycodeGroup[] => {
        switch (menu.id) {
          case 'wt_lighting':
            return wt ? [{...menu, id: 'lighting'}] : [];
          case 'qmk_lighting':
            return wt
              ? []
              : [{...menu, id: 'lighting', keycodes: getQMKLightingKeycodes(definition, protocol)}];
          case 'custom':
            return [{...menu, keycodes: custom}];
          case 'layers':
            return [{...menu, keycodes: menu.keycodes.filter(inLayers)}];
          default:
            return [menu];
        }
      })
      .concat(getOtherMenu(this.dict))
      .map((g) => ({
        id: g.id,
        label: g.label,
        keycodes: g.keycodes.filter(known),
      }))
      .filter((g) => g.keycodes.length > 0);

    for (const g of this.groups)
      for (const k of g.keycodes) if (!this.info.has(k.code)) this.info.set(k.code, k);
  }

  /**
   * Mã dạng chữ, ví dụ 0x04 -> KC_A. Bộ đọc của VIA viết sai một số giá trị lạ
   * (0x102 -> "C(undefined)"), nên mã nào không đổi ngược lại được thì viết hex
   * để sao lưu không mất dữ liệu.
   */
  toCode(byte: number): string {
    let code = this.codes.get(byte);
    if (code === undefined) {
      code = getCodeForByte(byte, this.dict, this.names) ?? '';
      if (this.toByte(code) !== byte) code = '0x' + byte.toString(16).padStart(4, '0');
      this.codes.set(byte, code);
    }
    return code;
  }

  /** Trả về undefined nếu không hiểu mã. Nhận cả tên cũ và số hex. */
  toByte(input: string): number | undefined {
    const text = input.trim();
    if (/^0x[0-9a-f]{1,4}$/i.test(text)) return parseInt(text, 16);
    if (text.startsWith('_')) return undefined;
    if (text in this.dict) return this.dict[text]; // vài mã MIDI có chữ thường, như MI_Cs
    const upper = text.toUpperCase();
    const code = deprecated[upper] ?? upper;
    if (code in this.dict) return this.dict[code];

    const simple = code.match(/^(TO|MO|DF|TG|OSL|TT|CUSTOM|MACRO)\((.*)\)$/);
    if (simple && !/^\s*\d+\s*$/.test(simple[2])) return undefined;
    const layered = code.match(/^(LT|LM)\(([^,]*),/);
    if (layered && !(/^\s*\d+\s*$/.test(layered[2]) && +layered[2] < 16)) return undefined;
    if (!/^\w+\(.*\)$/.test(code) || !keycodeInMaster(code, this.dict)) return undefined;
    try {
      const byte = getByteForCode(code, this.dict) || undefined;
      // Số layer vượt giới hạn bị VIA ép về giá trị lớn nhất: coi là mã sai
      if (simple && byte !== undefined) {
        const base = getByteForCode(`${simple[1]}(0)`, this.dict);
        if (byte - base !== +simple[2]) return undefined;
      }
      return byte;
    } catch {
      return undefined;
    }
  }

  /** Chữ in trên keycap. */
  label(byte: number): string {
    const code = this.toCode(byte);
    const k = this.info.get(code);
    if (k) return k.shortName && k.name.length > 5 ? k.shortName : k.name;
    // Với keycode ghép, hiện phím bên trong cho dễ đọc: LT(1,KC_A) -> LT1 A
    const lt = code.match(/^LT\((\d+),(.+)\)$/);
    if (lt) return `${this.inner(lt[2])}\nLT${lt[1]}`;
    const mt = code.match(/^MT\((.+),(.+)\)$/);
    if (mt) return `${this.inner(mt[2])}\n${mt[1].replace(/MOD_/g, '').replace(/ \| /g, '+')}`;
    return code.replace(/\bKC_/g, '').replace(/MOD_/g, '');
  }

  private inner(code: string) {
    return this.info.get(code)?.name.split('\n').pop() || code.replace('KC_', '');
  }

  title(byte: number): string {
    const code = this.toCode(byte);
    const title = this.info.get(code)?.title;
    return title ? `${title} · ${code}` : code;
  }
}
