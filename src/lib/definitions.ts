import {
  isKeyboardDefinitionV2,
  isKeyboardDefinitionV3,
  isVIADefinitionV2,
  isVIADefinitionV3,
  keyboardDefinitionV2ToVIADefinitionV2,
  keyboardDefinitionV3ToVIADefinitionV3,
  type VIADefinitionV2,
  type VIADefinitionV3,
  type VIAKey,
} from '@the-via/reader';

import {t} from './i18n';

export type Definition = VIADefinitionV2 | VIADefinitionV3;

export type StoredDefinition = {
  id: number;
  version: 'v2' | 'v3';
  definition: Definition;
  source: 'file' | 'via';
  fileName: string;
  addedAt: number;
};

export class DefinitionError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
  }
}

type SchemaError = {instancePath?: string; dataPath?: string; message?: string; keyword?: string; params?: any};

const explain = (errors: SchemaError[] | null | undefined): string[] => {
  const lines = (errors ?? []).map((e) => {
    const where = e.instancePath || e.dataPath || t('gốc', 'the top level');
    if (e.keyword === 'required') return t(`Thiếu trường "${e.params?.missingProperty}" tại ${where}`, `Missing "${e.params?.missingProperty}" at ${where}`);
    if (e.keyword === 'additionalProperties')
      return t(`Trường lạ "${e.params?.additionalProperty}" tại ${where}`, `Unknown field "${e.params?.additionalProperty}" at ${where}`);
    return `${where}: ${e.message}`;
  });
  return [...new Set(lines)].slice(0, 8);
};

export const definitionName = (d: Definition): string => {
  const name = d.name as string | {options: string[]};
  return typeof name === 'string' ? name : name.options[0];
};

/**
 * Nhận cả JSON gốc của hãng (v2, v3) lẫn bản đã biên dịch của usevia.app.
 * v2 nhận ra nhờ trường `lighting`, trường này bắt buộc ở v2 và không có ở v3.
 */
export const parseDefinition = (text: string): Pick<StoredDefinition, 'id' | 'version' | 'definition'> => {
  let json: any;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new DefinitionError([t('File không phải JSON hợp lệ: ', 'Not valid JSON: ') + (e as Error).message]);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json))
    throw new DefinitionError([t('File không chứa một định nghĩa bàn phím.', 'This file does not contain a keyboard definition.')]);
  if (Array.isArray(json.layers) && 'vendorProductId' in json)
    throw new DefinitionError([
      t(
        'Đây là file sao lưu keymap, không phải file định nghĩa. Dùng nó ở mục "Sao lưu".',
        'This is a keymap backup, not a definition. Use it under "Backup".',
      ),
    ]);

  const v2 = 'lighting' in json;
  try {
    let definition: Definition;
    if (v2 ? isVIADefinitionV2(json) : isVIADefinitionV3(json)) {
      definition = json;
    } else if (v2) {
      if (!isKeyboardDefinitionV2(json))
        throw new DefinitionError(explain(isKeyboardDefinitionV2.errors as SchemaError[]));
      definition = keyboardDefinitionV2ToVIADefinitionV2(json);
    } else {
      if (!isKeyboardDefinitionV3(json))
        throw new DefinitionError(explain(isKeyboardDefinitionV3.errors as SchemaError[]));
      definition = keyboardDefinitionV3ToVIADefinitionV3(json);
    }
    return {id: definition.vendorProductId, version: v2 ? 'v2' : 'v3', definition};
  } catch (e) {
    if (e instanceof DefinitionError) throw e;
    throw new DefinitionError([(e as Error).message]);
  }
};

/** Phím hiển thị ứng với các lựa chọn layout đang bật. */
export const visibleKeys = (d: Definition, choices: number[]): VIAKey[] => [
  ...d.layouts.keys,
  ...Object.entries(d.layouts.optionKeys).flatMap(
    ([group, options]) => options[choices[+group] ?? 0] ?? options[0] ?? [],
  ),
];

export const allKeys = (d: Definition): VIAKey[] => [
  ...d.layouts.keys,
  ...Object.values(d.layouts.optionKeys).flatMap((o) => Object.values(o).flat()),
];

export const encoderIds = (d: Definition) =>
  [...new Set(allKeys(d).flatMap((k) => (k.ei === undefined ? [] : [k.ei])))].sort((a, b) => a - b);

/** Mỗi layout option: tên và các lựa chọn. Nhãn dạng chuỗi là công tắc bật/tắt. */
export const layoutOptions = (d: Definition) =>
  (d.layouts.labels ?? []).map((label) =>
    typeof label === 'string'
      ? {name: label, choices: [t('Tắt', 'Off'), t('Bật', 'On')], toggle: true}
      : {name: label[0], choices: label.slice(1), toggle: false},
  );

// Giữ tên cũ của trang để không mất file người dùng đã lưu
const DB = 'my-via';
const STORE = 'definitions';

const withStore = <T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, {keyPath: 'id'});
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => {
        open.result.close();
        resolve(req.result);
      };
      tx.onerror = tx.onabort = () => {
        open.result.close();
        reject(tx.error);
      };
    };
  });

export const loadDefinitions = () =>
  withStore<StoredDefinition[]>('readonly', (s) => s.getAll());
export const saveDefinition = (d: StoredDefinition) => withStore('readwrite', (s) => s.put(d));
export const deleteDefinition = (id: number) => withStore('readwrite', (s) => s.delete(id));

/** Tra kho chính thức của VIA. Trả về undefined nếu kho không có bàn phím này. */
export const fetchOfficial = async (id: number): Promise<StoredDefinition | undefined> => {
  for (const version of ['v3', 'v2'] as const) {
    const res = await fetch(`https://www.usevia.app/definitions/${version}/${id}.json`);
    // Trang gốc trả về index.html kèm mã 200 khi không có file
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) continue;
    return {
      ...parseDefinition(await res.text()),
      source: 'via',
      fileName: 'usevia.app',
      addedAt: Date.now(),
    };
  }
  return undefined;
};
