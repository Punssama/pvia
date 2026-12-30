/**
 * Chữ P nhảy qua lại trên các phím. Bay theo quỹ đạo rơi tự do; thân, độ nghiêng
 * và từng phím là các lò xo tắt dần nhận xung lực khi chạm và khi bật.
 * Đơn vị: điểm ảnh của SVG và giây, y hướng lên.
 */
const GRAVITY = 1500;
const JUMP = 520;
const REST = 0.42;
const CROUCH = 0.17;
const STEP = 1 / 240;

class Spring {
  v = 0;
  constructor(
    private stiffness: number,
    private damping: number,
    public x = 0,
  ) {}
  step(dt: number, target = 0) {
    this.v += (-this.stiffness * (this.x - target) - this.damping * this.v) * dt;
    this.x += this.v * dt;
  }
}

export class Hop {
  x: number;
  y = 0;
  /** Độ lún (dương) và độ sáng còn lại của từng phím */
  keys: Spring[];
  glow: number[];
  private at = 0;
  private direction = 1;
  private airborne = false;
  private vx = 0;
  private vy = 0;
  private wait = REST;
  private body = new Spring(420, 13);
  private lean = new Spring(170, 9);
  private rest = 0;

  constructor(private spots: number[]) {
    this.x = spots[0];
    this.keys = spots.map(() => new Spring(520, 15));
    this.glow = spots.map(() => 0);
  }

  /** Co giãn giữ nguyên thể tích: cao lên thì hẹp lại. */
  get scaleY() {
    return Math.min(1.35, Math.max(0.72, 1 + this.body.x));
  }
  get scaleX() {
    return 1 / this.scaleY;
  }
  /** Độ, dương là nghiêng sang phải */
  get tilt() {
    return this.lean.x;
  }

  advance(dt: number) {
    // Tab bị ẩn lâu thì bỏ phần thời gian đã lỡ
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.step(STEP);
    }
  }

  private step(dt: number) {
    let pose = 0;
    if (this.airborne) {
      this.vy -= GRAVITY * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      pose = 0.1 * Math.min(1, Math.abs(this.vy) / JUMP);
      if (this.vy < 0 && this.y <= 0) this.land();
    } else {
      this.wait -= dt;
      if (this.wait < CROUCH) pose = -0.24;
      if (this.wait <= 0) this.leap();
    }
    this.body.step(dt, pose);
    this.lean.step(dt, this.airborne ? Math.sign(this.vx) * 9 * (this.vy / JUMP) : 0);
    this.keys.forEach((k) => k.step(dt));
    this.glow = this.glow.map((g) => g * Math.exp(-3.2 * dt));
    if (!this.airborne) this.y = -this.keys[this.at].x; // đứng trên phím nên lún theo phím
  }

  private leap() {
    if (this.spots[this.at + this.direction] === undefined) this.direction *= -1;
    const next = this.at + this.direction;
    this.vy = JUMP;
    // Chạm đúng giữa phím kế, tính cả độ lún của phím đang đứng
    const flight = (JUMP + Math.sqrt(JUMP ** 2 + 2 * GRAVITY * this.y)) / GRAVITY;
    this.vx = (this.spots[next] - this.x) / flight;
    this.keys[this.at].v += 90;
    this.body.v += 3.2;
    this.at = next;
    this.airborne = true;
  }

  private land() {
    const impact = -this.vy / JUMP;
    this.airborne = false;
    this.wait = REST;
    this.x = this.spots[this.at];
    this.keys[this.at].v += 260 * impact;
    this.glow[this.at] = 1;
    this.body.v -= 7.5 * impact;
    this.lean.v += Math.sign(this.vx) * 95 * impact;
    this.vx = this.vy = 0;
  }
}
