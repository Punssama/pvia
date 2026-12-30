import {useRef} from 'react';

type Props = {onSave: () => void; onLoad: (file: File) => void};

export function BackupPane({onSave, onLoad}: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="pane narrow">
      <div className="row">
        <span>
          Lưu keymap, núm xoay và macro ra file
          <small>Cùng định dạng với usevia.app, dùng qua lại được.</small>
        </span>
        <button type="button" className="primary" onClick={onSave}>Tải bản sao lưu</button>
      </div>
      <div className="row">
        <span>
          Khôi phục từ file
          <small>Ghi đè toàn bộ keymap đang có trên bàn phím.</small>
        </span>
        <button type="button" onClick={() => input.current!.click()}>Chọn file</button>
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
