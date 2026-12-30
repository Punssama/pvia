import {
  BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, Check, Moon, Palette, Sun,
  type LucideIcon,
} from 'lucide-react';
import {useRef} from 'react';
import type {Battery} from '../lib/battery';
import {t, type Lang} from '../lib/i18n';
import {THEMES, type Tone} from '../lib/themes';
import {Logo} from './Logo';
import {Switch} from './Switch';

export type Connection = {
  state: 'unsupported' | 'offline' | 'loading' | 'nodef' | 'silent' | 'online';
  name?: string;
  latency?: number;
};

export const connectionText = (state: Connection['state']) =>
  ({
    unsupported: t('Trình duyệt không hỗ trợ', 'Browser not supported'),
    offline: t('Chưa kết nối', 'Not connected'),
    loading: t('Đang đọc cấu hình', 'Reading configuration'),
    nodef: t('Thiếu file định nghĩa', 'Definition file missing'),
    silent: t('Bàn phím không phản hồi', 'Keyboard not responding'),
    online: t('Đã kết nối', 'Connected'),
  })[state];

export const batteryText = (b: Battery, online: boolean) => {
  if (b.status === 'connecting') return t('Đang đọc pin', 'Reading battery');
  if (b.status === 'lost') return t('Mất kết nối Bluetooth', 'Bluetooth disconnected');
  if (b.status === 'on')
    return b.charge === 'charging'
      ? t('Đang sạc', 'Charging')
      : b.charge === 'discharging'
        ? t('Đang dùng pin', 'On battery')
        : t('Pin qua Bluetooth', 'Battery over Bluetooth');
  return online ? t('Pin: không báo qua USB', 'Battery: not reported over USB') : t('Pin: chưa đọc được', 'Battery: unknown');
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
  themeId: string;
  onTheme: (id: string) => void;
  tone: Tone;
  onTone: (tone: Tone) => void;
  lang: Lang;
  onLang: (lang: Lang) => void;
};

export function Sidebar(p: Props) {
  const {connection, battery} = p;
  const popover = useRef<HTMLDivElement>(null);
  const BatteryIcon = batteryIcon(battery);
  const theme = THEMES.find((x) => x.id === p.themeId)!;
  return (
    <aside className="sidebar">
      <h1>
        <Logo /> P_VIA
      </h1>

      <nav aria-label={t('Mục', 'Sections')}>
        {p.items.map(({id, name, icon: Icon}) => (
          <button
            key={id} type="button" aria-current={id === p.active ? 'page' : undefined}
            onClick={() => p.onNavigate(id)}
          >
            <Icon size={19} /> {name}
          </button>
        ))}
      </nav>

      <div className="foot">
        <button
          type="button" className="status" aria-current={p.active === 'device' ? 'page' : undefined}
          onClick={() => p.onNavigate('device')}
        >
          <strong>{connection.name ?? t('Chưa có bàn phím', 'No keyboard')}</strong>
          <span role="status">
            <i className={`dot ${connection.state}`} /> {connectionText(connection.state)}
          </span>
          {connection.state !== 'offline' && connection.state !== 'unsupported' || battery.level !== undefined ? (
            <span>
              <BatteryIcon size={17} />
              {batteryText(battery, connection.state === 'online')}
              {battery.level !== undefined && <b>{battery.level}%</b>}
            </span>
          ) : null}
          {battery.level !== undefined && (
            <span className={`meter ${battery.level <= 20 ? 'low' : ''} ${battery.charge ?? ''}`}>
              <i style={{width: `${battery.level}%`}} />
            </span>
          )}
        </button>
        <button type="button" className="theme-button" popoverTarget="themes">
          <Palette size={19} /> {theme.name}
        </button>
        <div id="themes" ref={popover} popover="auto" className="themes" role="group" aria-label="Theme">
          {THEMES.map((x) => {
            const c = x[p.tone];
            return (
              <button
                key={x.id} type="button" aria-pressed={x.id === p.themeId}
                onClick={() => {
                  p.onTheme(x.id);
                  popover.current?.hidePopover();
                }}
              >
                <span className="swatches" style={{background: c.bg}}>
                  {[c.alpha, c.brand, c.hot].map((color) => <i key={color} style={{background: color}} />)}
                </span>
                {x.name}
                {x.id === p.themeId && <Check size={16} />}
              </button>
            );
          })}
        </div>

        <div className="prefs">
          <Switch
            checked={p.tone === 'dark'} label={t('Giao diện tối', 'Dark mode')}
            onChange={(on) => p.onTone(on ? 'dark' : 'light')}
            off={<Sun size={15} />} on={<Moon size={15} />}
          />
          <div className="segmented" role="group" aria-label={t('Ngôn ngữ', 'Language')}>
            {(['vi', 'en'] as const).map((l) => (
              <button
                key={l} type="button" lang={l} aria-label={l === 'vi' ? 'Tiếng Việt' : 'English'}
                aria-pressed={p.lang === l} onClick={() => p.onLang(l)}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
