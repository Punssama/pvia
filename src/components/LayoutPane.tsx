import {layoutOptions, type Definition} from '../lib/definitions';

type Props = {definition: Definition; choices: number[]; onChange: (choices: number[]) => void};

export function LayoutOptions({definition, choices, onChange}: Props) {
  const options = layoutOptions(definition);
  const set = (i: number, v: number) => onChange(options.map((_, j) => (j === i ? v : (choices[j] ?? 0))));
  return options.map((o, i) => (
    <label className="row" key={i}>
      <span>{o.name}</span>
      {o.toggle ? (
        <input type="checkbox" role="switch" checked={!!choices[i]} onChange={(e) => set(i, +e.target.checked)} />
      ) : (
        <select value={choices[i] ?? 0} onChange={(e) => set(i, +e.target.value)}>
          {o.choices.map((c, j) => (
            <option key={j} value={j}>{c}</option>
          ))}
        </select>
      )}
    </label>
  ));
}
