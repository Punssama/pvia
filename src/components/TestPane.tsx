import {useEffect, useState} from 'react';
import type {Keyboard, KeyboardState} from '../lib/keyboard';
import {KeyboardView} from './KeyboardView';

export function TestPane({kb, state}: {kb: Keyboard; state: KeyboardState}) {
  const [down, setDown] = useState<boolean[]>([]);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');
  const {matrix} = kb.definition;

  useEffect(() => {
    let alive = true;
    let last = '';
    const poll = async () => {
      while (alive) {
        try {
          const next = await kb.proto.matrixState(matrix, kb.protocol);
          const key = next.map(Number).join('');
          if (alive && key !== last) {
            last = key;
            setDown(next);
            setSeen((old) => new Set([...old, ...next.flatMap((v, i) => (v ? [i] : []))]));
          }
        } catch (e) {
          if (alive) setError((e as Error).message);
          return;
        }
        await new Promise((r) => setTimeout(r, 15));
      }
    };
    void poll();
    // Phím đang thử không được cuộn trang hay bấm nút
    const block = (e: KeyboardEvent) => e.preventDefault();
    window.addEventListener('keydown', block);
    window.addEventListener('keyup', block);
    return () => {
      alive = false;
      window.removeEventListener('keydown', block);
      window.removeEventListener('keyup', block);
    };
  }, [kb, matrix]);

  const at = (k: {row: number; col: number}) => k.row * matrix.cols + k.col;
  return (
    <>
      <div className="toolbar">
        <span>Nhấn từng phím. Phím nhận tín hiệu sẽ đổi màu và giữ màu nhạt sau khi nhả.</span>
        <button type="button" onClick={() => setSeen(new Set())}>Làm lại</button>
      </div>
      {error && <p className="notice error">{error}</p>}
      <KeyboardView
        definition={kb.definition}
        choices={state.choices}
        label={(k) => (k.row >= 0 ? kb.keycodes.label(state.layers[0][at(k)]) : '')}
        className={(k) => (k.row < 0 ? '' : down[at(k)] ? 'pressed' : seen.has(at(k)) ? 'seen' : '')}
      />
      <p className="muted center">Đã nhận {seen.size} phím</p>
    </>
  );
}
