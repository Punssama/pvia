import {Bluetooth} from 'lucide-react';
import {bluetoothSupported, findBatteryKey, type Battery} from '../lib/battery';
import type {Keyboard} from '../lib/keyboard';
import {batteryIcon, batteryText, CONNECTION_TEXT, type Connection} from './Sidebar';

type Props = {
  connection: Connection;
  id?: string;
  kb?: Keyboard;
  layers?: number[][];
  battery: Battery;
  onReadBattery: () => void;
};

export function DevicePane({connection, id, kb, layers, battery, onReadBattery}: Props) {
  const Icon = batteryIcon(battery);
  const key = kb && layers && findBatteryKey(kb, layers);
  const facts: [string, string][] = [
    ['Trạng thái', CONNECTION_TEXT[connection.state]],
    ...(connection.latency !== undefined && connection.state === 'online'
      ? ([['Thời gian phản hồi', `${connection.latency} ms`]] as [string, string][])
      : []),
    ...(id ? ([['Mã USB', id]] as [string, string][]) : []),
    ...(kb
      ? ([
          ['Giao thức VIA', String(kb.protocol)],
          ['Số layer', String(kb.initial.layers.length)],
          ['Bộ nhớ macro', `${kb.macroSize} byte`],
        ] as [string, string][])
      : []),
  ];
  return (
    <div className="cards">
      <section className="pane">
        <h3>Kết nối USB</h3>
        <dl>
          {facts.map(([k, v]) => (
            <div className="row" key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="pane">
        <h3>Pin</h3>
        <div className="battery-big">
          <Icon size={44} strokeWidth={1.5} />
          <div>
            <strong>{battery.level === undefined ? 'Chưa rõ' : `${battery.level}%`}</strong>
            <span className="muted">
              {battery.name && battery.status !== 'idle' ? `${battery.name}: ` : ''}
              {batteryText(battery, connection.state === 'online')}
            </span>
          </div>
        </div>
        {bluetoothSupported() ? (
          <>
            <button type="button" disabled={battery.status === 'connecting'} onClick={onReadBattery}>
              <Bluetooth size={16} /> {battery.status === 'on' ? 'Chọn thiết bị khác' : 'Đọc pin qua Bluetooth'}
            </button>
            <p className="muted">
              Giao thức VIA không có lệnh đọc pin. Trang chỉ đọc được khi bàn phím đang nối Bluetooth
              với máy này và có chia sẻ mức pin.
            </p>
          </>
        ) : (
          <p className="muted">
            Giao thức VIA không có lệnh đọc pin, còn trình duyệt này đang tắt Web Bluetooth. Muốn xem %
            pin, hãy bật cờ rồi mở lại trình duyệt: <code>brave://flags/#brave-web-bluetooth-api</code> trên
            Brave, <code>chrome://flags/#enable-web-bluetooth</code> trên Chrome cho Linux.
          </p>
        )}
        {key && (
          <p className="notice">
            <span>
              Bàn phím này có sẵn phím xem pin <b>{key.name}</b>, hiện mức pin bằng đèn.{' '}
              {key.key === undefined
                ? 'Phím này chưa được gán. Tìm nó trong nhóm “Của hãng” ở mục Keymap.'
                : key.layer === 0
                  ? <>Nhấn <b>{key.key}</b>.</>
                  : key.hold
                    ? <>Giữ <b>{key.hold}</b> rồi nhấn <b>{key.key}</b>.</>
                    : <>Nó nằm ở layer {key.layer}, vị trí phím <b>{key.key}</b>.</>}
            </span>
          </p>
        )}
      </section>
    </div>
  );
}
