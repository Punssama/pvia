import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BackupPane} from './components/BackupPane';
import {DefinitionsPane, type UploadResult} from './components/DefinitionsPane';
import {
  FileJson, HardDriveDownload, Keyboard as KeyboardIcon, LayoutTemplate, Lightbulb, Plug, SlidersHorizontal,
  SquareMousePointer, Workflow,
} from 'lucide-react';
import {Board} from './components/Board';
import {DevicePane} from './components/DevicePane';
import {Waiting} from './components/Waiting';
import {Sidebar, type Connection, type NavItem} from './components/Sidebar';
import {connectBattery, type Battery} from './lib/battery';
import {readLight} from './lib/light';
import {getLang, saveLang, setLang, t, vendor, type Lang} from './lib/i18n';
import {isReactive} from './lib/leds';
import {watchMatrix} from './lib/matrix';
import {ColorsContext, useTheme} from './lib/theme';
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
  const [tab, setTab] = useState('home');
  const [results, setResults] = useState<UploadResult[]>([]);
  const [dragging, setDragging] = useState(false);
  const [latency, setLatency] = useState<number | 'lost'>();
  const [battery, setBattery] = useState<Battery>({status: 'idle'});
  const stopBattery = useRef<() => void>(undefined);
  const {theme, tone, colors, setTheme, setTone} = useTheme();
  const [lang, chooseLang] = useState<Lang>(getLang);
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
      setBusy(t('Đang kết nối', 'Connecting'));
      const kb = await Keyboard.load(await connect(device), stored.definition, (t) => {
        if (current()) setBusy(t);
      });
      if (!current()) return;
      setSession({kb, state: kb.initial});
      setTab((t) => (t === 'definitions' || t === 'home' ? 'keymap' : t));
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
          const lines = [`${t('Đã nhận', 'Added')} ${definitionName(parsed.definition)} (${formatId(parsed.id)}).`];
          if (deviceId !== undefined && parsed.id !== deviceId)
            lines.push(
              t(
                `Bàn phím đang cắm có mã ${formatId(deviceId)}, nên file này không áp dụng cho nó.`,
                `The connected keyboard is ${formatId(deviceId)}, so this file does not apply to it.`,
              ),
            );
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
    setBusy(t('Đang tra kho VIA', 'Searching the VIA library'));
    try {
      const found = await fetchOfficial(deviceId!);
      if (!found) throw new Error(
          t('Kho VIA không có bàn phím này. Hãy tải file JSON của hãng lên.', 'The VIA library does not have this keyboard. Upload the vendor’s JSON file instead.'),
        );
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

  const readBattery = async () => {
    setError('');
    let previous = stopBattery.current;
    try {
      const stop = await connectBattery((patch) => {
        previous?.();
        previous = undefined;
        setBattery((b) => ({...b, ...patch}));
      });
      if (stop) stopBattery.current = stop;
    } catch (e) {
      fail(e);
    }
  };

  const kb = session?.kb;
  const state = session?.state;

  // Hỏi thăm bàn phím đều đặn để biết nó còn phản hồi không
  useEffect(() => {
    setLatency(undefined);
    if (!kb) return;
    let alive = true;
    const ping = async () => {
      if (document.hidden) return;
      const start = performance.now();
      const result = await kb.proto.protocolVersion().then(
        () => Math.max(1, Math.round(performance.now() - start)),
        () => 'lost' as const,
      );
      if (alive) setLatency(result);
    };
    void ping();
    const timer = setInterval(ping, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [kb]);

  const light = useMemo(() => kb && state && readLight(kb.menus, state.values), [kb, state?.values]);
  const lit = !!light && (tab === 'keymap' || tab.startsWith('menu'));

  // Theo kịp khi người dùng đổi đèn bằng phím Fn ngay trên bàn phím
  useEffect(() => {
    if (!kb || !lit) return;
    let alive = true;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const values = await kb.readLights().catch(() => undefined);
      if (!alive || !values) return;
      setSession((s) => {
        if (!s || Object.entries(values).every(([k, v]) => String(v) === String(s.state.values[k]))) return s;
        return {...s, state: {...s.state, values: {...s.state.values, ...values}}};
      });
    }, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [kb, lit]);

  // Hiệu ứng phản ứng cần biết phím vật lý nào vừa được nhấn
  const pressListeners = useRef(new Set<(id: string) => void>());
  const onPress = useCallback((listener: (id: string) => void) => {
    pressListeners.current.add(listener);
    return () => void pressListeners.current.delete(listener);
  }, []);
  const reacts = lit && isReactive(light.effect);
  useEffect(() => {
    if (!kb || !reacts) return;
    const {cols} = kb.definition.matrix;
    return watchMatrix(kb, (down, before) =>
      down.forEach((v, i) => {
        if (v && !before[i])
          pressListeners.current.forEach((f) => f(`${Math.floor(i / cols)},${i % cols}`));
      }),
    );
  }, [kb, reacts]);

  const connection: Connection = {
    state: !isSupported()
      ? 'unsupported'
      : !device
        ? 'offline'
        : kb
          ? latency === 'lost' ? 'silent' : 'online'
          : busy || !definitions
            ? 'loading'
            : stored ? 'silent' : 'nodef',
    name: device?.productName,
    latency: typeof latency === 'number' ? latency : undefined,
  };
  const replace = <T,>(list: T[], i: number, v: T) => list.map((x, j) => (j === i ? v : x));

  const restore = async (file: File) => {
    try {
      const snapshot = readBackup(await file.text(), kb!.definition, state!, kb!.keycodes);
      if (!confirm(t(`Ghi đè keymap trên bàn phím bằng nội dung của ${file.name}?`, `Overwrite the keymap on the keyboard with ${file.name}?`))) return;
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

  const items: NavItem[] = [
    ...(kb && state
      ? [
          {id: 'keymap', name: 'Keymap', icon: KeyboardIcon},
          ...kb.menus.map((m, i) =>
            m.label === 'Lighting'
              ? {id: `menu${i}`, name: t('Đèn', 'Lighting'), icon: Lightbulb}
              : {id: `menu${i}`, name: vendor(m.label ?? t('Cài đặt', 'Settings')), icon: SlidersHorizontal},
          ),
          ...(state.macros.length ? [{id: 'macro', name: 'Macro', icon: Workflow}] : []),
          ...(layoutOptions(kb.definition).length
            ? [{id: 'layout', name: 'Layout', icon: LayoutTemplate}]
            : []),
          {id: 'test', name: t('Thử phím', 'Key test'), icon: SquareMousePointer},
          {id: 'backup', name: t('Sao lưu', 'Backup'), icon: HardDriveDownload},
        ]
      : [{id: 'home', name: t('Kết nối', 'Connect'), icon: Plug}]),
    {id: 'definitions', name: t('File định nghĩa', 'Definitions'), icon: FileJson},
  ];
  const known = tab === 'device' || items.some((x) => x.id === tab);
  // Có bàn phím mà thiếu file định nghĩa thì đưa thẳng tới chỗ tải file
  const active =
    connection.state === 'nodef' && (!known || tab === 'home')
      ? 'definitions'
      : connection.state === 'loading' && stored && tab === 'definitions'
        ? 'home' // vừa tải file xong, đang đọc bàn phím
      : known
        ? tab
        : kb
          ? 'keymap'
          : 'home';
  const heading =
    items.find((x) => x.id === active)?.name ?? t('Thiết bị và pin', 'Device and battery');

  return (
    <ColorsContext.Provider value={colors}>
      <Sidebar
        items={items}
        active={active}
        onNavigate={setTab}
        connection={connection}
        battery={battery}
        themeId={theme.id}
        onTheme={setTheme}
        tone={tone}
        onTone={setTone}
        lang={lang}
        onLang={(l) => {
          setLang(l);
          saveLang(l);
          chooseLang(l);
        }}
      />

      <main>
        <div className="page" key={active}>
        {active !== 'keymap' && active !== 'home' && (
          <div className="page-head">
            <h2>{heading}</h2>
          </div>
        )}
        {!isSupported() && (
          <p className="notice warn">
            {t(
              'Trình duyệt này không có WebHID nên không nói chuyện được với bàn phím. Dùng Chrome, Edge, Opera hoặc Brave trên máy tính. Bạn vẫn xem được file định nghĩa ở đây.',
              'This browser has no WebHID, so it cannot talk to keyboards. Use Chrome, Edge, Opera or Brave on a computer. You can still preview definition files here.',
            )}
          </p>
        )}
        {error && (
          <div className="notice bad" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>{t('Đóng', 'Dismiss')}</button>
          </div>
        )}
        {busy && active !== 'home' && <p className="notice" role="status">{busy}…</p>}
        {device && definitions && !stored && (
          <div className="notice warn">
            <span>
              <strong>{device.productName}</strong> (<code>{formatId(deviceId!)}</code>) {t(
                'chưa có file định nghĩa. Tải file JSON của hãng lên, hoặc tra thử trong kho VIA.',
                'has no definition yet. Upload the vendor’s JSON file, or look it up in the VIA library.',
              )}
            </span>
            <button type="button" disabled={!!busy} onClick={searchOfficial}>{t('Tra kho VIA', 'Search VIA library')}</button>
          </div>
        )}

        {active === 'home' &&
          (connection.state === 'loading' ? (
            <Waiting
              title={device ? t(`Đang đọc ${device.productName}`, `Reading ${device.productName}`) : t('Đang mở', 'Opening')}
              text={busy ? `${busy}…` : ''}
            />
          ) : connection.state === 'silent' ? (
            <Waiting
              title={t('Chưa đọc được bàn phím', 'Could not read the keyboard')}
              text={t('Rút cáp ra cắm lại, đóng các tab VIA khác rồi thử lại.', 'Replug the cable, close other VIA tabs, then try again.')}
            >
              <button type="button" className="primary" onClick={() => void load()}>{t('Thử lại', 'Try again')}</button>
            </Waiting>
          ) : (
            <Waiting
              title={t('Đang chờ bàn phím của bạn', 'Waiting for your keyboard')}
              text={t(
                'Cắm bàn phím bằng cáp USB rồi bấm kết nối. Lần sau trang tự nhận lại.',
                'Plug it in over USB, then connect. Next time it is recognized automatically.',
              )}
            >
              {isSupported() && (
                <button type="button" className="primary" onClick={authorize}>
                  {t('Kết nối bàn phím', 'Connect keyboard')}
                </button>
              )}
            </Waiting>
          ))}
        {active === 'device' && (
          <DevicePane
            connection={connection}
            id={deviceId === undefined ? undefined : formatId(deviceId)}
            kb={kb}
            layers={state?.layers}
            battery={battery}
            devices={devices.map((d) => d.productName)}
            deviceIndex={device ? devices.indexOf(device) : 0}
            onDevice={(i) => setDevice(devices[i])}
            onConnect={authorize}
            onReadBattery={readBattery}
          />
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
            light={light}
            onPress={onPress}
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
            choices={state.choices}
            light={kb.menus[+active.slice(4)].label === 'Lighting' ? light : undefined}
            onPress={onPress}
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
            <Board definition={kb.definition} choices={state.choices} label={() => ''} />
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
        </div>
      </main>

      {dragging && <div className="drag-over">{t('Thả file JSON để tải lên', 'Drop the JSON file to upload')}</div>}
    </ColorsContext.Provider>
  );
}
