import type {Transport} from '../src/lib/protocol';

/** Firmware VIA giao thức 12 giả lập, chạy trong bộ nhớ. */
export class FakeKeyboard implements Transport {
  layers = 4;
  rows = 6;
  cols = 16;
  keymap = new Uint8Array(4 * 6 * 16 * 2);
  encoders = new Uint8Array(4 * 4);
  macros = new Uint8Array(322);
  layout = [0, 0, 0, 0];
  custom: Record<string, number[]> = {'3,1': [200], '3,2': [45], '3,3': [127], '3,4': [10, 255]};
  pressed = new Set<number>();
  saves: number[] = [];
  private handlers = new Set<(p: Uint8Array) => void>();

  onReport(h: (p: Uint8Array) => void) {
    this.handlers.add(h);
    return () => void this.handlers.delete(h);
  }

  async send(p: Uint8Array) {
    const r = p.slice();
    const at = (p[1] << 8) | p[2];
    switch (p[0]) {
      case 0x01: r.set([0, 12], 1); break;
      case 0x02:
        if (p[1] === 2) r.set(this.layout, 2);
        else if (p[1] === 3)
          for (let row = p[2], i = 3; row < this.rows && i < 31; row++, i += 2) {
            let bits = 0;
            for (let c = 0; c < this.cols; c++) if (this.pressed.has(row * this.cols + c)) bits |= 1 << c;
            r.set([bits >> 8, bits & 255], i);
          }
        break;
      case 0x03: if (p[1] === 2) this.layout = [...p.slice(2, 6)]; break;
      case 0x05: this.keymap.set(p.slice(4, 6), ((p[1] * this.rows + p[2]) * this.cols + p[3]) * 2); break;
      case 0x07: this.custom[`${p[1]},${p[2]}`] = [...p.slice(3, 5)]; break;
      case 0x08: {
        const v = this.custom[`${p[1]},${p[2]}`];
        if (v) r.set(v, 3);
        else r[0] = 0xff;
        break;
      }
      case 0x09: this.saves.push(p[1]); break;
      case 0x0c: r[1] = 16; break;
      case 0x0d: r.set([this.macros.length >> 8, this.macros.length & 255], 1); break;
      case 0x0e: r.set(this.macros.slice(at, at + p[3]), 4); break;
      case 0x0f: this.macros.set(p.slice(4, 4 + p[3]), at); break;
      case 0x10: this.macros.fill(0); break;
      case 0x11: r[1] = this.layers; break;
      case 0x12: r.set(this.keymap.slice(at, at + p[3]), 4); break;
      case 0x13: this.keymap.set(p.slice(4, 4 + p[3]), at); break;
      case 0x14: r.set(this.encoders.slice(p[1] * 4 + p[3] * 2, p[1] * 4 + p[3] * 2 + 2), 4); break;
      case 0x15: this.encoders.set(p.slice(4, 6), p[1] * 4 + p[3] * 2); break;
      default: r[0] = 0xff;
    }
    setTimeout(() => this.handlers.forEach((h) => h(r)), 0);
  }
}
