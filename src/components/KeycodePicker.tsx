import {useMemo, useState} from 'react';
import type {Keycodes} from '../lib/keycodes';

type Props = {
  keycodes: Keycodes;
  current?: number;
  disabled: boolean;
  onPick: (byte: number) => void;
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
        aria-label="Nhập mã phím"
        aria-invalid={bad}
        placeholder="LT(1,KC_SPC)"
        spellCheck={false}
        disabled={disabled}
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft === '' && setDraft(undefined)}
      />
      <button type="submit" disabled={disabled || draft === undefined || byte === undefined}>
        Gán mã
      </button>
      {bad && <span className="error-text">Không có mã này</span>}
    </form>
  );
}

export function KeycodePicker({keycodes, current, disabled, onPick}: Props) {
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
    <section className="picker" aria-label="Bảng chọn phím">
      <div className="picker-bar">
        <input
          type="search"
          placeholder="Tìm phím: volume, F13, layer…"
          aria-label="Tìm phím"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <CodeInput key={current} keycodes={keycodes} value={current} disabled={disabled} onSubmit={onPick} />
      </div>
      <div className="chips" role="tablist" aria-label="Nhóm phím">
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
            {g.label}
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
            {k.name || 'Trống'}
          </button>
        ))}
        {!shown.length && <p className="muted">Không có phím nào khớp “{query}”.</p>}
      </div>
    </section>
  );
}
