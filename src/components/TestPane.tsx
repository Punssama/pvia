import {useCallback, useEffect, useState} from 'react';
import {t} from '../lib/i18n';
import type {Keyboard, KeyboardState} from '../lib/keyboard';
import {watchMatrix} from '../lib/matrix';
import {Board} from './Board';

export function TestPane({kb, state}: {kb: Keyboard; state: KeyboardState}) {
  const [down, setDown] = useState<boolean[]>([]);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');

  useEffect(() => {
    const stop = watchMatrix(
      kb,
      (next) => {
        setDown(next);
        setSeen((old) => new Set([...old, ...next.flatMap((v, i) => (v ? [i] : []))]));
      },
      (e) => setError(e.message),
    );
    // Phím đang thử không được cuộn trang hay bấm nút
    const block = (e: KeyboardEvent) => e.preventDefault();
    window.addEventListener('keydown', block);
    window.addEventListener('keyup', block);
    return () => {
      stop();
      window.removeEventListener('keydown', block);
      window.removeEventListener('keyup', block);
    };
  }, [kb]);

  const at = useCallback((k: {row: number; col: number}) => k.row * kb.definition.matrix.cols + k.col, [kb]);
  return (
    <>
      {error && <p className="notice bad" role="alert">{error}</p>}
      <Board
        definition={kb.definition}
        choices={state.choices}
        label={(k) => (k.row >= 0 ? kb.keycodes.label(state.layers[0][at(k)]) : '')}
        tone={(k) => (k.row < 0 ? '' : down[at(k)] ? 'pressed' : seen.has(at(k)) ? 'seen' : '')}
      />
      <div className="caption">
        <span>
          {t('Nhấn từng phím để thử. Đã nhận', 'Press each key to test it. Received')} <b>{seen.size}</b>{' '}
          {t('phím.', seen.size === 1 ? 'key.' : 'keys.')}
        </span>
        <button type="button" onClick={() => setSeen(new Set())}>{t('Làm lại', 'Start over')}</button>
      </div>
    </>
  );
}
