import type {Keyboard} from './keyboard';

/** Đọc liên tục phím nào đang được nhấn. Gọi `onChange` mỗi khi có thay đổi. */
export const watchMatrix = (
  kb: Keyboard,
  onChange: (down: boolean[], previous: boolean[]) => void,
  onError?: (e: Error) => void,
): (() => void) => {
  let alive = true;
  let last: boolean[] = [];
  const poll = async () => {
    while (alive) {
      if (!document.hidden) {
        try {
          const next = await kb.proto.matrixState(kb.definition.matrix, kb.protocol);
          if (alive && next.some((v, i) => v !== !!last[i])) {
            onChange(next, last);
            last = next;
          }
        } catch (e) {
          if (alive) onError?.(e as Error);
          return;
        }
      }
      await new Promise((r) => setTimeout(r, document.hidden ? 300 : 15));
    }
  };
  void poll();
  return () => {
    alive = false;
  };
};
