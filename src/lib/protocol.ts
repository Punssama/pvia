import {t} from './i18n';

/**
 * Giao thức VIA: gói 32 byte trên HID usage page 0xFF60 / usage 0x61.
 * Firmware chép lại các byte lệnh ở đầu gói trả lời, ta dựa vào đó để ghép
 * câu trả lời với đúng lệnh.
 */
export interface Transport {
  send(packet: Uint8Array): Promise<void>;
  onReport(handler: (packet: Uint8Array) => void): () => void;
}

const Cmd = {
  PROTOCOL_VERSION: 0x01,
  GET_KEYBOARD_VALUE: 0x02,
  SET_KEYBOARD_VALUE: 0x03,
  GET_KEYCODE: 0x04,
  SET_KEYCODE: 0x05,
  CUSTOM_SET: 0x07,
  CUSTOM_GET: 0x08,
  CUSTOM_SAVE: 0x09,
  MACRO_COUNT: 0x0c,
  MACRO_SIZE: 0x0d,
  MACRO_GET: 0x0e,
  MACRO_SET: 0x0f,
  MACRO_RESET: 0x10,
  LAYER_COUNT: 0x11,
  KEYMAP_GET: 0x12,
  KEYMAP_SET: 0x13,
  ENCODER_GET: 0x14,
  ENCODER_SET: 0x15,
} as const;

const Value = {LAYOUT_OPTIONS: 0x02, MATRIX_STATE: 0x03, KEYCODES_VERSION: 0x06} as const;

const PACKET = 32;
const CHUNK = 28;
const UNHANDLED = 0xff;

export type Matrix = {rows: number; cols: number};

export class UnsupportedCommandError extends Error {}

export const hi = (n: number) => (n >> 8) & 0xff;
export const lo = (n: number) => n & 0xff;

export class ViaProtocol {
  /** Lệnh chạy lần lượt: firmware chỉ xử lý được một gói mỗi lúc. */
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private transport: Transport,
    private timeoutMs = 1000,
  ) {}

  private command(...bytes: number[]): Promise<number[]> {
    const run = this.tail.then(() => this.exchange(bytes));
    this.tail = run.catch(() => {});
    return run;
  }

  private async exchange(bytes: number[]): Promise<number[]> {
    const packet = new Uint8Array(PACKET);
    packet.set(bytes);
    let off = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const reply = new Promise<number[]>((resolve, reject) => {
        off = this.transport.onReport((data) => {
          const echoed = bytes.every((b, i) => i === 0 || data[i] === b);
          if (!echoed) return;
          if (data[0] === bytes[0]) resolve([...data]);
          else if (data[0] === UNHANDLED)
            reject(
              new UnsupportedCommandError(
                t('Firmware không hỗ trợ lệnh', 'Firmware does not support command') + ` 0x${bytes[0].toString(16)}`,
              ),
            );
        });
        timer = setTimeout(
          () => reject(new Error(t('Bàn phím không trả lời. Thử rút ra cắm lại.', 'The keyboard is not answering. Try unplugging it and plugging it back in.'))),
          this.timeoutMs,
        );
      });
      reply.catch(() => {}); // send() có thể lỗi trước khi ta await reply
      await this.transport.send(packet);
      return await reply;
    } finally {
      clearTimeout(timer);
      off();
    }
  }

  async protocolVersion() {
    const r = await this.command(Cmd.PROTOCOL_VERSION);
    return (r[1] << 8) | r[2];
  }

  async keycodesVersion() {
    const r = await this.command(Cmd.GET_KEYBOARD_VALUE, Value.KEYCODES_VERSION);
    return ((r[2] << 24) | (r[3] << 16) | (r[4] << 8) | r[5]) >>> 0;
  }

  async layerCount(protocol: number) {
    if (protocol < 8) return 4;
    return (await this.command(Cmd.LAYER_COUNT))[1];
  }

  async readLayer({rows, cols}: Matrix, layer: number, protocol: number): Promise<number[]> {
    const keys = rows * cols;
    const out: number[] = [];
    if (protocol < 8) {
      for (let i = 0; i < keys; i++) {
        const r = await this.command(Cmd.GET_KEYCODE, layer, Math.floor(i / cols), i % cols);
        out.push((r[4] << 8) | r[5]);
      }
      return out;
    }
    const base = layer * keys * 2;
    for (let at = 0; at < keys * 2; at += CHUNK) {
      const size = Math.min(CHUNK, keys * 2 - at);
      const r = await this.command(Cmd.KEYMAP_GET, hi(base + at), lo(base + at), size);
      for (let i = 4; i < 4 + size; i += 2) out.push((r[i] << 8) | r[i + 1]);
    }
    return out;
  }

  async setKey(layer: number, row: number, col: number, code: number) {
    await this.command(Cmd.SET_KEYCODE, layer, row, col, hi(code), lo(code));
  }

  async writeKeymap(
    {cols}: Matrix,
    layers: number[][],
    protocol: number,
    onProgress?: (ratio: number) => void,
  ) {
    if (protocol < 8) {
      for (let l = 0; l < layers.length; l++)
        for (let i = 0; i < layers[l].length; i++) {
          await this.setKey(l, Math.floor(i / cols), i % cols, layers[l][i]);
          onProgress?.((l + i / layers[l].length) / layers.length);
        }
      return;
    }
    const bytes = layers.flat().flatMap((k) => [hi(k), lo(k)]);
    for (let at = 0; at < bytes.length; at += CHUNK) {
      const part = bytes.slice(at, at + CHUNK);
      await this.command(Cmd.KEYMAP_SET, hi(at), lo(at), part.length, ...part);
      onProgress?.(Math.min(1, (at + CHUNK) / bytes.length));
    }
  }

  async getEncoder(layer: number, id: number, clockwise: boolean) {
    const r = await this.command(Cmd.ENCODER_GET, layer, id, +clockwise);
    return (r[4] << 8) | r[5];
  }

  async setEncoder(layer: number, id: number, clockwise: boolean, code: number) {
    await this.command(Cmd.ENCODER_SET, layer, id, +clockwise, hi(code), lo(code));
  }

  async getLayoutOptions() {
    const r = await this.command(Cmd.GET_KEYBOARD_VALUE, Value.LAYOUT_OPTIONS);
    return ((r[2] << 24) | (r[3] << 16) | (r[4] << 8) | r[5]) >>> 0;
  }

  async setLayoutOptions(bits: number) {
    await this.command(
      Cmd.SET_KEYBOARD_VALUE,
      Value.LAYOUT_OPTIONS,
      (bits >>> 24) & 0xff,
      (bits >>> 16) & 0xff,
      (bits >>> 8) & 0xff,
      bits & 0xff,
    );
  }

  /** Trạng thái nhấn của từng phím, xếp theo hàng * số cột + cột. */
  async matrixState({rows, cols}: Matrix, protocol: number): Promise<boolean[]> {
    const perRow = Math.ceil(cols / 8);
    const rowsPerQuery = Math.floor(CHUNK / perRow);
    if (protocol < 12 && rows > rowsPerQuery)
      throw new UnsupportedCommandError(t('Firmware này không đọc được ma trận lớn như vậy.', 'This firmware cannot report a matrix this large.'));
    const out: boolean[] = [];
    for (let start = 0; start < rows; start += rowsPerQuery) {
      const args = protocol >= 12 ? [start] : [];
      const r = await this.command(Cmd.GET_KEYBOARD_VALUE, Value.MATRIX_STATE, ...args);
      const data = r.slice(2 + args.length);
      for (let row = 0; row < Math.min(rowsPerQuery, rows - start); row++)
        for (let col = 0; col < cols; col++) {
          // Byte cao đứng trước trong mỗi hàng
          const byte = data[row * perRow + (perRow - 1 - (col >> 3))];
          out.push(((byte >> (col & 7)) & 1) === 1);
        }
    }
    return out;
  }

  async getCustom(address: number[], length = 4) {
    const r = await this.command(Cmd.CUSTOM_GET, ...address);
    return r.slice(1 + address.length, 1 + address.length + length);
  }

  async setCustom(address: number[], value: number[]) {
    await this.command(Cmd.CUSTOM_SET, ...address, ...value);
  }

  async saveCustom(channel: number) {
    await this.command(Cmd.CUSTOM_SAVE, channel);
  }

  async macroCount() {
    return (await this.command(Cmd.MACRO_COUNT))[1];
  }

  async macroSize() {
    const r = await this.command(Cmd.MACRO_SIZE);
    return (r[1] << 8) | r[2];
  }

  async readMacroBytes(): Promise<number[]> {
    const total = await this.macroSize();
    const out: number[] = [];
    for (let at = 0; at < total; at += CHUNK) {
      const size = Math.min(CHUNK, total - at);
      const r = await this.command(Cmd.MACRO_GET, hi(at), lo(at), size);
      out.push(...r.slice(4, 4 + size));
    }
    return out;
  }

  async writeMacroBytes(bytes: number[]) {
    const total = await this.macroSize();
    // Byte cuối của bộ nhớ là cờ "đang ghi", không dùng cho dữ liệu
    if (bytes.length > total - 1)
      throw new Error(t(
        `Macro dài ${bytes.length} byte, bàn phím chỉ chứa được ${total - 1}.`,
        `The macros need ${bytes.length} bytes, the keyboard only holds ${total - 1}.`,
      ));
    const flag = (v: number) => this.command(Cmd.MACRO_SET, hi(total - 1), lo(total - 1), 1, v);
    await this.command(Cmd.MACRO_RESET);
    await flag(0xff);
    try {
      for (let at = 0; at < bytes.length; at += CHUNK) {
        const part = bytes.slice(at, at + CHUNK);
        await this.command(Cmd.MACRO_SET, hi(at), lo(at), part.length, ...part);
      }
    } finally {
      await flag(0x00);
    }
  }
}
