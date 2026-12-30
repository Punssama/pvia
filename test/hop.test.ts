import {expect, it} from 'vitest';
import {Hop} from '../src/lib/hop';

const run = (seconds: number, fps: number) => {
  const h = new Hop([0, 100, 200]);
  const log: {x: number; y: number; sy: number; key: number; tilt: number}[] = [];
  for (let i = 0; i < seconds * fps; i++) {
    h.advance(1 / fps);
    log.push({x: h.x, y: h.y, sy: h.scaleY, key: Math.max(...h.keys.map((k) => k.x)), tilt: h.tilt});
  }
  return log;
};

it('nhảy qua lại, chạm đúng giữa từng phím', () => {
  const stops = run(12, 60).filter((p) => p.y < 1).map((p) => Math.round(p.x));
  const visits = stops.filter((x, i) => x !== stops[i - 1] && x % 100 === 0);
  expect(visits.slice(0, 7)).toEqual([0, 100, 200, 100, 0, 100, 200]);
});

it('co giãn, lún phím và nghiêng vừa phải, không nổ số', () => {
  const log = run(60, 60);
  const range = (k: keyof (typeof log)[0]) => [Math.min(...log.map((p) => p[k])), Math.max(...log.map((p) => p[k]))];
  const [low, high] = range('sy');
  expect(low).toBeLessThan(0.85);
  expect(high).toBeGreaterThan(1.08);
  expect(range('key')[1]).toBeGreaterThan(4);
  expect(range('key')[1]).toBeLessThan(18);
  expect(Math.max(...range('tilt').map(Math.abs))).toBeLessThan(20);
  expect(range('y')[1]).toBeGreaterThan(60);
});

it('chuyển động như nhau ở 30 và 144 khung/giây', () => {
  const a = run(5, 30).at(-1)!;
  const b = run(5, 144).at(-1)!;
  expect(Math.abs(a.x - b.x)).toBeLessThan(4);
  expect(Math.abs(a.y - b.y)).toBeLessThan(6);
});
