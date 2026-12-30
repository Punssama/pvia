import {useRef} from 'react';
import {t} from '../lib/i18n';

type Props = {onSave: () => void; onLoad: (file: File) => void};

export function BackupPane({onSave, onLoad}: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="pane narrow">
      <div className="row">
        <span>
          {t('Lưu keymap, núm xoay và macro ra file', 'Save keymap, knob and macros to a file')}
          <small>{t('Cùng định dạng với usevia.app, dùng qua lại được.', 'Same format as usevia.app, so files work in both.')}</small>
        </span>
        <button type="button" className="primary" onClick={onSave}>{t('Tải bản sao lưu', 'Download backup')}</button>
      </div>
      <div className="row">
        <span>
          {t('Khôi phục từ file', 'Restore from a file')}
          <small>{t('Ghi đè toàn bộ keymap đang có trên bàn phím.', 'Overwrites the whole keymap on the keyboard.')}</small>
        </span>
        <button type="button" onClick={() => input.current!.click()}>{t('Chọn file', 'Choose file')}</button>
        <input
          ref={input} type="file" accept=".json,application/json" hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onLoad(file);
          }}
        />
      </div>
    </div>
  );
}
