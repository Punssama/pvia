import type {VIAKey} from '@the-via/reader';
import type {CSSProperties} from 'react';
import {visibleKeys, type Definition} from '../lib/definitions';

export type KeyboardViewProps = {
  definition: Definition;
  choices: number[];
  label: (key: VIAKey) => string;
  title?: (key: VIAKey) => string;
  className?: (key: VIAKey) => string;
  onSelect?: (key: VIAKey) => void;
};

const u = (n: number) => `calc(var(--u) * ${n})`;

export const keyId = (k: VIAKey) => (k.row >= 0 ? `${k.row},${k.col}` : `e${k.ei}`);

export function KeyboardView({definition, choices, label, title, className, onSelect}: KeyboardViewProps) {
  const {width, height} = definition.layouts;
  return (
    <div className="board-wrap">
      <div className="board" style={{'--w': width, '--h': height} as CSSProperties}>
        {visibleKeys(definition, choices)
          .filter((k) => !k.d)
          .map((k) => {
            const text = label(k);
            const lines = text.split('\n');
            const longest = Math.max(...lines.map((l) => l.length));
            const knob = k.ei !== undefined;
            const style: CSSProperties = {left: u(k.x), top: u(k.y), width: u(k.w), height: u(k.h)};
            if (k.r) {
              style.transform = `rotate(${k.r}deg)`;
              style.transformOrigin = `${u(k.rx - k.x)} ${u(k.ry - k.y)}`;
            }
            const second = k.w2 !== undefined || k.h2 !== undefined;
            return (
              <button
                key={keyId(k)}
                type="button"
                className={`key ${k.color} ${knob ? 'knob' : ''} ${className?.(k) ?? ''}`}
                style={style}
                title={title?.(k)}
                disabled={!onSelect}
                onClick={() => onSelect?.(k)}
              >
                {second && (
                  <span
                    className="cap extra"
                    style={{
                      left: u(k.x2 ?? 0),
                      top: u(k.y2 ?? 0),
                      width: `calc(var(--u) * ${k.w2 ?? k.w} - var(--gap))`,
                      height: `calc(var(--u) * ${k.h2 ?? k.h} - var(--gap))`,
                    }}
                  />
                )}
                <span className={`cap ${longest > 5 * k.w ? 'tiny' : longest > 2 ? 'small' : ''}`}>
                  {lines.map((l, i) => (
                    <span key={i}>{l}</span>
                  ))}
                </span>
              </button>
            );
          })}
      </div>
    </div>
  );
}
