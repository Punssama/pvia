import {isShown} from '../lib/expression';
import type {Keyboard, KeyboardState} from '../lib/keyboard';
import {
  addressOf,
  decodeRange,
  dropdownOptions,
  encodeRange,
  isControl,
  isToggled,
  toggleBytes,
  type Control,
  type MenuNode,
} from '../lib/menus';
import {toCss as css, type Light} from '../lib/light';
import {Board} from './Board';
import {CodeInput} from './KeycodePicker';

type Props = {
  kb: Keyboard;
  values: KeyboardState['values'];
  setValue: (id: string, address: number[], value: number[]) => void;
};

const Color = ({value, onChange}: {value: number[]; onChange: (v: number[]) => void}) => {
  const [h, s] = value;
  const hues = Array.from({length: 13}, (_, i) => css((i / 12) * 255, 255)).join(',');
  return (
    <div className="color">
      <span className="swatch" style={{background: css(h, s)}} />
      <input
        type="range" min={0} max={255} value={h} aria-label="Sắc màu"
        style={{background: `linear-gradient(90deg,${hues})`}}
        onChange={(e) => onChange([+e.target.value, s])}
      />
      <input
        type="range" min={0} max={255} value={s} aria-label="Độ đậm"
        style={{background: `linear-gradient(90deg,#fff,${css(h, 255)})`}}
        onChange={(e) => onChange([h, +e.target.value])}
      />
    </div>
  );
};

function Field({c, kb, values, setValue}: Props & {c: Control}) {
  const address = addressOf(c);
  const id = c.content[0] as string;
  const value = values[id];
  const set = (v: number[]) => setValue(id, address!, v);

  if (!address) return <span className="muted">{Array.isArray(c.content) ? id : c.content}</span>;
  if (c.type === 'button')
    return (
      <button type="button" onClick={() => void kb.proto.setCustom(address, [c.options?.[0] ?? 1])}>
        Thực hiện
      </button>
    );
  if (!value) return <span className="muted">Firmware không trả về giá trị này</span>;

  switch (c.type) {
    case 'range': {
      const [min, max] = c.options as [number, number];
      const v = decodeRange(value, max);
      return (
        <div className="range">
          <input
            type="range" min={min} max={max} value={v} aria-label={c.label}
            onChange={(e) => set(encodeRange(+e.target.value, max))}
          />
          <output>{v}</output>
        </div>
      );
    }
    case 'toggle':
      return (
        <input
          type="checkbox" role="switch" aria-label={c.label} checked={isToggled(c, value)}
          onChange={(e) => set(toggleBytes(c, e.target.checked))}
        />
      );
    case 'dropdown':
      return (
        <select aria-label={c.label} value={value[0]} onChange={(e) => set([+e.target.value])}>
          {dropdownOptions(c).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      );
    case 'color':
      return <Color value={value} onChange={set} />;
    case 'keycode':
      return (
        <CodeInput
          keycodes={kb.keycodes}
          value={(value[0] << 8) | value[1]}
          onSubmit={(b) => set([b >> 8, b & 0xff])}
        />
      );
    case 'label': {
      const end = value.indexOf(0);
      return <span>{new TextDecoder().decode(new Uint8Array(end < 0 ? value : value.slice(0, end)))}</span>;
    }
    default:
      return <span className="muted">Chưa hỗ trợ loại “{c.type}”</span>;
  }
}

function Nodes({nodes, ...rest}: Props & {nodes: (MenuNode | Control)[]}) {
  return nodes.map((n, i) => {
    if (!isShown(n.showIf, rest.values)) return null;
    if (isControl(n))
      return (
        <div className="row" key={i}>
          <span>{n.label}</span>
          <Field c={n} {...rest} />
        </div>
      );
    const inner = <Nodes key={i} nodes={n.content} {...rest} />;
    return n.label ? (
      <section className="group" key={i}>
        <h3>{n.label}</h3>
        {inner}
      </section>
    ) : (
      inner
    );
  });
}

export function MenuPane({
  menu,
  light,
  choices,
  ...props
}: Props & {menu: MenuNode; light?: Light; choices: number[]}) {
  return (
    <>
      {light && (
        <Board
          definition={props.kb.definition}
          choices={choices}
          label={() => ''}
          light={light}
          animateLight
          controls={<span className="muted">Bản 3D mô phỏng gần đúng màu và độ sáng.</span>}
        />
      )}
      <div className="pane narrow">
        <Nodes nodes={menu.content} {...props} />
      </div>
    </>
  );
}
