import {useRef, useState} from 'react';
import {downloadJson} from '../lib/backup';
import {definitionName, layoutOptions, visibleKeys, type StoredDefinition} from '../lib/definitions';
import {formatId} from '../lib/webhid';
import {Board} from './Board';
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
        controls={
          <>
            <h2>{definitionName(d)}</h2>
            <label className="check">
              <input type="checkbox" checked={matrix} onChange={(e) => setMatrix(e.target.checked)} />
              Hiện vị trí hàng, cột
            </label>
          </>
        }
        definition={d}
        choices={choices}
        label={(k) => (matrix ? (k.row >= 0 ? `${k.row},${k.col}` : `e${k.ei}`) : '')}
      />
      <p className="muted center">
        {visibleKeys(d, choices).filter((k) => !k.d).length} phím, ma trận {d.matrix.rows} hàng ×{' '}
        {d.matrix.cols} cột
      </p>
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
          <strong>Tải file JSON của hãng lên</strong>
          <span>Kéo thả vào bất cứ đâu trên trang, hoặc bấm để chọn. Nhận cả bản v2 và v3.</span>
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
            <div key={i} className={`notice ${r.ok ? 'good' : 'error'}`}>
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
                    {d.source === 'via' ? 'kho VIA' : d.fileName}
                    {d.id === activeId && ' · đang dùng'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadJson(`${definitionName(d.definition)}.json`, d.definition)}
                >
                  Tải về
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirm(`Xoá file định nghĩa ${definitionName(d.definition)}?`) && onDelete(d.id)
                  }
                >
                  Xoá
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="muted">
          File được kiểm tra và lưu ngay trong trình duyệt này, không gửi lên máy chủ nào.{' '}
          <a href="https://github.com/Punssama/my-via">Mã nguồn (GPL-3.0)</a>
        </p>
      </div>
      {shown && <Preview key={shown.id} item={shown} />}
    </div>
  );
}
