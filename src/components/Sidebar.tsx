import {
  BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, Monitor, Moon, Plus, Sun, Usb,
  type LucideIcon,
} from 'lucide-react';
import type {Battery} from '../lib/battery';
import type {ThemeChoice} from '../lib/theme';

export type Connection = {
  state: 'unsupported' | 'offline' | 'loading' | 'nodef' | 'silent' | 'online';
  name?: string;
  latency?: number;
};

export const CONNECTION_TEXT: Record<Connection['state'], string> = {
  unsupported: 'Trình duyệt không hỗ trợ',
  offline: 'Chưa kết nối',
  loading: 'Đang đọc cấu hình',
  nodef: 'Thiếu file định nghĩa',
  silent: 'Bàn phím không phản hồi',
  online: 'Đã kết nối',
};

export const batteryText = (b: Battery, online: boolean) => {
  if (b.status === 'connecting') return 'Đang đọc pin';
  if (b.status === 'lost') return 'Mất kết nối Bluetooth';
  if (b.status === 'on')
    return b.charge === 'charging' ? 'Đang sạc' : b.charge === 'discharging' ? 'Đang dùng pin' : 'Qua Bluetooth';
  return online ? 'Không báo qua USB' : 'Chưa đọc được';
};

export const batteryIcon = (b: Battery): LucideIcon => {
  if (b.charge === 'charging') return BatteryCharging;
  if (b.level === undefined) return BatteryWarning;
  return b.level > 70 ? BatteryFull : b.level > 25 ? BatteryMedium : BatteryLow;
};

export type NavItem = {id: string; name: string; icon: LucideIcon};

type Props = {
  items: NavItem[];
  active: string;
  onNavigate: (id: string) => void;
  connection: Connection;
  battery: Battery;
  devices: string[];
  deviceIndex: number;
  onDevice: (index: number) => void;
  onConnect: () => void;
  choice: ThemeChoice;
  onTheme: (c: ThemeChoice) => void;
};

const THEMES: [ThemeChoice, string, LucideIcon][] = [
  ['light', 'Sáng', Sun],
  ['dark', 'Tối', Moon],
  ['auto', 'Theo máy', Monitor],
];

export function Sidebar(p: Props) {
  const {connection, battery} = p;
  const Icon = batteryIcon(battery);
  const stale = battery.status === 'lost';
  return (
    <aside className="sidebar">
      <div className="brand">
        <img src="./icon.svg" alt="" width={28} height={28} />
        <h1>My VIA</h1>
      </div>

      <div className="status">
        {p.devices.length > 1 ? (
          <select aria-label="Bàn phím" value={p.deviceIndex} onChange={(e) => p.onDevice(+e.target.value)}>
            {p.devices.map((d, i) => <option key={i} value={i}>{d}</option>)}
          </select>
        ) : (
          <strong>{connection.name ?? 'Chưa có bàn phím'}</strong>
        )}
        <button type="button" className="status-row" onClick={() => p.onNavigate('device')}>
          <Usb size={18} />
          <span role="status">{CONNECTION_TEXT[connection.state]}</span>
          <i className={`dot ${connection.state}`} />
        </button>
        <button type="button" className="status-row" onClick={() => p.onNavigate('device')}>
          <Icon size={18} />
          <span>{batteryText(battery, connection.state === 'online')}</span>
          <b className={stale ? 'muted' : ''}>{battery.level === undefined ? '' : `${battery.level}%`}</b>
          {battery.level !== undefined && (
            <span className={`meter ${battery.level <= 20 ? 'low' : ''} ${battery.charge ?? ''}`}>
              <i style={{width: `${battery.level}%`}} />
            </span>
          )}
        </button>
        {connection.state !== 'unsupported' && (
          <button type="button" className={connection.state === 'offline' ? 'primary' : ''} onClick={p.onConnect}>
            <Plus size={16} /> {connection.state === 'offline' ? 'Kết nối bàn phím' : 'Thêm bàn phím'}
          </button>
        )}
      </div>

      <nav aria-label="Mục">
        {p.items.map(({id, name, icon: I}) => (
          <button
            key={id} type="button" aria-current={id === p.active ? 'page' : undefined}
            onClick={() => p.onNavigate(id)}
          >
            <I size={18} /> {name}
          </button>
        ))}
      </nav>

      <div className="themes" role="group" aria-label="Giao diện">
        {THEMES.map(([id, name, I]) => (
          <button key={id} type="button" aria-label={name} title={name} aria-pressed={p.choice === id} onClick={() => p.onTheme(id)}>
            <I size={16} />
          </button>
        ))}
      </div>
    </aside>
  );
}

