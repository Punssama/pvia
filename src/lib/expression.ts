/**
 * Biểu thức `showIf` trong file định nghĩa, ví dụ
 *   {id_effect} != 0 && ({id_mode.1} == 2 || {id_x} > 3)
 * Tự phân tích thay vì eval, vì file do người dùng tải lên.
 */
export type Values = Record<string, number[] | undefined>;

const TOKEN = /\s*(\{[^}]+\}|\d+|\|\||&&|==|!=|<=|>=|[<>!()+\-*/%&|])/y;

const LEVELS: Record<string, (a: number, b: number) => number>[] = [
  {'||': (a, b) => +(!!a || !!b)},
  {'&&': (a, b) => +(!!a && !!b)},
  {'|': (a, b) => a | b},
  {'&': (a, b) => a & b},
  {'==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b)},
  {
    '<': (a, b) => +(a < b),
    '<=': (a, b) => +(a <= b),
    '>': (a, b) => +(a > b),
    '>=': (a, b) => +(a >= b),
  },
  {'+': (a, b) => a + b, '-': (a, b) => a - b},
  {'*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b},
];

export const evaluate = (source: string, values: Values): number => {
  const tokens: string[] = [];
  const text = source.trim();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(text);
    if (!m) throw new Error(`Biểu thức showIf không hợp lệ tại vị trí ${at}: ${source}`);
    tokens.push(m[1]);
  }
  let pos = 0;

  const atom = (): number => {
    const t = tokens[pos++];
    if (t === '!') return +!atom();
    if (t === '(') {
      const v = level(0);
      if (tokens[pos++] !== ')') throw new Error(`Thiếu dấu ) trong showIf: ${source}`);
      return v;
    }
    if (t?.[0] === '{') {
      const [, id, index] = t.match(/^\{\s*(.+?)(?:\.(\d+))?\s*\}$/)!;
      return values[id]?.[+(index ?? 0)] ?? 0;
    }
    if (t !== undefined && /^\d+$/.test(t)) return +t;
    throw new Error(`Biểu thức showIf không hợp lệ: ${source}`);
  };

  const level = (n: number): number => {
    if (n === LEVELS.length) return atom();
    let left = level(n + 1);
    while (tokens[pos] in LEVELS[n]) {
      const op = LEVELS[n][tokens[pos++]];
      left = op(left, level(n + 1));
    }
    return left;
  };

  const result = level(0);
  if (pos !== tokens.length) throw new Error(`Biểu thức showIf không hợp lệ: ${source}`);
  return result;
};

/** Biểu thức hỏng thì vẫn hiện mục đó, còn hơn giấu mất chức năng. */
export const isShown = (showIf: string | undefined, values: Values): boolean => {
  if (!showIf) return true;
  try {
    return !!evaluate(showIf, values);
  } catch {
    return true;
  }
};
