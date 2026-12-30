import {definitionName, encoderIds, type Definition} from './definitions';
import {t} from './i18n';
import type {Keycodes} from './keycodes';

/** Cùng định dạng với nút Save của usevia.app, dùng qua lại được. */
export type Backup = {
  name: string;
  vendorProductId: number;
  macros?: string[];
  layers: string[][];
  encoders?: [string, string][][];
};

export type Snapshot = {
  layers: number[][];
  /** [layer][encoder] = [ngược chiều, cùng chiều kim đồng hồ] */
  encoders: [number, number][][];
  macros: string[];
};

export const makeBackup = (d: Definition, s: Snapshot, k: Keycodes): Backup => {
  const ids = encoderIds(d);
  const count = ids.length ? Math.max(...ids) + 1 : 0;
  return {
    name: definitionName(d),
    vendorProductId: d.vendorProductId,
    macros: s.macros,
    layers: s.layers.map((l) => l.map((b) => k.toCode(b))),
    encoders: Array.from({length: count}, (_, id) =>
      s.layers.map((_, layer) => {
        const [ccw, cw] = s.encoders[layer]?.[id] ?? [0, 0];
        return [k.toCode(ccw), k.toCode(cw)] as [string, string];
      }),
    ),
  };
};

export const readBackup = (
  text: string,
  d: Definition,
  current: Snapshot,
  k: Keycodes,
): Snapshot => {
  let file: Backup;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error(t('File sao lưu không phải JSON hợp lệ.', 'The backup is not valid JSON.'));
  }
  if (!file?.vendorProductId || !Array.isArray(file.layers))
    throw new Error(t('Đây không phải file sao lưu keymap của VIA.', 'This is not a VIA keymap backup.'));
  if (file.vendorProductId !== d.vendorProductId)
    throw new Error(t(`File này dành cho bàn phím khác: ${file.name}.`, `This backup is for another keyboard: ${file.name}.`));

  const unknown = new Set<string>();
  const parse = (code: string) => {
    if (code === '') return 0;
    const byte = k.toByte(code);
    if (byte === undefined) unknown.add(code);
    return byte ?? 0;
  };

  const size = d.matrix.rows * d.matrix.cols;
  if (file.layers.length > current.layers.length)
    throw new Error(
      t(
        `File có ${file.layers.length} layer, bàn phím chỉ có ${current.layers.length}.`,
        `The file has ${file.layers.length} layers, the keyboard only has ${current.layers.length}.`,
      ),
    );
  if (file.layers.some((l) => l.length !== size))
    throw new Error(t('Số phím trong file không khớp với bàn phím.', 'The number of keys does not match this keyboard.'));

  const layers = current.layers.map((old, i) => file.layers[i]?.map(parse) ?? old);
  const encoders = current.encoders.map((row, layer) =>
    row.map((old, id): [number, number] => {
      const pair = file.encoders?.[id]?.[layer];
      return pair ? [parse(pair[0]), parse(pair[1])] : old;
    }),
  );
  if (unknown.size)
    throw new Error(t('Có mã phím bàn phím này không hiểu: ', 'This keyboard does not know these keycodes: ') + [...unknown].slice(0, 6).join(', '));

  const macros = current.macros.map((old, i) => file.macros?.[i] ?? old);
  return {layers, encoders, macros};
};

export const downloadJson = (name: string, data: unknown) => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
