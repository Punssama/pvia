import {useCallback, useEffect, useRef, useState} from 'react';
import {BackupPane} from './components/BackupPane';
import {DefinitionsPane, type UploadResult} from './components/DefinitionsPane';
import {KeyboardView} from './components/KeyboardView';
import {KeymapPane} from './components/KeymapPane';
import {LayoutOptions} from './components/LayoutPane';
import {MacroPane} from './components/MacroPane';
import {MenuPane} from './components/MenuPane';
import {TestPane} from './components/TestPane';
import {downloadJson, makeBackup, readBackup} from './lib/backup';
import {
  DefinitionError,
  definitionName,
  deleteDefinition,
  fetchOfficial,
  layoutOptions,
  loadDefinitions,
  parseDefinition,
  saveDefinition,
  type StoredDefinition,
} from './lib/definitions';
import {Keyboard, type KeyboardState} from './lib/keyboard';
import {ViaProtocol} from './lib/protocol';
import {
  authorizedDevices,
  formatId,
  isSupported,
  openDevice,
  requestDevice,
  vendorProductId,
} from './lib/webhid';

const protocols = new WeakMap<HIDDevice, ViaProtocol>();
const connect = async (device: HIDDevice) => {
  const transport = await openDevice(device);
  let proto = protocols.get(device);
  if (!proto) protocols.set(device, (proto = new ViaProtocol(transport)));
  return proto;
};

type Session = {kb: Keyboard; state: KeyboardState};

export function App() {
  const [definitions, setDefinitions] = useState<StoredDefinition[]>();
  const [devices, setDevices] = useState<HIDDevice[]>([]);
  const [device, setDevice] = useState<HIDDevice>();
  const [session, setSession] = useState<Session>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState('definitions');
  const [results, setResults] = useState<UploadResult[]>([]);
  const [dragging, setDragging] = useState(false);
  const loadId = useRef(0);

  const deviceId = device && vendorProductId(device);
  const stored = definitions?.find((d) => d.id === deviceId);

  const fail = useCallback((e: unknown) => setError((e as Error).message ?? String(e)), []);

  /** Giữ nguyên object của file không đổi, để bàn phím đang mở không bị nạp lại. */
  const refreshDefinitions = useCallback(async () => {
    const list = await loadDefinitions();
    setDefinitions((old) =>
      list.map((d) => old?.find((o) => o.id === d.id && o.addedAt === d.addedAt) ?? d),
    );
  }, []);

  useEffect(() => {
    refreshDefinitions().catch((e) => {
      setDefinitions([]);
      fail(e);
    });
  }, [fail, refreshDefinitions]);

  // Theo dõi cắm/rút. Bàn phím đã cấp quyền được chọn lại tự động.
  useEffect(() => {
    if (!isSupported()) return;
    const refresh = async () => {
      const list = await authorizedDevices();
      setDevices(list);
      setDevice((d) => (d && list.includes(d) ? d : list[0]));
    };
    const onDisconnect = (e: HIDConnectionEvent) => {
      setDevices((list) => list.filter((d) => d !== e.device));
      setDevice((d) => (d === e.device ? undefined : d));
    };
    const onConnect = () => void refresh();
    void refresh();
    navigator.hid.addEventListener('connect', onConnect);
    navigator.hid.addEventListener('disconnect', onDisconnect);
    return () => {
      navigator.hid.removeEventListener('connect', onConnect);
      navigator.hid.removeEventListener('disconnect', onDisconnect);
    };
  }, []);

  const load = useCallback(async () => {
    const id = ++loadId.current;
    const current = () => id === loadId.current;
    setSession(undefined);
    setError('');
    setBusy('');
    if (!device || !stored) return;
    try {
      setBusy('Đang kết nối');
      const kb = await Keyboard.load(await connect(device), stored.definition, (t) => {
        if (current()) setBusy(t);
      });
      if (!current()) return;
      setSession({kb, state: kb.initial});
      setTab((t) => (t === 'definitions' ? 'keymap' : t));
    } catch (e) {
      if (current()) fail(e);
    } finally {
      if (current()) setBusy('');
    }
  }, [device, stored, fail]);

  useEffect(() => void load(), [load]);

  const onFiles = useCallback(
    async (files: File[]) => {
      const out: UploadResult[] = [];
      for (const file of files) {
        try {
          const parsed = parseDefinition(await file.text());
          await saveDefinition({...parsed, source: 'file', fileName: file.name, addedAt: Date.now()});
          const lines = [`Đã nhận ${definitionName(parsed.definition)} (${formatId(parsed.id)}).`];
          if (deviceId !== undefined && parsed.id !== deviceId)
            lines.push(`Bàn phím đang cắm có mã ${formatId(deviceId)}, nên file này không áp dụng cho nó.`);
          out.push({file: file.name, ok: true, lines});
        } catch (e) {
          out.push({
            file: file.name,
            ok: false,
            lines: e instanceof DefinitionError ? e.problems : [(e as Error).message],
          });
        }
      }
      setResults(out);
      setTab('definitions');
      await refreshDefinitions();
    },
    [deviceId, refreshDefinitions],
  );

  // Kéo thả file vào bất cứ đâu trên trang
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (hasFiles(e) && ++depth === 1) setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (hasFiles(e) && --depth <= 0) {
        depth = 0;
        setDragging(false);
      }
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      void onFiles([...e.dataTransfer!.files]);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [onFiles]);

  const authorize = async () => {
    try {
      const picked = await requestDevice();
      if (!picked) return;
      setDevices(await authorizedDevices());
      setDevice(picked);
    } catch (e) {
      fail(e);
    }
  };

  const searchOfficial = async () => {
    setError('');
    setBusy('Đang tra kho VIA');
    try {
      const found = await fetchOfficial(deviceId!);
      if (!found) throw new Error('Kho VIA không có bàn phím này. Hãy tải file JSON của hãng lên.');
      await saveDefinition(found);
      await refreshDefinitions();
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  };

  /** Hiện thay đổi ngay; nếu bàn phím báo lỗi thì đọc lại trạng thái thật. */
  const change = (edit: (s: KeyboardState) => KeyboardState, write: () => Promise<unknown>) => {
    setSession((s) => s && {...s, state: edit(s.state)});
    write().catch(async (e) => {
      await load();
      fail(e);
    });
  };

  const kb = session?.kb;
  const state = session?.state;
  const replace = <T,>(list: T[], i: number, v: T) => list.map((x, j) => (j === i ? v : x));

  const restore = async (file: File) => {
    try {
      const snapshot = readBackup(await file.text(), kb!.definition, state!, kb!.keycodes);
      if (!confirm(`Ghi đè keymap trên bàn phím bằng nội dung của ${file.name}?`)) return;
      setError('');
      await kb!.restore(snapshot, setBusy);
      await load();
      setTab('keymap');
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  };

  const tabs: [string, string][] = [
    ...(kb && state
      ? ([
          ['keymap', 'Keymap'],
          ...kb.menus.map((m, i) => [`menu${i}`, m.label === 'Lighting' ? 'Đèn' : (m.label ?? 'Cài đặt')]),
          ...(state.macros.length ? [['macro', 'Macro']] : []),
          ...(layoutOptions(kb.definition).length ? [['layout', 'Layout']] : []),
          ['test', 'Thử phím'],
          ['backup', 'Sao lưu'],
        ] as [string, string][])
      : []),
    ['definitions', 'File định nghĩa'],
  ];
  const active = tabs.some(([id]) => id === tab) ? tab : 'definitions';

  return (
    <>
      <header>
        <h1>My VIA</h1>
        <nav aria-label="Mục">
          {tabs.map(([id, name]) => (
            <button key={id} type="button" aria-current={id === active ? 'page' : undefined} onClick={() => setTab(id)}>
              {name}
            </button>
          ))}
        </nav>
        <div className="device">
          {devices.length > 1 ? (
            <select
              aria-label="Bàn phím"
              value={device ? devices.indexOf(device) : ''}
              onChange={(e) => setDevice(devices[+e.target.value])}
            >
              {devices.map((d, i) => <option key={i} value={i}>{d.productName}</option>)}
            </select>
          ) : (
            device && <span className="online">{device.productName}</span>
          )}
          {isSupported() && (
            <button type="button" className={device ? '' : 'primary'} onClick={authorize}>
              {device ? 'Thêm bàn phím' : 'Kết nối bàn phím'}
            </button>
          )}
        </div>
      </header>

      <main>
        {!isSupported() && (
          <p className="notice warn">
            Trình duyệt này không có WebHID nên không nói chuyện được với bàn phím. Dùng Chrome, Edge,
            Opera hoặc Brave trên máy tính, và mở trang qua https hoặc localhost. Bạn vẫn xem được file
            định nghĩa ở đây.
          </p>
        )}
        {error && (
          <div className="notice error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>Đóng</button>
          </div>
        )}
        {busy && <p className="notice" role="status">{busy}…</p>}
        {device && definitions && !stored && (
          <div className="notice warn">
            <span>
              <strong>{device.productName}</strong> (<code>{formatId(deviceId!)}</code>) chưa có file
              định nghĩa. Tải file JSON của hãng lên, hoặc tra thử trong kho VIA.
            </span>
            <button type="button" disabled={!!busy} onClick={searchOfficial}>Tra kho VIA</button>
          </div>
        )}

        {active === 'definitions' && definitions && (
          <DefinitionsPane
            definitions={definitions}
            results={results}
            activeId={kb && deviceId}
            onFiles={onFiles}
            onDelete={async (id) => {
              await deleteDefinition(id);
              setResults([]);
              await refreshDefinitions();
            }}
          />
        )}
        {kb && state && active === 'keymap' && (
          <KeymapPane
            kb={kb}
            state={state}
            setKey={(layer, k, byte) => {
              const i = k.row * kb.definition.matrix.cols + k.col;
              change(
                (s) => ({...s, layers: replace(s.layers, layer, replace(s.layers[layer], i, byte))}),
                () => kb.proto.setKey(layer, k.row, k.col, byte),
              );
            }}
            setEncoder={(layer, id, cw, byte) =>
              change(
                (s) => {
                  const pair = replace(s.encoders[layer][id], +cw, byte) as [number, number];
                  return {...s, encoders: replace(s.encoders, layer, replace(s.encoders[layer], id, pair))};
                },
                () => kb.proto.setEncoder(layer, id, cw, byte),
              )
            }
          />
        )}
        {kb && state && active.startsWith('menu') && (
          <MenuPane
            key={active}
            kb={kb}
            menu={kb.menus[+active.slice(4)]}
            values={state.values}
            setValue={(id, address, value) =>
              change(
                (s) => ({...s, values: {...s.values, [id]: value}}),
                () => kb.setCustom(address, value),
              )
            }
          />
        )}
        {kb && state && active === 'macro' && (
          <MacroPane
            kb={kb}
            macros={state.macros}
            save={async (macros) => {
              try {
                await kb.proto.writeMacroBytes(kb.encodeMacros(macros));
                setSession((s) => s && {...s, state: {...s.state, macros}});
              } catch (e) {
                fail(e);
              }
            }}
          />
        )}
        {kb && state && active === 'layout' && (
          <>
            <KeyboardView definition={kb.definition} choices={state.choices} label={() => ''} />
            <div className="pane narrow">
              <LayoutOptions
                definition={kb.definition}
                choices={state.choices}
                onChange={(choices) => change((s) => ({...s, choices}), () => kb.setChoices(choices))}
              />
            </div>
          </>
        )}
        {kb && state && active === 'test' && <TestPane kb={kb} state={state} />}
        {kb && state && active === 'backup' && (
          <BackupPane
            onSave={() => {
              const name = definitionName(kb.definition).replace(/[^a-z0-9]+/gi, '_').toLowerCase();
              downloadJson(`${name}.layout.json`, makeBackup(kb.definition, state, kb.keycodes));
            }}
            onLoad={restore}
          />
        )}
      </main>

      {dragging && <div className="drag-over">Thả file JSON để tải lên</div>}
    </>
  );
}
