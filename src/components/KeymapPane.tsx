import type {VIAKey} from '@the-via/reader';
import {useState} from 'react';
import {visibleKeys} from '../lib/definitions';
import type {Keyboard, KeyboardState} from '../lib/keyboard';
import type {LayerWave} from '../lib/board3d';
import type {Light} from '../lib/light';
import {t} from '../lib/i18n';
import {Board, keyId} from './Board';
import {Switch} from './Switch';
import {KeycodePicker} from './KeycodePicker';

/** Phần đang sửa: chính phím đó, hoặc một chiều xoay của núm. */
type Part = 'press' | 'ccw' | 'cw';

type Props = {
  kb: Keyboard;
  state: KeyboardState;
  light?: Light;
  onPress?: (listener: (id: string) => void) => () => void;
  setKey: (layer: number, key: VIAKey, byte: number) => void;
  setEncoder: (layer: number, id: number, clockwise: boolean, byte: number) => void;
};

export function KeymapPane({kb, state, light, onPress, setKey, setEncoder}: Props) {
  const [layer, setLayer] = useState(0);
  const [wave, setWave] = useState<LayerWave>();
  const [selected, setSelected] = useState<VIAKey>();
  const [part, setPart] = useState<Part>('press');
  const [advance, setAdvance] = useState(false);
  const {keycodes, definition} = kb;
  const {cols} = definition.matrix;

  const byteOf = (k: VIAKey, p: Part = 'press', l = layer): number =>
    p === 'press' && k.row >= 0
      ? state.layers[l][k.row * cols + k.col]
      : (state.encoders[l]?.[k.ei!]?.[p === 'cw' ? 1 : 0] ?? 0);

  /** Phím dùng để vào layer này, ví dụ MO(2) hay LT(2,KC_SPC). */
  const layerKey = (target: number) => {
    const opens = new RegExp(`^(MO|TG|TT|TO|OSL|LT|LM|DF)\\(${target}\\b`);
    const key = visibleKeys(definition, state.choices).find(
      (k) => k.row >= 0 && state.layers.some((_, l) => l !== target && opens.test(keycodes.toCode(byteOf(k, 'press', l)))),
    );
    return key && keyId(key);
  };
  const changeLayer = (next: number) => {
    if (next === layer) return;
    // Về layer 0 thì sóng toả từ phím vừa "nhả"
    setWave({id: (wave?.id ?? 0) + 1, origin: layerKey(next || layer), up: next > layer});
    setLayer(next);
  };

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
    ['ccw', t('Xoay trái', 'Turn left')],
    ...(selected && selected.row >= 0 ? ([['press', t('Nhấn', 'Press')]] as [Part, string][]) : []),
    ['cw', t('Xoay phải', 'Turn right')],
  ];
  const hasKnob = selected?.ei !== undefined && state.encoders[layer]?.[selected.ei] !== undefined;

  return (
    <>
      <div className="page-head">
        <h2>Keymap</h2>
        <div className="segmented" role="group" aria-label="Layer">
          <span>Layer</span>
          {state.layers.map((_, i) => (
            <button key={i} type="button" aria-label={`Layer ${i}`} aria-pressed={i === layer} onClick={() => changeLayer(i)}>
              {i}
            </button>
          ))}
        </div>
      </div>

      <Board
        wave={wave}
        light={light}
        onPress={onPress}
        definition={definition}
        choices={state.choices}
        label={(k) => keycodes.label(byteOf(k))}
        title={(k) => keycodes.title(byteOf(k))}
        tone={(k) =>
          selected && keyId(k) === keyId(selected) ? 'selected' : byteOf(k) === 1 ? 'faded' : ''
        }
        onSelect={select}
      />

      <div className="caption" aria-live="polite">
        {selected ? (
          <>
            {hasKnob && (
              <div className="segmented" role="group" aria-label={t('Núm xoay', 'Knob')}>
                {parts.map(([p, name]) => (
                  <button key={p} type="button" aria-pressed={p === part} onClick={() => setPart(p)}>
                    {name}: <b>{keycodes.label(byteOf(selected, p)).replace('\n', ' ') || t('Trống', 'None')}</b>
                  </button>
                ))}
              </div>
            )}
            <span>
              {t('Hiện tại', 'Current')}: <code>{keycodes.title(current!)}</code>
            </span>
          </>
        ) : (
          <span>
            {t(
              'Bấm vào một phím ở trên, rồi chọn chức năng mới ở dưới. Thay đổi được ghi ngay.',
              'Click a key above, then pick its new function below. Changes are saved right away.',
            )}
          </span>
        )}
      </div>

      <KeycodePicker keycodes={keycodes} current={current} disabled={!selected} onPick={assign}
        extra={
          <label className="check">
            {t('Tự sang phím kế', 'Advance to next key')}
            <Switch label={t('Gán xong tự sang phím kế', 'Advance to the next key after assigning')} checked={advance} onChange={setAdvance} />
          </label>
        }
      />
    </>
  );
}
