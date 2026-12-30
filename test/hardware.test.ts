import fs from 'node:fs';
import {describe, expect, it} from 'vitest';
import {parseDefinition} from '../src/lib/definitions';
import {findBatteryKey} from '../src/lib/battery';
import {Keyboard} from '../src/lib/keyboard';
import {ViaProtocol, type Transport} from '../src/lib/protocol';

/**
 * Chạy với bàn phím thật, chỉ đọc:
 *   VIA_HIDRAW=/dev/hidraw3 VIA_JSON=test/fixtures/cidoo-qk75.json npm test
 */
const path = process.env.VIA_HIDRAW;
const READ_ONLY = new Set([0x01, 0x02, 0x04, 0x08, 0x0c, 0x0d, 0x0e, 0x11, 0x12, 0x14]);

const hidraw = (file: string): Transport => {
  const fd = fs.openSync(file, fs.constants.O_RDWR | fs.constants.O_NONBLOCK);
  const handlers = new Set<(p: Uint8Array) => void>();
  const buf = Buffer.alloc(32);
  setInterval(() => {
    try {
      while (fs.readSync(fd, buf, 0, 32, null) > 0) handlers.forEach((h) => h(Uint8Array.from(buf)));
    } catch (e: any) {
      if (e.code !== 'EAGAIN') throw e;
    }
  }, 1).unref();
  return {
    async send(p) {
      if (!READ_ONLY.has(p[0])) throw new Error('test chỉ được đọc');
      fs.writeSync(fd, Buffer.concat([Buffer.from([0]), p]));
    },
    onReport(h) {
      handlers.add(h);
      return () => void handlers.delete(h);
    },
  };
};

describe.skipIf(!path)('phần cứng thật', () => {
  it('đọc trọn cấu hình', async () => {
    const {definition} = parseDefinition(fs.readFileSync(process.env.VIA_JSON!, 'utf8'));
    const kb = await Keyboard.load(new ViaProtocol(hidraw(path!)), definition, () => {});
    const show = (l: number) => kb.initial.layers[l].map((b) => kb.keycodes.toCode(b)).join(' ');
    console.log('giao thức', kb.protocol, '| layer 0:', show(0), '\n| layer 1:', show(1));
    console.log('núm', kb.initial.encoders.map((r) => r[0]?.map((b) => kb.keycodes.toCode(b))));
    console.log('đèn', Object.entries(kb.initial.values).map(([k, v]) => [k, v.slice(0, 2)]));
    console.log('macro', kb.initial.macros.filter(Boolean).length, '/', kb.initial.macros.length);
    console.log('phím xem pin', findBatteryKey(kb, kb.initial.layers));
    expect(kb.initial.layers[0].some((b) => b > 0)).toBe(true);
  });
});
