import type {VIAKey} from '@the-via/reader';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {LedSimulator} from './leds';
import type {Light} from './light';
import type {Colors} from './themes';

/** Đổi layer: sóng toả từ phím Fn (hoặc từ mép nếu layer không có phím riêng). */
export type LayerWave = {id: number; origin?: string; up: boolean};

export type KeyLook = {id: string; text: string; tone: 'selected' | 'pressed' | 'seen' | 'faded' | ''};

const FRAME_MS = 16;
const CAP = 0.5;
const PX = 128;
/** Giây để một phím lật trọn vòng, và để sóng đi qua một đơn vị phím */
const FLIP = 0.52;
const SPREAD = 0.034;
const LIFT = 0.72;
const PITCH = 1.12;
/** Ngoài mục Đèn, ánh sáng dịu bớt để không lấn át chữ. */
const AMBIENT = 0.55;

type Cap = {
  key: VIAKey;
  group: THREE.Group;
  /** Phần lật được, gốc ở tâm keycap */
  body: THREE.Group;
  mid: number;
  material: THREE.MeshStandardMaterial;
  legend: THREE.MeshBasicMaterial;
  canvas: HTMLCanvasElement;
  glow: THREE.MeshBasicMaterial;
  look: KeyLook;
  /** Diện mạo mới, thay vào khi mặt phím đang úp */
  next?: KeyLook;
  flipAt?: number;
  swapped: boolean;
  rippleAt: number;
  drawn: string;
  y: number;
  color: THREE.Color;
};

/** Keycap: hộp bo góc, thu nhỏ dần lên trên. */
const capGeometry = (w: number, h: number) => {
  const g = new RoundedBoxGeometry(w - 0.06, CAP, h - 0.06, 4, 0.09);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + CAP / 2) / CAP;
    p.setX(i, p.getX(i) * (1 - (t * 0.2) / w));
    p.setZ(i, p.getZ(i) * (1 - (t * 0.2) / h));
  }
  return g;
};

/** Cảnh 3D của bàn phím. Chỉ vẽ lại khi có gì thay đổi để không tốn pin máy. */
export class BoardScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(15, 1, 1, 250);
  private board = new THREE.Group();
  private caps = new Map<string, Cap>();
  private targets: THREE.Object3D[] = [];
  private caseMaterial = new THREE.MeshStandardMaterial({roughness: 0.55, metalness: 0.25});
  private frame = 0;
  private last = 0;
  private yaw = 0;
  private pitch = PITCH;
  private goal = {yaw: 0, pitch: PITCH};
  private flipSign = 1;
  private flash = new THREE.Color();
  private palette!: Colors;
  private light?: Light;
  private leds: LedSimulator;
  private still = 40_000;
  private order: string[] = [];
  private showcase = false;
  private hovered?: Cap;
  private observer: ResizeObserver;
  private disposables: {dispose(): void}[] = [];
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  onPick?: (key: VIAKey) => void;
  onHover?: (key?: VIAKey) => void;

  constructor(
    private host: HTMLElement,
    keys: {id: string; key: VIAKey}[],
    private width: number,
    private height: number,
  ) {
    this.renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false; // chỉ tính lại bóng khi phím nhúc nhích
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    host.append(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.55;
    this.disposables.push(env, this.caseMaterial);

    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(-width * 0.35, 11, -height * 0.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const reach = width / 2 + 2;
    Object.assign(sun.shadow.camera, {left: -reach, right: reach, top: reach, bottom: -reach, far: 40});
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    this.scene.add(sun, this.board);

    this.buildCase();
    for (const {id, key} of keys) this.buildKey(id, key);
    this.order = keys.map((k) => k.id);
    // Vị trí LED suy từ vị trí phím, đưa về khung 224 x 64 của QMK
    this.leds = new LedSimulator(
      keys.map(({key: k}) => ({
        x: Math.round(((k.x + k.w / 2) / width) * 224),
        y: Math.round(((k.y + k.h / 2) / height) * 64),
        row: k.row,
        col: k.col,
        mod: k.color !== 'alpha',
      })),
    );

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.listen();
    this.resize();
  }

  private track<T extends {dispose(): void}>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildCase() {
    const outer = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(this.width + 0.7, 0.8, this.height + 0.7, 5, 0.22)),
      this.caseMaterial,
    );
    outer.position.y = -0.52;
    outer.receiveShadow = true;
    this.board.add(outer);
  }

  private buildKey(id: string, key: VIAKey) {
    const {x, y, w, h, r, rx, ry} = key;
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const knob = key.ei !== undefined;
    const top = knob ? 0.78 : CAP;
    const mid = top / 2;
    body.position.y = mid;
    const pivot = new THREE.Group();
    // Xoay quanh (rx, ry) như trong file định nghĩa; trục y của VIA là trục z ở đây
    pivot.position.set(rx - this.width / 2, 0, ry - this.height / 2);
    pivot.rotation.y = (-r * Math.PI) / 180;
    group.position.set(x + w / 2 - rx, 0, y + h / 2 - ry);
    pivot.add(group);
    this.board.add(pivot);

    const material = this.track(new THREE.MeshStandardMaterial({roughness: 0.62}));
    const add = (geometry: THREE.BufferGeometry, dx = 0, dz = 0) => {
      const mesh = new THREE.Mesh(this.track(geometry), material);
      mesh.position.set(dx, CAP / 2 - mid, dz);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.id = id;
      body.add(mesh);
      this.targets.push(mesh);
    };
    if (knob) {
      const ring = new THREE.CylinderGeometry(0.41, 0.45, top, 48);
      ring.translate(0, top / 2 - CAP / 2, 0);
      add(ring);
    } else {
      add(capGeometry(w, h));
      if (key.w2 !== undefined || key.h2 !== undefined) {
        const w2 = key.w2 ?? w;
        const h2 = key.h2 ?? h;
        add(capGeometry(w2, h2), (key.x2 ?? 0) + (w2 - w) / 2, (key.y2 ?? 0) + (h2 - h) / 2);
      }
    }

    const canvas = document.createElement('canvas');
    const [lw, lh] = knob ? [0.72, 0.72] : [w - 0.3, h - 0.3];
    canvas.width = Math.round(lw * PX);
    canvas.height = Math.round(lh * PX);
    const texture = this.track(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const legend = this.track(
      new THREE.MeshBasicMaterial({map: texture, transparent: true, toneMapped: false}),
    );
    const plane = new THREE.Mesh(this.track(new THREE.PlaneGeometry(lw, lh)), legend);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = top - mid + 0.004;
    body.add(plane);

    // Ánh đèn nằm trên mặt vỏ, lọt ra qua khe giữa các phím
    const glow = this.track(new THREE.MeshBasicMaterial({transparent: true, opacity: 0, toneMapped: false}));
    const pad = new THREE.Mesh(this.track(new THREE.PlaneGeometry(w, h)), glow);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(group.position.x, -0.112, group.position.z);
    pivot.add(pad);

    this.caps.set(id, {
      key, group, body, mid, material, legend, canvas, glow, drawn: '', y: 0, swapped: false, rippleAt: -10,
      look: {id, text: '', tone: ''}, color: new THREE.Color(),
    });
  }

  setPalette(p: Colors) {
    this.palette = p;
    this.caseMaterial.color.set(p.case);
    this.flash.set(p.brand);
    for (const c of this.caps.values()) {
      this.restyle(c);
      c.material.color.copy(c.color);
    }
    this.invalidate();
  }

  /** Cập nhật chữ và trạng thái phím. Có `wave` thì phím nào đổi chữ sẽ lật để đổi. */
  setKeys(looks: KeyLook[], wave?: LayerWave) {
    const from = wave && !this.calm ? this.waveDistance(wave) : undefined;
    const now = performance.now() / 1000;
    if (wave) this.flipSign = wave.up ? -1 : 1;
    for (const look of looks) {
      const cap = this.caps.get(look.id);
      if (!cap) continue;
      const goal = cap.next ?? cap.look;
      const changed = goal.text !== look.text || goal.tone !== look.tone;
      if (from) {
        const start = now + from(cap.key) * SPREAD;
        cap.rippleAt = start;
        if (changed && goal.text !== look.text) {
          cap.next = look;
          // Đang lật dở thì để lật xong rồi mới lật tiếp
          if (cap.flipAt === undefined) {
            cap.flipAt = start;
            cap.swapped = false;
          }
          this.invalidate();
          continue;
        }
        this.invalidate();
      }
      if (!changed) continue;
      if (cap.next) {
        // Đang chờ lật: chữ cũ giữ nguyên, màu chọn hoặc nhấn thì phản hồi ngay
        cap.next = look;
        const hot = look.tone === 'selected' || look.tone === 'pressed';
        cap.look = {...cap.look, tone: hot ? look.tone : cap.look.tone === 'faded' ? 'faded' : ''};
      } else cap.look = look;
      this.restyle(cap);
      this.invalidate();
    }
  }

  private waveDistance({origin, up}: LayerWave) {
    const source = origin === undefined ? undefined : this.caps.get(origin)?.key;
    const center = (k: VIAKey) => [k.x + k.w / 2, k.y + k.h / 2];
    if (!source) return (k: VIAKey) => (up ? center(k)[0] : this.width - center(k)[0]);
    const [ox, oy] = center(source);
    return (k: VIAKey) => {
      const [x, y] = center(k);
      return Math.hypot(x - ox, y - oy);
    };
  }

  /** Lật phím. Trả về độ sáng của vệt sóng tại phím này (0-1). */
  private flip(c: Cap, time: number): number {
    if (c.flipAt === undefined) return 0;
    const p = (time - c.flipAt) / FLIP;
    if (p <= 0) return 0;
    if (p >= 0.5 && !c.swapped) {
      c.swapped = true;
      if (c.next) {
        c.look = c.next;
        c.next = undefined;
        this.restyle(c);
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
    if (p >= 1) {
      c.body.rotation.x = 0;
      c.body.position.y = c.mid;
      c.flipAt = c.next ? time : undefined;
      c.swapped = false;
      if (!c.next) c.rippleAt = time; // đáp xuống thì lún nhẹ
      return 0;
    }
    const turn = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2;
    c.body.rotation.x = this.flipSign * turn * Math.PI * 2;
    c.body.position.y = c.mid + Math.sin(p * Math.PI) * LIFT;
    return Math.sin(p * Math.PI);
  }

  setLight(light: Light | undefined, showcase: boolean) {
    this.light = light;
    this.showcase = showcase;
    this.invalidate();
  }

  resetView() {
    this.goal = {yaw: 0, pitch: PITCH};
    this.invalidate();
  }

  /** Vẽ lại chữ khi font đã tải xong. */
  redraw() {
    for (const c of this.caps.values()) {
      c.drawn = '';
      this.restyle(c);
    }
    this.invalidate();
  }

  private restyle(c: Cap) {
    if (!this.palette) return;
    const p = this.palette;
    const {tone, text} = c.look;
    const hot = tone === 'selected' || tone === 'pressed';
    const accent = c.key.color === 'accent';
    const base = accent ? p.brand : p[c.key.color as 'alpha' | 'mod'];
    c.color.set(hot ? p.hot : base);
    if (tone === 'seen') c.color.lerp(new THREE.Color(p.hot), 0.4);
    const ink = hot ? p.onHot : accent ? p.onBrand : p.ink;
    const alpha = tone === 'faded' ? 0.45 : 1;
    const signature = `${text}|${ink}|${alpha}`;
    if (signature === c.drawn) return;
    c.drawn = signature;

    const {canvas} = c;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = ink;
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = text.split('\n');
    let size = lines.length > 1 ? 36 : 40;
    const font = () => (ctx.font = `700 ${size}px 'Nunito Variable', system-ui, sans-serif`);
    font();
    while (size > 13 && lines.some((l) => ctx.measureText(l).width > canvas.width - 6)) {
      size--;
      font();
    }
    lines.forEach((l, i) =>
      ctx.fillText(l, canvas.width / 2, canvas.height / 2 + (i - (lines.length - 1) / 2) * size * 1.12),
    );
    c.legend.map!.needsUpdate = true;
  }

  private listen() {
    const el = this.renderer.domElement;
    const ray = new THREE.Raycaster();
    let drag: {x: number; y: number; yaw: number; pitch: number; moved: boolean} | undefined;
    const at = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2),
        this.camera,
      );
      const id = ray.intersectObjects(this.targets, false)[0]?.object.userData.id;
      return id === undefined ? undefined : this.caps.get(id);
    };
    const hover = (c?: Cap) => {
      if (c === this.hovered) return;
      this.hovered = c;
      el.style.cursor = c && this.onPick ? 'pointer' : 'grab';
      this.onHover?.(c?.key);
      this.invalidate();
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      drag = {x: e.clientX, y: e.clientY, ...this.goal, moved: false};
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return hover(at(e));
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      this.goal.yaw = THREE.MathUtils.clamp(drag.yaw + dx * 0.004, -0.7, 0.7);
      this.goal.pitch = THREE.MathUtils.clamp(drag.pitch + dy * 0.004, 0.45, 1.5);
      this.invalidate();
    });
    el.addEventListener('pointerup', (e) => {
      const click = drag && !drag.moved;
      drag = undefined;
      const cap = click ? at(e) : undefined;
      if (cap) this.onPick?.(cap.key);
    });
    el.addEventListener('pointercancel', () => (drag = undefined));
    el.addEventListener('pointerleave', () => hover());
    el.addEventListener('dblclick', (e) => !at(e as PointerEvent) && this.resetView());
  }

  private resize() {
    const {clientWidth: w, clientHeight: h} = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  /** Lùi máy quay vừa đủ để cả bàn phím nằm trong khung. */
  private aim() {
    const {yaw, pitch, camera} = this;
    const dir = new THREE.Vector3(
      Math.sin(-yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch),
    );
    const x = this.width / 2 + 0.4; // chừa chỗ phía trên cho phím đang lật
    const z = this.height / 2 + 0.4;
    const corners = [-x, x].flatMap((a) => [-z, z].flatMap((b) => [-0.9, 0.85].map((c) => [a, c, b])));
    const v = new THREE.Vector3();
    let near = 4;
    let far = 190;
    for (let i = 0; i < 18; i++) {
      const d = (near + far) / 2;
      camera.position.copy(dir).multiplyScalar(d);
      camera.lookAt(0, -0.1, 0);
      camera.updateMatrixWorld();
      const fits = corners.every(([a, b, c]) => {
        v.set(a, b, c).project(camera);
        return Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.93;
      });
      if (fits) far = d;
      else near = d;
    }
  }

  private invalidate() {
    if (!this.frame) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  /** Phím vật lý vừa được nhấn, cho các hiệu ứng đèn phản ứng. */
  hit(id: string) {
    const i = this.order.indexOf(id);
    if (i < 0) return;
    this.leds.hit(i, performance.now());
    this.invalidate();
  }

  /** Làm nổi một phím khi người dùng đi tới nó bằng bàn phím. */
  focus(id?: string) {
    this.hovered = id === undefined ? undefined : this.caps.get(id);
    this.invalidate();
  }

  private tick = (now: number) => {
    this.frame = 0;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.step(now / 1000, this.calm ? 10 : dt)) {
      this.frame = requestAnimationFrame(this.tick);
    }
    this.draw();
  };

  /** Tiến các chuyển động một bước. Trả về true nếu còn phải chạy tiếp. */
  private step(time: number, dt: number): boolean {
    let moving = false;
    const ease = 1 - Math.exp(-dt * 16);
    for (const axis of ['yaw', 'pitch'] as const) {
      const gap = this.goal[axis] - this[axis];
      this[axis] += gap * ease;
      if (Math.abs(gap) > 0.0005) moving = true;
      else this[axis] = this.goal[axis];
    }

    const {light, leds} = this;
    // Người dùng chọn giảm chuyển động thì hiệu ứng đứng yên ở một khung hình
    if (light && leds.update(this.calm ? (this.still += FRAME_MS) : time * 1000, light) && !this.calm) moving = true;
    let led = 0;
    for (const c of this.caps.values()) {
      const down = c.look.tone === 'pressed' || c.look.tone === 'selected';
      const depth = c.look.tone === 'pressed' ? -0.2 : down ? -0.1 : c === this.hovered && this.onPick ? 0.05 : 0;
      const gap = depth - c.y;
      c.y += gap * ease;
      if (Math.abs(gap) > 0.001) moving = true;
      else c.y = depth;

      const flash = this.flip(c, time);
      if (c.flipAt !== undefined) moving = true;
      const wave = (time - c.rippleAt) / 0.26;
      if (wave < 1) moving = true;
      const before = c.group.position.y;
      c.group.position.y = c.y - (wave > 0 && wave < 1 ? Math.sin(wave * Math.PI) * 0.09 : 0);

      if (before !== c.group.position.y) this.renderer.shadowMap.needsUpdate = true;

      const m = c.material.color;
      if (Math.abs(m.r - c.color.r) + Math.abs(m.g - c.color.g) + Math.abs(m.b - c.color.b) > 0.004) {
        m.lerp(c.color, ease);
        moving = true;
      } else m.copy(c.color);

      const [r, g, b] = light ? leds.rgb.subarray(led * 3, led * 3 + 3) : [0, 0, 0];
      const power = (Math.max(r, g, b) / 255) * (this.showcase ? 1 : AMBIENT);
      c.glow.opacity = power;
      if (power > 0) {
        const peak = Math.max(r, g, b);
        c.glow.color.setRGB(r / peak, g / peak, b / peak, THREE.SRGBColorSpace);
        c.material.emissive.copy(c.glow.color);
      }
      // Ánh đèn hắt nhẹ lên thân phím
      c.material.emissiveIntensity = power * (this.showcase ? 0.14 : 0.07);
      if (flash > 0) {
        if (power <= 0) c.material.emissive.copy(this.flash);
        else c.material.emissive.lerp(this.flash, flash);
        c.material.emissiveIntensity += flash * 0.22;
      }
      led++;
    }
    return moving;
  }

  private draw() {
    this.aim();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
