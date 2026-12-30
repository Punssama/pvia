/**
 * Chạy lại các hiệu ứng RGB Matrix của QMK trên trình duyệt, chuyển từ
 * quantum/rgb_matrix/animations (GPL-2.0-or-later).
 *
 * VIA không cho đọc màu từng LED, nên đây là tính lại từ hiệu ứng, màu, tốc độ
 * đọc được trên bàn phím. Pha của hiệu ứng có thể lệch so với bàn phím thật.
 * Toạ độ như QMK: x 0-224, y 0-64, tâm (112, 32). Mọi giá trị 8 bit, tự quay vòng.
 */
export type LedPoint = {x: number; y: number; row: number; col: number; mod: boolean};
export type LedConfig = {effect: string; hue: number; sat: number; val: number; speed: number};

type HSV = [number, number, number];
type Frame = {t: number; n: number; init: boolean; now: number};
type Effect = {
  live: 'never' | 'always' | 'hits';
  run: (s: LedSimulator, c: LedConfig, f: Frame) => void;
};

const FRAME = 16;
const MAX_HITS = 8;
const CX = 112;
const CY = 32;

const u8 = (v: number) => v & 255;
const scale8 = (v: number, by: number) => (u8(v) * (1 + u8(by))) >> 8;
const scale16 = (v: number, by: number) => Math.floor(((v & 0xffff) * (1 + u8(by))) / 256);
const add = (a: number, b: number) => Math.min(255, a + b);
const sub = (a: number, b: number) => Math.max(0, a - b);
const sin8 = (t: number) => Math.round(128 + 127 * Math.sin((u8(t) / 128) * Math.PI));
const cos8 = (t: number) => sin8(t + 64);
const abs8 = (v: number) => Math.abs((u8(v) << 24) >> 24);
const atan8 = (dy: number, dx: number) => u8(Math.round((Math.atan2(dy, dx) / Math.PI) * 128));
const dist8 = (dx: number, dy: number) => u8(Math.floor(Math.hypot(dx, dy)));
/** Mốc của khung hình có thể sớm hơn lúc nhấn vài ms, nên phải chặn số âm. */
const since = (at: number, now: number) => Math.min(65535, Math.max(0, now - at));
const rnd = (max = 256, min = 0) => min + Math.floor(Math.random() * (max - min));
const pulse = (t: number) => Math.min(255, abs8(sin8(t) - 128) * 2);

export const hsvToRgb = (h: number, s: number, v: number): [number, number, number] => {
  const hue = (u8(h) / 256) * 6;
  const i = Math.floor(hue);
  const f = hue - i;
  const S = u8(s) / 255;
  const V = u8(v);
  const p = V * (1 - S);
  const q = V * (1 - S * f);
  const t = V * (1 - S * (1 - f));
  return ([[V, t, p], [q, V, p], [p, V, t], [p, q, V], [t, p, V], [V, p, q]] as const)[i].map(Math.round) as [number, number, number];
};

/** Hiệu ứng tính riêng cho từng LED theo thời gian. */
const each =
  (divide: number, extra: number, math: (c: LedConfig, p: LedPoint, t: number, i: number) => HSV): Effect => ({
    live: 'always',
    run(s, c, f) {
      const t = u8(scale16(f.t, add(Math.floor(c.speed / divide), extra)));
      s.points.forEach((p, i) => s.set(i, math(c, p, t, i)));
    },
  });
const byIndex = (m: (c: LedConfig, p: LedPoint, t: number, i: number) => HSV) => each(4, 1, m);
const byCenter = (m: (c: LedConfig, dx: number, dy: number, t: number) => HSV) =>
  each(2, 0, (c, p, t) => m(c, p.x - CX, p.y - CY, t));
const beacon = (k: number, wheels = false) =>
  each(4, 0, (c, p, t) => {
    // Runner của QMK truyền cos vào tham số "sin" và ngược lại
    const a = cos8(t) - 128;
    const b = sin8(t) - 128;
    const dx = wheels ? 56 - Math.abs(p.x - CX) : p.x - CX;
    return [c.hue + Math.trunc(((p.y - CY) * k * b + dx * k * a) / 128), c.sat, c.val];
  });

const still = (m: (c: LedConfig, p: LedPoint) => HSV): Effect => ({
  live: 'never',
  run: (s, c) => s.points.forEach((p, i) => s.set(i, m(c, p))),
});

const reactiveHue = (c: LedConfig, f: Frame) => u8(scale16(f.t, add(c.speed, 8) >> 4));

const reactive = (m: (c: LedConfig, hue: number, offset: number) => HSV, live: Effect['live']): Effect => ({
  live,
  run(s, c, f) {
    const speed = add(c.speed, 1);
    const hue = reactiveHue(c, f);
    s.points.forEach((_, i) => {
      const hit = s.hits.findLast((h) => h.index === i);
      const offset = hit ? Math.min(255, scale16(since(hit.at, f.now), speed)) : 255;
      s.set(i, m(c, hue, offset));
    });
  },
});

/** Hiệu ứng lan ra từ những phím vừa nhấn. `math` trả về [hue, độ tắt 0-255]. */
const splash = (
  multi: boolean,
  math: (hue: number, dx: number, dy: number, dist: number, tick: number, c: LedConfig, f: Frame) => [number, number],
): Effect => ({
  live: 'hits',
  run(s, c, f) {
    const speed = add(c.speed, 1);
    const hits = multi ? s.hits : s.hits.slice(-1);
    s.points.forEach((p, i) => {
      let hue = c.hue;
      let v = 0;
      for (const h of hits) {
        const o = s.points[h.index];
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const tick = scale16(since(h.at, f.now), speed);
        const [next, effect] = math(hue, dx, dy, dist8(dx, dy), tick, c, f);
        hue = next;
        // uint16 âm sẽ quay thành số rất lớn, tức là chưa lan tới
        v = add(v, 255 - (effect < 0 || effect > 255 ? 255 : effect));
      }
      s.set(i, [hue, c.sat, scale8(v, c.val)]);
    });
  },
});
const wide = (m: boolean) => splash(m, (_h, _x, _y, d, tick, c, f) => [reactiveHue(c, f), tick + d * 5]);
const cross = (m: boolean) =>
  splash(m, (_h, dx, dy, d, tick, c, f) => [
    reactiveHue(c, f),
    tick + d + Math.min(255, Math.abs(dx) * 16, Math.abs(dy) * 16),
  ]);
const nexus = (m: boolean) =>
  splash(m, (_h, dx, dy, d, tick, c) => [
    c.hue + Math.trunc(dy / 4),
    d > 72 || (Math.abs(dx) > 8 && Math.abs(dy) > 8) ? 255 : tick - d,
  ]);
const rainbowSplash = (m: boolean) =>
  splash(m, (h, _x, _y, d, tick) => {
    const e = tick - d;
    return [h + (e < 0 || e > 255 ? 255 : e), e];
  });
const solidSplash = (m: boolean) => splash(m, (h, _x, _y, d, tick) => [h, tick - d]);

/** Cứ một lúc lại đổi màu một LED ngẫu nhiên. */
const drops = (plus: number, every: number, paint: (c: LedConfig, f: Frame) => HSV): Effect => ({
  live: 'always',
  run(s, c, f) {
    if (f.init) s.points.forEach((_, i) => s.set(i, paint(c, f)));
    else if (scale16(f.t, add(c.speed, plus)) % every === 0) s.set(rnd(s.points.length), paint(c, f));
  },
});
const star = (c: LedConfig, f: Frame) => scale8(pulse(scale16(f.t, c.speed >> 3)), c.val);
const randomPixel = (c: LedConfig): HSV => (rnd() & 2 ? [0, 0, 0] : [rnd(), rnd(255, 127), c.val]);
const flowDelay = (c: LedConfig) => 3000 / Math.max(1, scale16(add(c.speed, 16), 16));

const heat: Effect = {
  live: 'hits',
  run(s, c, f) {
    if (f.init) s.buffer.fill(0);
    const cool = f.now - s.timer >= 25;
    if (cool) s.timer = f.now;
    s.points.forEach((_, i) => {
      const v = s.buffer[i];
      s.set(i, [170 - sub(v, 85), c.sat, scale8((add(170, v) - 170) * 3, c.val)]);
      if (cool) s.buffer[i] = sub(v, 1);
    });
  },
};

const digitalRain: Effect = {
  live: 'always',
  run(s, c, f) {
    const max = Math.max(1, c.val);
    const {grid, rows, cols} = s;
    if (f.init) {
      grid.fill(0);
      s.drop = s.decay = 0;
    }
    const decayTicks = Math.floor(255 / max);
    s.decay++;
    for (let col = 0; col < cols; col++)
      for (let row = 0; row < rows; row++) {
        const at = row * cols + col;
        if (row === 0 && s.drop === 0 && Math.random() < 1 / 24) grid[at] = max;
        else if (grid[at] > 0 && grid[at] < max && s.decay === decayTicks) grid[at]--;
      }
    const pure = (max * 3) >> 2;
    s.points.forEach((p, i) => {
      const v = p.row < 0 ? 0 : grid[p.row * cols + p.col];
      const boost = v > pure ? Math.floor((pure * (v - pure)) / (max - pure)) : 0;
      s.rgb.set(v > pure ? [boost, max, boost] : [0, Math.floor((max * v) / Math.max(1, pure)), 0], i * 3);
    });
    if (s.decay >= decayTicks) s.decay = 0;
    if (++s.drop <= 28) return;
    s.drop = 0;
    for (let row = rows - 1; row > 0; row--)
      for (let col = 0; col < cols; col++) {
        const at = row * cols + col;
        if (row === rows - 1 && grid[at] === max) grid[at]--;
        if (grid[at - cols] >= max) {
          grid[at - cols] = max - 1;
          grid[at] = max;
        }
      }
  },
};

const bandSat = (c: LedConfig, s: number): HSV => [c.hue, scale8(Math.max(0, s), c.sat), c.val];
const bandVal = (c: LedConfig, v: number): HSV => [c.hue, c.sat, scale8(Math.max(0, v), c.val)];
const starlightPhase = (s: LedSimulator, i: number) => (s.buffer[i] ||= rnd(256, 1));

const EFFECTS: Record<string, Effect> = {
  off: still(() => [0, 0, 0]),
  solidcolor: still((c) => [c.hue, c.sat, c.val]),
  alphasmods: still((c, p) => [c.hue + (p.mod ? c.speed : 0), c.sat, c.val]),
  gradientupdown: still((c, p) => [c.hue + scale8(64, c.speed) * (p.y >> 4), c.sat, c.val]),
  gradientleftright: still((c, p) => [c.hue + ((scale8(64, c.speed) * p.x) >> 5), c.sat, c.val]),
  breathing: byIndex((c, _p, t) => [c.hue, c.sat, scale8(pulse(t >> 1), c.val)]),
  bandsat: byIndex((c, p, t) => bandSat(c, c.sat - Math.abs(scale8(p.x, 228) + 28 - t) * 8)),
  bandval: byIndex((c, p, t) => bandVal(c, c.val - Math.abs(scale8(p.x, 228) + 28 - t) * 8)),
  pinwheelsat: byCenter((c, dx, dy, t) => bandSat(c, u8(c.sat - t - atan8(dy, dx) * 3))),
  pinwheelval: byCenter((c, dx, dy, t) => bandVal(c, u8(c.val - t - atan8(dy, dx) * 3))),
  spiralsat: byCenter((c, dx, dy, t) => bandSat(c, u8(c.sat + dist8(dx, dy) - t - atan8(dy, dx)))),
  spiralval: byCenter((c, dx, dy, t) => bandVal(c, u8(c.val + dist8(dx, dy) - t - atan8(dy, dx)))),
  cycleall: byIndex((c, _p, t) => [t, c.sat, c.val]),
  cycleleftright: byIndex((c, p, t) => [p.x - t, c.sat, c.val]),
  cycleupdown: byIndex((c, p, t) => [p.y - t, c.sat, c.val]),
  rainbowmovingchevron: byIndex((c, p, t) => [c.hue + Math.abs(p.y - CY) + p.x - t, c.sat, c.val]),
  cycleoutin: byCenter((c, dx, dy, t) => [((3 * dist8(dx, dy)) >> 1) + t, c.sat, c.val]),
  cycleoutindual: byCenter((c, dx, dy, t) => [3 * dist8(CX / 2 - Math.abs(dx), dy) + t, c.sat, c.val]),
  cyclepinwheel: byCenter((c, dx, dy, t) => [atan8(dy, dx) + t, c.sat, c.val]),
  cyclespiral: byCenter((c, dx, dy, t) => [dist8(dx, dy) - t - atan8(dy, dx), c.sat, c.val]),
  dualbeacon: beacon(1),
  rainbowbeacon: beacon(2),
  rainbowpinwheels: beacon(3, true),
  flowerblooming: {
    live: 'always',
    run(s, c, f) {
      const t = u8(scale16(f.t, add(Math.floor(c.speed / 10), 1)));
      s.points.forEach((p, i) => {
        const low = p.y > CY;
        const rgb = hsvToRgb(p.x * 3 - p.y * 3 + (low ? t : -t), c.sat, c.val);
        s.rgb.set(low ? rgb.reverse() : rgb, i * 3);
      });
    },
  },
  raindrops: drops(16, 10, (c) => [c.hue - 32 * rnd(3), c.sat, c.val]),
  jellybeanraindrops: drops(16, 5, (c) => [rnd(), rnd(255, 127), c.val]),
  huebreathing: byIndex((c, _p, t) => [c.hue + scale8(pulse(t >> 1), 12), c.sat, c.val]),
  huependulum: byIndex((c, p, t) => [c.hue + scale8(abs8(sin8(t) + p.x - 128) * 2, 12), c.sat, c.val]),
  huewave: byIndex((c, p, t) => [c.hue + scale8(abs8(p.x - t), 24), c.sat, c.val]),
  pixelrain: {
    live: 'always',
    run(s, c, f) {
      if (f.init) s.rgb.fill(0);
      if (f.now < s.timer) return;
      s.set(rnd(s.points.length), randomPixel(c));
      s.timer = f.now + 2048 - scale16(1792, c.speed);
    },
  },
  pixelflow: {
    live: 'always',
    run(s, c, f) {
      const n = s.points.length;
      if (f.init) s.points.forEach((_, i) => s.set(i, randomPixel(c)));
      if (f.now < s.timer) return;
      s.rgb.copyWithin(0, 3);
      s.set(n - 1, randomPixel(c));
      s.timer = f.now + flowDelay(c);
    },
  },
  pixelfractal: {
    live: 'always',
    run(s, c, f) {
      const {grid, rows, cols} = s;
      const mid = cols >> 1;
      if (f.init) grid.fill(0);
      if (f.now < s.timer) return;
      s.points.forEach((p, i) => {
        const col = Math.min(p.col, cols - 1 - p.col);
        s.set(i, p.row >= 0 && col < mid && grid[p.row * cols + col] ? [c.hue, c.sat, c.val] : [0, 0, 0]);
      });
      for (let row = 0; row < rows; row++) {
        const at = row * cols;
        grid.copyWithin(at, at + 1, at + mid);
        grid[at + mid - 1] = +!(rnd() & 3);
      }
      s.timer = f.now + flowDelay(c);
    },
  },
  typingheatmap: heat,
  digitalrain: digitalRain,
  solidreactivesimple: reactive((c, hue, o) => [hue, c.sat, scale8(255 - o, c.val)], 'hits'),
  solidreactive: reactive((c, hue, o) => [hue + scale8(255 - o, 64), c.sat, c.val], 'always'),
  solidreactivewide: wide(false),
  solidreactivemultiwide: wide(true),
  solidreactivecross: cross(false),
  solidreactivemulticross: cross(true),
  solidreactivenexus: nexus(false),
  solidreactivemultinexus: nexus(true),
  splash: rainbowSplash(false),
  multisplash: rainbowSplash(true),
  solidsplash: solidSplash(false),
  solidmultisplash: solidSplash(true),
  starlight: drops(5, 5, (c, f) => [c.hue, c.sat, star(c, f)]),
  starlightdualhue: drops(5, 5, (c, f) => [c.hue + rnd(31), c.sat, star(c, f)]),
  starlightdualsat: drops(5, 5, (c, f) => [c.hue, c.sat + rnd(31), star(c, f)]),
  starlightsmooth: {
    live: 'always',
    run(s, c, f) {
      if (f.init) s.buffer.fill(0);
      const t = u8(scale16(f.t, add(c.speed >> 2, 1)));
      s.points.forEach((_, i) =>
        s.set(i, [c.hue, c.sat, scale8(pulse(u8(t + starlightPhase(s, i)) >> 1), c.val)]),
      );
    },
  },
  riverflow: {
    live: 'always',
    run: (s, c, f) =>
      s.points.forEach((_, i) =>
        s.set(i, [c.hue, c.sat, scale8(pulse(scale16(f.t + i * 315, c.speed >> 3)), c.val)]),
      ),
  },
};

/** Hiệu ứng cần biết phím nào vừa được nhấn. */
const REACTIVE = /reactive|splash|heatmap/;

/** Tên trong file của hãng mỗi nơi một kiểu: "Pinwheel Sat.", "band_pinwheel_sat"… */
export const effectKey = (name: string): string | undefined => {
  const id = name
    .toLowerCase()
    .replace(/\([^)]*\)|[^a-z]/g, '')
    .replace(/^band(?=pinwheel|spiral)/, '');
  if (id in EFFECTS) return id;
  if (/^(none|off|alloff|disable|disabled)$/.test(id)) return 'off';
  if (/^(solid|static|on)$/.test(id)) return 'solidcolor';
  // Vài hiệu ứng RGBLight (đèn gầm) có bản tương đương
  if (/^rainbowmood/.test(id)) return 'cycleall';
  if (/^rainbowswirl/.test(id)) return 'cycleleftright';
  if (/^(static)?gradient/.test(id)) return 'gradientleftright';
  if (/^breath/.test(id)) return 'breathing';
  return undefined;
};

export const isReactive = (effect: string) => REACTIVE.test(effect);

export class LedSimulator {
  readonly rgb: Uint8Array;
  readonly buffer: Uint8Array;
  readonly grid: Uint8Array;
  readonly rows: number;
  readonly cols: number;
  hits: {index: number; at: number}[] = [];
  timer = 0;
  drop = 0;
  decay = 0;
  private effect = '';
  private last = -Infinity;

  constructor(readonly points: LedPoint[]) {
    this.rgb = new Uint8Array(points.length * 3);
    this.buffer = new Uint8Array(points.length);
    this.rows = Math.max(0, ...points.map((p) => p.row)) + 1;
    this.cols = Math.max(0, ...points.map((p) => p.col)) + 1;
    this.grid = new Uint8Array(this.rows * this.cols);
  }

  set(i: number, [h, s, v]: HSV) {
    this.rgb.set(hsvToRgb(h, s, v), i * 3);
  }

  hit(index: number, now: number) {
    this.hits = [...this.hits, {index, at: now}].slice(-MAX_HITS);
    const o = this.points[index];
    this.points.forEach((p, i) => {
      const d = dist8(p.x - o.x, p.y - o.y);
      const heatUp = i === index ? 64 : d <= 40 ? Math.min(16, 40 - d) : 0;
      if (this.effect === 'typingheatmap') this.buffer[i] = add(this.buffer[i], heatUp);
    });
  }

  /** Tính khung hình ở thời điểm `now` (ms). Trả về true nếu còn chuyển động. */
  update(now: number, c: LedConfig): boolean {
    const effect = EFFECTS[c.effect] ?? EFFECTS.solidcolor;
    const init = c.effect !== this.effect;
    if (init) {
      this.effect = c.effect;
      this.timer = 0;
      this.hits = [];
    }
    if (init || effect.live === 'never' || now - this.last >= FRAME - 1) {
      // Bù các khung bị lỡ cho hiệu ứng đếm theo khung; tối đa 4 để không giật
      const frames = init || effect.live === 'never' ? 1 : Math.min(4, Math.max(1, Math.round((now - this.last) / FRAME)));
      for (let n = frames - 1; n >= 0; n--) {
        const at = now - n * FRAME;
        effect.run(this, c, {t: Math.floor(at), now: at, n, init: init && n === frames - 1});
      }
      this.last = now;
    }
    if (effect.live !== 'hits') return effect.live === 'always';
    return (
      this.hits.some((h) => scale16(since(h.at, now), add(c.speed, 1)) < 255 + 230) ||
      (c.effect === 'typingheatmap' && this.buffer.some((v) => v > 0))
    );
  }
}
