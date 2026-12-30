import {useMemo, useRef, useState} from 'react';
import {getLang, t} from '../lib/i18n';
import type {Keyboard} from '../lib/keyboard';
import {supportsDelay} from '../lib/macros';

type Props = {kb: Keyboard; macros: string[]; save: (macros: string[]) => Promise<void>};

export function MacroPane({kb, macros, save}: Props) {
  const [draft, setDraft] = useState(macros);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const capacity = kb.macroSize - 1;

  const check = useMemo(() => {
    try {
      const used = kb.encodeMacros(draft).length;
      return {used, error: used > capacity ? t('Tổng các macro vượt quá bộ nhớ của bàn phím', 'The macros do not fit in the keyboard') : ''};
    } catch (e) {
      return {used: undefined, error: (e as Error).message};
    }
  }, [kb, draft, capacity, getLang()]);

  const dirty = draft.some((m, i) => m !== macros[i]);
  const edit = (text: string) => setDraft(draft.map((m, i) => (i === index ? text : m)));
  const insert = (text: string) => {
    const el = area.current!;
    el.focus();
    el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
    edit(el.value);
  };
  const snippets = [
    ['Enter', '{KC_ENT}'],
    ['Tab', '{KC_TAB}'],
    ['Ctrl+C', '{KC_LCTL,KC_C}'],
    ['Ctrl+V', '{KC_LCTL,KC_V}'],
    [t('Giữ Shift', 'Hold Shift'), '{+KC_LSFT}'],
    [t('Nhả Shift', 'Release Shift'), '{-KC_LSFT}'],
    ...(supportsDelay(kb.protocol) ? [[t('Chờ 200 ms', 'Wait 200 ms'), '{200}']] : []),
  ];

  return (
    <div className="pane macro">
      <div className="macro-list" role="tablist" aria-label="Macro">
        {draft.map((m, i) => (
          <button
            key={i} type="button" role="tab" aria-selected={i === index}
            className={m ? 'filled' : ''} onClick={() => setIndex(i)}
          >
            M{i}
            {m !== macros[i] && ' •'}
          </button>
        ))}
      </div>
      <label htmlFor="macro">{t('Nội dung', 'Contents of')} M{index}</label>
      <textarea
        id="macro" ref={area} rows={5} spellCheck={false}
        placeholder={t('Gõ chữ bình thường, phím đặc biệt đặt trong ngoặc: {KC_LCTL,KC_C}', 'Type text as usual, put special keys in braces: {KC_LCTL,KC_C}')}
        value={draft[index]} onChange={(e) => edit(e.target.value)}
      />
      <div className="chips">
        {snippets.map(([name, text]) => (
          <button key={name} type="button" title={text} onClick={() => insert(text)}>
            + {name}
          </button>
        ))}
      </div>
      <div className="actions">
        <button
          type="button" className="primary" disabled={!dirty || !!check.error || saving}
          onClick={async () => {
            setSaving(true);
            await save(draft);
            setSaving(false);
          }}
        >
          {saving ? t('Đang ghi…', 'Saving…') : t('Ghi vào bàn phím', 'Save to keyboard')}
        </button>
        <button type="button" disabled={!dirty || saving} onClick={() => setDraft(macros)}>
          {t('Bỏ thay đổi', 'Discard changes')}
        </button>
        {check.error ? (
          <span className="error-text">{check.error}</span>
        ) : (
          <span className="muted">{t('Đã dùng', 'Used')} {check.used}/{capacity} {t('byte', 'bytes')}</span>
        )}
      </div>
      <p className="muted">
        {t(
          `Để chạy macro, sang mục Keymap và gán M${index} (nhóm Macro) cho một phím. Macro lưu dạng chữ thường trong bàn phím, đừng dùng để cất mật khẩu.`,
          `To run it, go to Keymap and assign M${index} (Macro group) to a key. Macros are stored as plain text on the keyboard, so do not keep passwords in them.`,
        )}
      </p>
    </div>
  );
}
