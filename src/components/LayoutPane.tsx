import {Switch} from './Switch';
import {layoutOptions, type Definition} from '../lib/definitions';

type Props = {definition: Definition; choices: number[]; onChange: (choices: number[]) => void};

export function LayoutOptions({definition, choices, onChange}: Props) {
  const options = layoutOptions(definition);
  const set = (i: number, v: number) => onChange(options.map((_, j) => (j === i ? v : (choices[j] ?? 0))));
  return options.map((o, i) => (
    <div className="row" key={i}>
      <span>{o.name}</span>
      {o.toggle ? (
        <Switch label={o.name} checked={!!choices[i]} onChange={(on) => set(i, +on)} />
      ) : (
        <select aria-label={o.name} value={choices[i] ?? 0} onChange={(e) => set(i, +e.target.value)}>
          {o.choices.map((c, j) => (
            <option key={j} value={j}>{c}</option>
          ))}
        </select>
      )}
    </div>
  ));
}
