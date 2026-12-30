import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {makeBackup, readBackup} from '../src/lib/backup';
import {DefinitionError, encoderIds, parseDefinition, visibleKeys} from '../src/lib/definitions';
import {evaluate, isShown} from '../src/lib/expression';
import {Keyboard} from '../src/lib/keyboard';
import {Keycodes} from '../src/lib/keycodes';
import {decodeMacros, encodeMacros, MacroSyntaxError} from '../src/lib/macros';
import {ViaProtocol} from '../src/lib/protocol';
import {parseCharge} from '../src/lib/battery';
import {readLight} from '../src/lib/light';
import {resolveMenus} from '../src/lib/menus';
import {FakeKeyboard} from './fake-keyboard';

const fixture = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');
const qk75 = parseDefinition(fixture('cidoo-qk75.json'));
const keycodes = new Keycodes(qk75.definition, 12, undefined, {layers: 4, macros: 16});

describe('file định nghĩa', () => {
  it('đọc JSON của hãng CIDOO QK75', () => {
    expect(qk75.id).toBe(0x36b0 * 65536 + 0x30cc);
    expect(qk75.version).toBe('v3');
    expect(visibleKeys(qk75.definition, [])).toHaveLength(82);
    expect(encoderIds(qk75.definition)).toEqual([0]);
  });
  it('đọc lại được bản đã biên dịch', () => {
    expect(parseDefinition(JSON.stringify(qk75.definition)).id).toBe(qk75.id);
  });
  it('nhận file v2', () => {
    expect(parseDefinition(fixture('v2_valid_definition.json')).version).toBe('v2');
  });
  it('từ chối file sai và nói rõ lý do', () => {
    expect(() => parseDefinition('{oops')).toThrow(/không phải JSON/);
    expect(() => parseDefinition('[]')).toThrow(DefinitionError);
    expect(() => parseDefinition('{"name":"x"}')).toThrow(/Thiếu trường/);
    expect(() => parseDefinition(fixture('v3_invalid_definition.json'))).toThrow(DefinitionError);
    expect(() => parseDefinition('{"vendorProductId":1,"layers":[]}')).toThrow(/sao lưu/);
  });
});

describe('keycode', () => {
  it.each([
    ['KC_A', 0x04], ['MO(1)', 0x5221], ['LT(1,KC_SPC)', 0x412c], ['CUSTOM(0)', 0x7e00],
    ['MACRO(3)', 0x7703], ['S(KC_1)', 0x021e], ['0x7c16', 0x7c16], ['KC_NO', 0], ['kc_tild', 0x0235],
  ])('%s', (code, byte) => expect(keycodes.toByte(code)).toBe(byte));
  it('báo mã không tồn tại', () => {
    for (const bad of ['KC_BOGUS', 'LT(1,KC_BOGUS)', '', 'MO()', 'MO(99)', 'LT(16,KC_A)', 'LT(,KC_A)', 'MT(MOD_LCTL,KC_BOGUS)', '_QK_KB'])
      expect(keycodes.toByte(bad), bad).toBeUndefined();
  });
  it('mọi mã trong bảng chọn đều ghi được', () => {
    for (const g of keycodes.groups)
      for (const k of g.keycodes) expect(keycodes.toByte(k.code), k.code).toBeDefined();
  });
  it('mã phím của hãng có tên riêng', () => expect(keycodes.label(0x7e01)).toBe('BLE1'));
  it('mọi giá trị 16 bit đổi sang chữ rồi đổi lại đều giữ nguyên ', () => {
    const wrong: string[] = [];
    for (let b = 0; b <= 0xffff; b++) {
      const code = keycodes.toCode(b);
      const back = keycodes.toByte(code);
      if (back !== b) wrong.push(`0x${b.toString(16)} ${code} ${back}`);
    }
    expect(wrong.slice(0, 20)).toEqual([]);
  });
});

describe('macro', () => {
  const list = ['Xin chao{KC_ENT}', '{KC_LCTL,KC_C}{200}{+KC_LSFT}ab{-KC_LSFT}', 'a\\{b}', ''];
  it.each([12])('mã hoá rồi giải mã, giao thức %i', (p) =>
    expect(decodeMacros(encodeMacros(list, keycodes, p), 4, keycodes, p)).toEqual(list));
  it('giao thức cũ không có độ trễ', () => {
    expect(encodeMacros(['{KC_A}'], keycodes, 9)).toEqual([1, 4, 0]);
    expect(() => encodeMacros(['{200}'], keycodes, 9)).toThrow(/độ trễ/);
  });
  it.each(['{', '{}', '{KC_BOGUS}', 'chào', '{MO(1)}', '{+KC_A,KC_B}'])('từ chối %s', (t) =>
    expect(() => encodeMacros([t], keycodes, 12)).toThrow(MacroSyntaxError));
});

describe('showIf', () => {
  it('tính đúng', () => {
    const v = {a: [3], b: [0, 7]};
    expect(evaluate('{a} != 0 && {a} != 24', v)).toBe(1);
    expect(evaluate('{b.1} == 7 && ( {a} < 2 || ({a} > 2 && {a} != 9) ) ', v)).toBe(1);
    expect(evaluate('!{a} || {b} == 1', v)).toBe(0);
  });
  it('không chạy mã lạ', () => {
    expect(() => evaluate('alert(1)', {})).toThrow();
    expect(isShown('alert(1)', {})).toBe(true);
  });
});

describe('bàn phím giả lập', () => {
  const connect = async () => {
    const fake = new FakeKeyboard();
    fake.keymap.set([0, 0x29], 0);
    fake.encoders.set([0, 0xaa, 0, 0xa9]);
    const proto = new ViaProtocol(fake, 200);
    return {fake, kb: await Keyboard.load(proto, qk75.definition, () => {})};
  };

  it('đọc keymap, núm xoay, đèn', async () => {
    const {kb} = await connect();
    expect(kb.initial.layers).toHaveLength(4);
    expect(kb.initial.layers.every((l) => l.length === 96)).toBe(true);
    expect(keycodes.toCode(kb.initial.layers[0][0])).toBe('KC_ESC');
    expect(kb.initial.encoders[0][0].map((b) => keycodes.toCode(b))).toEqual(['KC_VOLD', 'KC_VOLU']);
    expect(kb.initial.values.id_qmk_rgb_matrix_color.slice(0, 2)).toEqual([10, 255]);
  });

  it('sao lưu rồi khôi phục', async () => {
    const {kb, fake} = await connect();
    const snap = structuredClone(kb.initial);
    snap.layers[3][95] = keycodes.toByte('LT(1,KC_SPC)')!;
    snap.encoders[2][0] = [4, 5];
    snap.macros[15] = 'abc{KC_ENT}';
    const text = JSON.stringify(makeBackup(kb.definition, snap, kb.keycodes));
    await kb.restore(readBackup(text, kb.definition, kb.initial, kb.keycodes), () => {});
    const again = await Keyboard.load(new ViaProtocol(fake, 200), qk75.definition, () => {});
    expect(again.initial.layers).toEqual(snap.layers);
    expect(again.initial.encoders).toEqual(snap.encoders);
    expect(again.initial.macros).toEqual(snap.macros);
  });

  it('không ghi gì khi macro vượt bộ nhớ', async () => {
    const {kb, fake} = await connect();
    const before = fake.keymap.slice();
    const snap = structuredClone(kb.initial);
    snap.layers[0][1] = 9;
    snap.macros[0] = 'x'.repeat(400);
    await expect(kb.restore(snap, () => {})).rejects.toThrow(/dài hơn/);
    expect(fake.keymap).toEqual(before);
  });

  it('gộp lần lưu đèn, đọc ma trận phím', async () => {
    const {kb, fake} = await connect();
    for (let i = 0; i < 5; i++) await kb.setCustom([3, 1], [i]);
    await new Promise((r) => setTimeout(r, 500));
    expect(fake.saves).toEqual([3]);
    fake.pressed.add(5 * 16 + 15).add(1);
    const m = await kb.proto.matrixState(qk75.definition.matrix, 12);
    expect(m.flatMap((v, i) => (v ? [i] : []))).toEqual([1, 95]);
  });

  it('báo lỗi khi mất kết nối, lệnh sau vẫn chạy', async () => {
    const fake = new FakeKeyboard();
    const proto = new ViaProtocol(fake, 50);
    const send = fake.send.bind(fake);
    fake.send = async () => {};
    await expect(proto.protocolVersion()).rejects.toThrow(/không trả lời/);
    fake.send = send;
    expect(await proto.protocolVersion()).toBe(12);
  });
});

describe('đèn và pin', () => {
  const menus = resolveMenus(qk75.definition, 12);
  const values = (effect: number) => ({
    id_qmk_rgb_matrix_brightness: [100], id_qmk_rgb_matrix_effect: [effect],
    id_qmk_rgb_matrix_effect_speed: [255], id_qmk_rgb_matrix_color: [10, 200],
  });
  it('đọc trạng thái đèn từ menu của hãng', () => {
    expect(readLight(menus, values(0))?.mode).toBe('off');
    expect(readLight(menus, values(5))).toEqual({mode: 'breathing', hue: 10, sat: 200, level: 0.5, speed: 1});
    expect(readLight(menus, values(17))?.mode).toBe('rainbow');
    expect(readLight([], {})).toBeUndefined();
  });
  it('đọc trạng thái sạc chuẩn Bluetooth', () => {
    const v = (...b: number[]) => new DataView(Uint8Array.from(b).buffer);
    expect(parseCharge(v(0, 0b0100011, 0))).toBe('charging');
    expect(parseCharge(v(0, 0b1000001, 0))).toBe('discharging');
    expect(parseCharge(v(0, 1, 0))).toBeUndefined();
    expect(parseCharge(v(0))).toBeUndefined();
  });
});
