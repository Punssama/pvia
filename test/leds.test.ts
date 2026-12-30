import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {commonMenus} from '@the-via/reader';
import {parseDefinition} from '../src/lib/definitions';
import {effectKey, LedSimulator, type LedPoint} from '../src/lib/leds';
import {readLight} from '../src/lib/light';
import {collectControls, dropdownOptions, resolveMenus, type MenuNode} from '../src/lib/menus';
import {rgbMatrixEffects} from '../src/vendor/via/rgb-matrix-menu';

const points: LedPoint[] = Array.from({length: 96}, (_, i) => ({
  row: Math.floor(i / 16), col: i % 16, x: Math.round(((i % 16) / 15) * 224), y: Math.round((Math.floor(i / 16) / 5) * 64), mod: i % 16 === 0,
}));
const base = {hue: 10, sat: 255, val: 200, speed: 127};
const {definition} = parseDefinition(readFileSync(new URL('./fixtures/cidoo-qk75.json', import.meta.url), 'utf8'));
const menus = resolveMenus(definition, 12);
const names = (nodes: MenuNode[]) =>
  dropdownOptions(collectControls(nodes).find((c) => /effect$/.test(String(c.content[0])))!).map((o) => o.label);
const frames = (effect: string, times: number[], hit?: number) => {
  const s = new LedSimulator(points);
  s.update(times[0] - 100, {...base, effect});
  if (hit !== undefined) s.hit(hit, times[0]);
  return times.map((t) => {
    s.update(t, {...base, effect});
    return [...s.rgb];
  });
};
const lit = (f: number[]) => f.filter((v) => v > 0).length;

describe('mô phỏng LED', () => {
  it('nhận ra mọi hiệu ứng của QK75 và của QMK', () => {
    const all = [...names(menus), ...rgbMatrixEffects, ...names(commonMenus.qmk_rgb_matrix as MenuNode[])];
    expect(all.length).toBeGreaterThan(130);
    expect(all.filter((n) => !effectKey(n))).toEqual([]);
  });
  it('mọi hiệu ứng chạy được ở mọi tốc độ', () => {
    for (const n of rgbMatrixEffects)
      for (const speed of [0, 127, 255])
        for (const val of [0, 1, 255]) {
          const s = new LedSimulator(points);
          for (let t = 1e5; t < 1e5 + 800; t += 16) {
            if (t % 160 === 0) s.hit(40, t);
            s.update(t, {...base, val, speed, effect: effectKey(n)!});
          }
          expect(Math.max(...s.rgb), n).toBeLessThanOrEqual(Math.max(val, 1));
        }
  });
  it('màu tĩnh không đổi, cầu vồng thì chạy', () => {
    const [a, b] = frames('solidcolor', [1000, 5000]);
    expect(a).toEqual(b);
    expect(new LedSimulator(points).update(0, {...base, effect: 'solidcolor'})).toBe(false);
    const [c, d] = frames('cycleleftright', [1000, 1500]);
    expect(c).not.toEqual(d);
  });
  it('nhóm phản ứng chỉ sáng quanh phím vừa nhấn rồi tắt', () => {
    const [soon, , late] = frames('solidreactivewide', [1000, 1100, 9000], 40);
    expect(soon[40 * 3] + soon[40 * 3 + 1] + soon[40 * 3 + 2]).toBeGreaterThan(100);
    expect(lit(soon)).toBeLessThan(150);
    expect(lit(late)).toBe(0);
    const s = new LedSimulator(points);
    s.update(0, {...base, effect: 'splash'});
    expect(s.update(20, {...base, effect: 'splash'})).toBe(false);
    s.hit(3, 30);
    expect(s.update(40, {...base, effect: 'splash'})).toBe(true);
    expect(s.update(9000, {...base, effect: 'splash'})).toBe(false);
  });
  it('không tắt sớm khi khung hình có mốc trước lúc nhấn', () => {
    const s = new LedSimulator(points);
    const c = {...base, speed: 4, effect: 'solidreactivemultiwide'};
    s.update(0, c);
    s.hit(40, 1006);
    expect(s.update(998, c)).toBe(true);
    s.update(1100, c);
    expect(Math.max(...s.rgb)).toBeGreaterThan(150);
  });
  it('đọc cấu hình đèn từ menu của hãng', () => {
    const v = (e: number) => ({
      id_qmk_rgb_matrix_brightness: [100], id_qmk_rgb_matrix_effect: [e],
      id_qmk_rgb_matrix_effect_speed: [255], id_qmk_rgb_matrix_color: [10, 200],
    });
    expect(readLight(menus, v(5))).toEqual({effect: 'breathing', known: true, hue: 10, sat: 200, val: 128, speed: 255});
    expect(readLight(menus, v(0))?.effect).toBe('off');
    expect(readLight(menus, v(45))?.effect).toBe('riverflow');
    expect(readLight([], {})).toBeUndefined();
  });
});
