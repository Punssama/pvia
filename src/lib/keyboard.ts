import {
  encoderIds,
  layoutOptions,
  type Definition,
} from './definitions';
import type {Snapshot} from './backup';
import {t} from './i18n';
import {Keycodes} from './keycodes';
import {decodeMacros, encodeMacros} from './macros';
import {lightControls} from './light';
import {addressOf, collectControls, resolveMenus, type MenuNode} from './menus';
import {ViaProtocol} from './protocol';
import {packBits, unpackBits} from '../vendor/via/bit-pack';

export type KeyboardState = Snapshot & {
  choices: number[];
  values: Record<string, number[]>;
};

/** Một bàn phím đang kết nối, kèm định nghĩa của nó và mọi giá trị đã đọc. */
export class Keyboard {
  private saveTimers = new Map<number, ReturnType<typeof setTimeout>>();

  private touched = -Infinity;
  private pending = new Map<string, number[]>();

  private constructor(
    readonly proto: ViaProtocol,
    readonly definition: Definition,
    readonly protocol: number,
    readonly keycodes: Keycodes,
    readonly menus: MenuNode[],
    readonly macroSize: number,
    readonly initial: KeyboardState,
  ) {}

  static async load(
    proto: ViaProtocol,
    definition: Definition,
    onProgress: (text: string) => void,
  ): Promise<Keyboard> {
    const protocol = await proto.protocolVersion();
    if (protocol < 7) throw new Error(t(`Firmware dùng giao thức VIA ${protocol}, quá cũ.`, `This firmware uses VIA protocol ${protocol}, which is too old.`));
    const layerCount = await proto.layerCount(protocol);

    const layers: number[][] = [];
    for (let l = 0; l < layerCount; l++) {
      onProgress(t(`Đang đọc layer ${l + 1}/${layerCount}`, `Reading layer ${l + 1}/${layerCount}`));
      layers.push(await proto.readLayer(definition.matrix, l, protocol));
    }

    const ids = protocol >= 10 ? encoderIds(definition) : [];
    const encoders: [number, number][][] = [];
    for (let l = 0; l < layerCount; l++) {
      const row: [number, number][] = [];
      for (const id of ids)
        row[id] = [await proto.getEncoder(l, id, false), await proto.getEncoder(l, id, true)];
      encoders.push(row);
    }

    onProgress(t('Đang đọc macro', 'Reading macros'));
    let macroCount = 0;
    let macroSize = 0;
    let macroBytes: number[] = [];
    try {
      macroCount = await proto.macroCount();
      macroSize = macroCount ? await proto.macroSize() : 0;
      macroBytes = macroCount ? await proto.readMacroBytes() : [];
    } catch {
      macroCount = 0; // firmware tắt macro
    }

    const keycodesVersion = protocol >= 13 ? await proto.keycodesVersion() : undefined;
    const keycodes = new Keycodes(definition, protocol, keycodesVersion, {
      layers: layerCount,
      macros: macroCount,
    });

    onProgress(t('Đang đọc cài đặt đèn', 'Reading lighting'));
    const options = layoutOptions(definition);
    const choices = options.length
      ? unpackBits(await proto.getLayoutOptions(), options.map((o) => o.choices.length))
      : [];

    const menus = resolveMenus(definition, protocol);
    const values: Record<string, number[]> = {};
    for (const c of collectControls(menus)) {
      const address = addressOf(c);
      if (!address || c.type === 'button' || c.type === 'color-palette') continue;
      try {
        values[c.content[0] as string] = await proto.getCustom(address, 32);
      } catch {
        // Hãng khai báo thừa trong file: bỏ qua mục đó, không chặn cả bàn phím
      }
    }

    return new Keyboard(proto, definition, protocol, keycodes, menus, macroSize, {
      layers,
      encoders,
      macros: decodeMacros(macroBytes, macroCount, keycodes, protocol),
      choices,
      values,
    });
  }

  setChoices(choices: number[]) {
    const options = layoutOptions(this.definition);
    return this.proto.setLayoutOptions(
      packBits(options.map((o, i) => [choices[i] ?? 0, o.choices.length])),
    );
  }

  /**
   * Áp dụng ngay, và ghi vào bộ nhớ sau khi người dùng ngừng kéo để đỡ mòn EEPROM.
   * Khi kéo nhanh hơn tốc độ USB, các giá trị trung gian bị bỏ, chỉ gửi giá trị mới nhất.
   */
  async setCustom(address: number[], value: number[]) {
    this.touched = performance.now();
    const id = address.join();
    const busy = this.pending.has(id);
    this.pending.set(id, value);
    if (busy) return;
    try {
      let sent: number[] | undefined;
      while (sent !== this.pending.get(id)) {
        sent = this.pending.get(id)!;
        await this.proto.setCustom(address, sent);
      }
    } finally {
      this.pending.delete(id);
    }
    const channel = address[0];
    clearTimeout(this.saveTimers.get(channel));
    this.saveTimers.set(
      channel,
      setTimeout(() => void this.proto.saveCustom(channel).catch(() => {}), 400),
    );
  }

  /**
   * Đọc lại cài đặt đèn, để bắt kịp khi người dùng đổi đèn bằng phím Fn.
   * Bỏ qua nếu vừa chỉnh trên trang, tránh ghi đè giá trị đang kéo.
   */
  async readLights(): Promise<Record<string, number[]> | undefined> {
    const recent = () => this.pending.size > 0 || performance.now() - this.touched < 1000;
    if (recent()) return undefined;
    const out: Record<string, number[]> = {};
    for (const c of lightControls(this.menus))
      out[c.content[0] as string] = await this.proto.getCustom(addressOf(c)!, 32);
    return recent() ? undefined : out;
  }

  encodeMacros(macros: string[]) {
    return encodeMacros(macros, this.keycodes, this.protocol);
  }

  async restore(s: Snapshot, onProgress: (text: string) => void) {
    // Kiểm tra macro trước khi ghi bất cứ thứ gì
    const macroBytes = s.macros.length ? this.encodeMacros(s.macros) : [];
    if (macroBytes.length > Math.max(0, this.macroSize - 1))
      throw new Error(t('Macro trong file dài hơn bộ nhớ của bàn phím.', 'The macros in this file do not fit in the keyboard.'));
    await this.proto.writeKeymap(this.definition.matrix, s.layers, this.protocol, (r) =>
      onProgress(t('Đang ghi keymap', 'Writing keymap') + ` ${Math.round(r * 100)}%`),
    );
    for (const [layer, row] of s.encoders.entries())
      for (const id of Object.keys(row).map(Number)) {
        await this.proto.setEncoder(layer, id, false, row[id][0]);
        await this.proto.setEncoder(layer, id, true, row[id][1]);
      }
    if (s.macros.length) {
      onProgress(t('Đang ghi macro', 'Writing macros'));
      await this.proto.writeMacroBytes(macroBytes);
    }
  }
}
