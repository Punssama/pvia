import {t} from './i18n';

/**
 * Macro viết dạng chữ, cùng cú pháp với VIA:
 *   xin chao           gõ nguyên văn
 *   {KC_ENT}           nhấn rồi nhả
 *   {KC_LCTL,KC_C}     tổ hợp phím
 *   {+KC_LSFT}{-KC_LSFT}  giữ / nhả
 *   {200}              chờ 200 ms (giao thức 11 trở lên)
 *   \{                 dấu ngoặc nhọn
 */
const PREFIX = 1;
const TAP = 1;
const DOWN = 2;
const UP = 3;
const DELAY = 4;
const DELAY_END = 0x7c;

export type MacroDict = {
  toByte(code: string): number | undefined;
  toCode(byte: number): string;
};

export class MacroSyntaxError extends Error {}

export const supportsDelay = (protocol: number) => protocol >= 11;

export const encodeMacro = (text: string, dict: MacroDict, protocol: number): number[] => {
  const out: number[] = [];
  const action = (kind: number, code: string) => {
    const byte = dict.toByte(code);
    if (byte === undefined || byte === 0)
      throw new MacroSyntaxError(t(`Không hiểu mã phím "${code}"`, `Unknown keycode "${code}"`));
    if (byte > 0xff)
      throw new MacroSyntaxError(t(`"${code}" không dùng được trong macro, chỉ nhận phím cơ bản`, `"${code}" cannot be used in a macro, only basic keys can`));
    out.push(...(protocol >= 11 ? [PREFIX] : []), kind, byte);
  };

  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '{') {
      out.push('{'.charCodeAt(0));
      i++;
      continue;
    }
    if (text[i] !== '{') {
      const c = text.charCodeAt(i);
      // Firmware gõ macro theo bảng ASCII; các byte 1-4 là mã điều khiển
      if (c > 0x7e || (c < 0x20 && c !== 0x0a && c !== 0x09))
        throw new MacroSyntaxError(t(`Macro chỉ gõ được ký tự ASCII, không gõ được "${text[i]}"`, `Macros can only type ASCII, not "${text[i]}"`));
      out.push(c);
      continue;
    }
    const end = text.indexOf('}', i);
    if (end < 0) throw new MacroSyntaxError(t('Thiếu dấu } đóng khối phím', 'A key block is missing its closing }'));
    const body = text.slice(i + 1, end).replace(/\s+/g, '');
    i = end;
    if (!body) throw new MacroSyntaxError(t('Khối {} đang rỗng. Muốn gõ dấu { thì viết \\{', 'Empty {} block. To type a { write \\{'));
    if (/^\d+$/.test(body)) {
      if (!supportsDelay(protocol))
        throw new MacroSyntaxError(t('Firmware này không hỗ trợ độ trễ trong macro', 'This firmware does not support delays in macros'));
      if (+body > 9999) throw new MacroSyntaxError(t('Độ trễ tối đa là 9999 ms', 'The longest delay is 9999 ms'));
      out.push(PREFIX, DELAY, ...[...String(+body)].map((c) => c.charCodeAt(0)), DELAY_END);
      continue;
    }
    const sign = body[0] === '+' || body[0] === '-' ? body[0] : '';
    const codes = body.slice(sign.length).split(',').filter(Boolean);
    if (!codes.length) throw new MacroSyntaxError(t(`Khối {${body}} không có mã phím`, `Block {${body}} has no keycode`));
    if (sign) {
      if (codes.length > 1) throw new MacroSyntaxError(t(`{${body}}: chỉ giữ/nhả một phím mỗi khối`, `{${body}}: hold or release one key per block`));
      action(sign === '+' ? DOWN : UP, codes[0]);
    } else if (codes.length === 1) {
      action(TAP, codes[0]);
    } else {
      codes.forEach((c) => action(DOWN, c));
      [...codes].reverse().forEach((c) => action(UP, c));
    }
  }
  return out;
};

export const encodeMacros = (macros: string[], dict: MacroDict, protocol: number): number[] =>
  macros.flatMap((text, i) => {
    try {
      return [...encodeMacro(text, dict, protocol), 0];
    } catch (e) {
      if (e instanceof MacroSyntaxError) throw new MacroSyntaxError(`M${i}: ${e.message}`);
      throw e;
    }
  });

type Step = {kind: 'tap' | 'down' | 'up'; code: string} | {kind: 'raw'; text: string};

/** Gộp chuỗi giữ A, giữ B, nhả B, nhả A thành {A,B}. */
const writeSteps = (steps: Step[]): string => {
  let out = '';
  for (let i = 0; i < steps.length; ) {
    let n = 0;
    while (steps[i + n]?.kind === 'down') n++;
    let chord = n > 1;
    for (let k = 0; chord && k < n; k++) {
      const up = steps[i + n + k];
      const down = steps[i + n - 1 - k];
      chord = up?.kind === 'up' && down.kind === 'down' && up.code === down.code;
    }
    if (chord) {
      out += `{${steps.slice(i, i + n).map((s) => (s as {code: string}).code).join(',')}}`;
      i += n * 2;
      continue;
    }
    const s = steps[i++];
    out +=
      s.kind === 'raw' ? s.text : `{${s.kind === 'down' ? '+' : s.kind === 'up' ? '-' : ''}${s.code}}`;
  }
  return out;
};

export const decodeMacros = (
  bytes: number[],
  count: number,
  dict: MacroDict,
  protocol: number,
): string[] => {
  const macros: string[] = [];
  let steps: Step[] = [];
  const kinds = {[TAP]: 'tap', [DOWN]: 'down', [UP]: 'up'} as const;
  for (let i = 0; i < bytes.length && macros.length < count; i++) {
    let b = bytes[i];
    if (b === 0) {
      macros.push(writeSteps(steps));
      steps = [];
      continue;
    }
    const isAction = protocol >= 11 ? b === PREFIX : b <= UP;
    if (!isAction) {
      const c = String.fromCharCode(b);
      steps.push({kind: 'raw', text: c === '{' ? '\\{' : c});
      continue;
    }
    if (protocol >= 11) b = bytes[++i];
    if (protocol >= 11 && b === DELAY) {
      let ms = '';
      while (++i < bytes.length && bytes[i] !== DELAY_END) ms += String.fromCharCode(bytes[i]);
      steps.push({kind: 'raw', text: `{${ms}}`});
    } else if (b === TAP || b === DOWN || b === UP) {
      steps.push({kind: kinds[b], code: dict.toCode(bytes[++i])});
    }
  }
  while (macros.length < count) macros.push('');
  return macros;
};
