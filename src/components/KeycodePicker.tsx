import {Search} from 'lucide-react';
import {useMemo, useState, type ReactNode} from 'react';
import {t} from '../lib/i18n';
import {groupLabel, type Keycodes} from '../lib/keycodes';

type Props = {
  keycodes: Keycodes;
  current?: number;
  disabled: boolean;
  onPick: (byte: number) => void;
  extra?: ReactNode;
};

/** Ô nhập mã tự do như LT(1,KC_SPC), dùng ở bảng chọn phím và trong menu của hãng. */
export function CodeInput({
  keycodes,
  value,
  disabled,
  onSubmit,
}: {
  keycodes: Keycodes;
  value?: number;
  disabled?: boolean;
  onSubmit: (byte: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const text = draft ?? (value === undefined ? '' : keycodes.toCode(value));
  const byte = keycodes.toByte(text);
  const bad = draft !== undefined && draft !== '' && byte === undefined;
  return (
    <form
      className="code-input"
      onSubmit={(e) => {
        e.preventDefault();
        if (byte === undefined) return;
        onSubmit(byte);
        setDraft(undefined);
      }}
    >
      <input
        aria-label={t('Nhập mã phím', 'Enter a keycode')}
        aria-invalid={bad}
        placeholder="LT(1,KC_SPC)"
        spellCheck={false}
        disabled={disabled}
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft === '' && setDraft(undefined)}
      />
      <button type="submit" disabled={disabled || draft === undefined || byte === undefined}>
        {t('Gán mã', 'Assign')}
      </button>
      {bad && <span className="error-text">{t('Không có mã này', 'No such keycode')}</span>}
    </form>
  );
}

export function KeycodePicker({keycodes, current, disabled, onPick, extra}: Props) {
  const [group, setGroup] = useState(keycodes.groups[0].id);
  const [query, setQuery] = useState('');
  const currentCode = current === undefined ? undefined : keycodes.toCode(current);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return keycodes.groups.find((g) => g.id === group)?.keycodes ?? [];
    return keycodes.groups
      .flatMap((g) => g.keycodes)
      .filter((k) => `${k.name}\n${k.code}\n${k.title ?? ''}`.toLowerCase().includes(q))
      .slice(0, 150);
  }, [keycodes, group, query]);

  return (
    <section className="picker" aria-label={t('Bảng chọn phím', 'Keycode picker')}>
      <div className="picker-bar">
        <div className="search">
          <Search size={18} />
          <input
            type="search"
            placeholder={t('Tìm phím: volume, F13, layer…', 'Find a key: volume, F13, layer…')}
            aria-label={t('Tìm phím', 'Find a key')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <CodeInput key={current} keycodes={keycodes} value={current} disabled={disabled} onSubmit={onPick} />
        {extra}
      </div>
      <div className="chips" role="tablist" aria-label={t('Nhóm phím', 'Key groups')}>
        {keycodes.groups.map((g) => (
          <button
            key={g.id}
            type="button"
            role="tab"
            aria-selected={!query && g.id === group}
            onClick={() => {
              setGroup(g.id);
              setQuery('');
            }}
          >
            {groupLabel(g)}
          </button>
        ))}
      </div>
      <div className="codes">
        {shown.map((k, i) => (
          <button
            key={k.code + i}
            type="button"
            className={k.code === currentCode ? 'on' : ''}
            title={`${k.title ? k.title + ' · ' : ''}${k.code}`}
            disabled={disabled}
            onClick={() => onPick(keycodes.toByte(k.code)!)}
          >
            {k.name || t('Trống', 'None')}
          </button>
        ))}
        {!shown.length && <p className="muted">{t('Không có phím nào khớp', 'No key matches')} “{query}”.</p>}
      </div>
    </section>
  );
}
