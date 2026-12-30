import {Bluetooth, Plus} from 'lucide-react';
import {bluetoothSupported, findBatteryKey, type Battery} from '../lib/battery';
import {t} from '../lib/i18n';
import type {Keyboard} from '../lib/keyboard';
import {batteryIcon, batteryText, connectionText, type Connection} from './Sidebar';

type Props = {
  connection: Connection;
  id?: string;
  kb?: Keyboard;
  layers?: number[][];
  battery: Battery;
  devices: string[];
  deviceIndex: number;
  onDevice: (index: number) => void;
  onConnect: () => void;
  onReadBattery: () => void;
};

export function DevicePane(p: Props) {
  const {connection, id, kb, layers, battery} = p;
  const Icon = batteryIcon(battery);
  const key = kb && layers && findBatteryKey(kb, layers);
  const facts: [string, string][] = [
    [t('Trạng thái', 'Status'), connectionText(connection.state)],
    ...(connection.latency !== undefined && connection.state === 'online'
      ? ([[t('Thời gian phản hồi', 'Response time'), `${connection.latency} ms`]] as [string, string][])
      : []),
    ...(id ? ([[t('Mã USB', 'USB ID'), id]] as [string, string][]) : []),
    ...(kb
      ? ([
          [t('Giao thức VIA', 'VIA protocol'), String(kb.protocol)],
          [t('Số layer', 'Layers'), String(kb.initial.layers.length)],
          [t('Bộ nhớ macro', 'Macro memory'), `${kb.macroSize} ${t('byte', 'bytes')}`],
        ] as [string, string][])
      : []),
  ];
  return (
    <div className="cards">
      <section className="pane">
        <h3>{t('Kết nối USB', 'USB connection')}</h3>
        {p.devices.length > 1 && (
          <label className="row">
            <span>{t('Bàn phím đang dùng', 'Active keyboard')}</span>
            <select value={p.deviceIndex} onChange={(e) => p.onDevice(+e.target.value)}>
              {p.devices.map((d, i) => <option key={i} value={i}>{d}</option>)}
            </select>
          </label>
        )}
        <dl>
          {facts.map(([k, v]) => (
            <div className="row" key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {connection.state !== 'unsupported' && connection.state !== 'offline' && (
          <button type="button" onClick={p.onConnect}>
            <Plus size={17} /> {t('Kết nối bàn phím khác', 'Connect another keyboard')}
          </button>
        )}
      </section>

      <section className="pane">
        <h3>{t('Pin', 'Battery')}</h3>
        <div className="battery-big">
          <Icon size={44} strokeWidth={1.5} />
          <div>
            <strong>{battery.level === undefined ? t('Chưa rõ', 'Unknown') : `${battery.level}%`}</strong>
            <span className="muted">
              {battery.name && battery.status !== 'idle' ? `${battery.name}: ` : ''}
              {batteryText(battery, connection.state === 'online')}
            </span>
          </div>
        </div>
        {bluetoothSupported() ? (
          <>
            <button type="button" disabled={battery.status === 'connecting'} onClick={p.onReadBattery}>
              <Bluetooth size={17} />{' '}
              {battery.status === 'on'
                ? t('Chọn thiết bị khác', 'Choose another device')
                : t('Đọc pin qua Bluetooth', 'Read battery over Bluetooth')}
            </button>
            <p className="muted">
              {t(
                'Giao thức VIA không có lệnh đọc pin. Trang chỉ đọc được khi bàn phím đang nối Bluetooth với máy này và có chia sẻ mức pin.',
                'The VIA protocol cannot report battery level. It can only be read while the keyboard is connected to this computer over Bluetooth and shares its level.',
              )}
            </p>
          </>
        ) : (
          <p className="muted">
            {t(
              'Giao thức VIA không có lệnh đọc pin, còn trình duyệt này đang tắt Web Bluetooth. Muốn xem % pin, hãy bật cờ sau rồi mở lại trình duyệt:',
              'The VIA protocol cannot report battery level, and Web Bluetooth is off in this browser. To see the percentage, enable this flag and restart the browser:',
            )}{' '}
            <code>brave://flags/#brave-web-bluetooth-api</code> (Brave),{' '}
            <code>chrome://flags/#enable-web-bluetooth</code> (Chrome, Linux).
          </p>
        )}
        {key && (
          <p className="tip">
            {t('Bàn phím có sẵn phím xem pin ', 'This keyboard has a battery key, ')}
            <b>{key.name}</b>
            {t(', hiện mức pin bằng đèn. ', ', which shows the level with its lights. ')}
            {key.key === undefined ? (
              t('Phím này chưa được gán. Tìm nó trong nhóm “Của hãng” ở mục Keymap.', 'It is not assigned yet. Find it in the “Vendor” group under Keymap.')
            ) : key.layer === 0 ? (
              <>{t('Nhấn', 'Press')} <b>{key.key}</b>.</>
            ) : key.hold ? (
              <>{t('Giữ', 'Hold')} <b>{key.hold}</b> {t('rồi nhấn', 'and press')} <b>{key.key}</b>.</>
            ) : (
              <>{t(`Nó nằm ở layer ${key.layer}, vị trí phím`, `It is on layer ${key.layer}, at key`)} <b>{key.key}</b>.</>
            )}
          </p>
        )}
      </section>
    </div>
  );
}
