import {useRef, useState} from 'react';
import {downloadJson} from '../lib/backup';
import {t} from '../lib/i18n';
import {definitionName, layoutOptions, visibleKeys, type StoredDefinition} from '../lib/definitions';
import {formatId} from '../lib/webhid';
import {Board} from './Board';
import {Switch} from './Switch';
import {LayoutOptions} from './LayoutPane';

export type UploadResult = {file: string; ok: boolean; lines: string[]};

type Props = {
  definitions: StoredDefinition[];
  results: UploadResult[];
  activeId?: number;
  onFiles: (files: File[]) => void;
  onDelete: (id: number) => void;
};

function Preview({item}: {item: StoredDefinition}) {
  const [choices, setChoices] = useState<number[]>([]);
  const [matrix, setMatrix] = useState(false);
  const d = item.definition;
  return (
    <section className="preview">
      <Board
        definition={d}
        choices={choices}
        label={(k) => (matrix ? (k.row >= 0 ? `${k.row},${k.col}` : `e${k.ei}`) : '')}
      />
      <div className="caption">
        <b>{definitionName(d)}</b>
        <span className="muted">
          {visibleKeys(d, choices).filter((k) => !k.d).length} {t('phím, ma trận', 'keys, matrix')} {d.matrix.rows} ×{' '}
          {d.matrix.cols}
        </span>
        <label className="check">
          {t('Hiện vị trí hàng, cột', 'Show row and column')}
          <Switch label={t('Hiện vị trí hàng, cột', 'Show row and column')} checked={matrix} onChange={setMatrix} />
        </label>
      </div>
      {layoutOptions(d).length > 0 && (
        <div className="pane narrow">
          <LayoutOptions definition={d} choices={choices} onChange={setChoices} />
        </div>
      )}
    </section>
  );
}

export function DefinitionsPane({definitions, results, activeId, onFiles, onDelete}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<number>();
  const shown =
    definitions.find((d) => d.id === picked) ??
    definitions.find((d) => d.id === activeId) ??
    definitions[0];

  return (
    <div className="definitions">
      <div className="pane">
        <button type="button" className="drop" onClick={() => input.current!.click()}>
          <strong>{t('Tải file JSON của hãng lên', 'Upload the vendor’s JSON file')}</strong>
          <span>{t('Kéo thả vào bất cứ đâu trên trang, hoặc bấm để chọn. Nhận cả bản v2 và v3.', 'Drop it anywhere on the page, or click to choose. Both v2 and v3 work.')}</span>
        </button>
        <input
          ref={input} type="file" accept=".json,application/json" multiple hidden
          onChange={(e) => {
            onFiles([...e.target.files!]);
            e.target.value = '';
          }}
        />
        <div aria-live="polite">
          {results.map((r, i) => (
            <div key={i} className={`notice ${r.ok ? 'ok' : 'bad'}`}>
              <strong>{r.file}</strong>
              {r.lines.map((l) => <div key={l}>{l}</div>)}
            </div>
          ))}
        </div>
        {definitions.length > 0 && (
          <ul className="def-list">
            {definitions.map((d) => (
              <li key={d.id} className={d === shown ? 'on' : ''}>
                <button type="button" className="def-name" onClick={() => setPicked(d.id)}>
                  <strong>{definitionName(d.definition)}</strong>
                  <span>
                    <code>{formatId(d.id)}</code> · {d.version} ·{' '}
                    {d.source === 'via' ? t('kho VIA', 'VIA library') : d.fileName}
                    {d.id === activeId && t(' · đang dùng', ' · in use')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadJson(`${definitionName(d.definition)}.json`, d.definition)}
                >
                  {t('Tải về', 'Download')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirm(t('Xoá file định nghĩa', 'Delete the definition for') + ` ${definitionName(d.definition)}?`) && onDelete(d.id)
                  }
                >
                  {t('Xoá', 'Delete')}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="muted">
          {t('File được kiểm tra và lưu ngay trong trình duyệt này, không gửi lên máy chủ nào.', 'Files are checked and stored in this browser only, never sent to a server.')}{' '}
          <a href="https://github.com/Punssama/my-via">{t('Mã nguồn', 'Source code')} (GPL-3.0)</a>
        </p>
      </div>
      {shown && <Preview key={shown.id} item={shown} />}
    </div>
  );
}
