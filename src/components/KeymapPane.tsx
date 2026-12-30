import type {VIAKey} from '@the-via/reader';
import {useState} from 'react';
import {visibleKeys} from '../lib/definitions';
import type {Keyboard, KeyboardState} from '../lib/keyboard';
import type {Light} from '../lib/light';
import {Board} from './Board';
import {keyId} from './KeyboardView';
import {KeycodePicker} from './KeycodePicker';

/** Phần đang sửa: chính phím đó, hoặc một chiều xoay của núm. */
type Part = 'press' | 'ccw' | 'cw';

type Props = {
  kb: Keyboard;
  state: KeyboardState;
  light?: Light;
  setKey: (layer: number, key: VIAKey, byte: number) => void;
  setEncoder: (layer: number, id: number, clockwise: boolean, byte: number) => void;
};

export function KeymapPane({kb, state, light, setKey, setEncoder}: Props) {
  const [layer, setLayer] = useState(0);
  const [selected, setSelected] = useState<VIAKey>();
  const [part, setPart] = useState<Part>('press');
  const [advance, setAdvance] = useState(false);
  const {keycodes, definition} = kb;
  const {cols} = definition.matrix;

  const byteOf = (k: VIAKey, p: Part = 'press', l = layer): number =>
    p === 'press' && k.row >= 0
      ? state.layers[l][k.row * cols + k.col]
      : (state.encoders[l]?.[k.ei!]?.[p === 'cw' ? 1 : 0] ?? 0);

  const select = (k: VIAKey) => {
    setSelected(k);
    setPart(k.row >= 0 ? 'press' : 'ccw');
  };

  const assign = (byte: number) => {
    if (!selected) return;
    if (part !== 'press') return setEncoder(layer, selected.ei!, part === 'cw', byte);
    setKey(layer, selected, byte);
    if (advance) {
      const keys = visibleKeys(definition, state.choices).filter((k) => !k.d && k.row >= 0);
      const at = keys.findIndex((k) => keyId(k) === keyId(selected));
      select(keys[(at + 1) % keys.length]);
    }
  };

  const current = selected && byteOf(selected, part);
  const parts: [Part, string][] = [
    ['ccw', 'Xoay trái'],
    ...(selected && selected.row >= 0 ? ([['press', 'Nhấn']] as [Part, string][]) : []),
    ['cw', 'Xoay phải'],
  ];
  const hasKnob = selected?.ei !== undefined && state.encoders[layer]?.[selected.ei] !== undefined;

  return (
    <>
      <Board
        wave={layer}
        light={light}
        controls={<>
        <div className="segmented" role="group" aria-label="Layer">
          <span>Layer</span>
          {state.layers.map((_, i) => (
            <button key={i} type="button" aria-pressed={i === layer} onClick={() => setLayer(i)}>
              {i}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={advance} onChange={(e) => setAdvance(e.target.checked)} />
          Gán xong tự sang phím kế
        </label>
        </>}
        definition={definition}
        choices={state.choices}
        label={(k) => keycodes.label(byteOf(k))}
        title={(k) => keycodes.title(byteOf(k))}
        className={(k) =>
          [
            selected && keyId(k) === keyId(selected) ? 'selected' : '',
            byteOf(k) === 1 ? 'faded' : '',
          ].join(' ')
        }
        onSelect={select}
      />

      <div className="selection" aria-live="polite">
        {selected ? (
          <>
            {hasKnob && (
              <div className="segmented" role="group" aria-label="Núm xoay">
                {parts.map(([p, name]) => (
                  <button key={p} type="button" aria-pressed={p === part} onClick={() => setPart(p)}>
                    {name}: <b>{keycodes.label(byteOf(selected, p)).replace('\n', ' ') || 'Trống'}</b>
                  </button>
                ))}
              </div>
            )}
            <span>
              Hiện tại: <code>{keycodes.title(current!)}</code>
            </span>
          </>
        ) : (
          <span>Bấm vào một phím ở trên, rồi chọn chức năng mới ở dưới. Thay đổi được ghi ngay.</span>
        )}
      </div>

      <KeycodePicker keycodes={keycodes} current={current} disabled={!selected} onPick={assign} />
    </>
  );
}
