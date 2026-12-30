import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {parseDefinition} from '../src/lib/definitions';
import {Keycodes} from '../src/lib/keycodes';

const json = readFileSync(new URL('./fixtures/cidoo-qk75.json', import.meta.url), 'utf8');
const keycodes = new Keycodes(parseDefinition(json).definition, 12, undefined, {layers: 4, macros: 16});

// Duyệt đủ 65.536 giá trị nên chạy lâu, để riêng file cho song song với phần còn lại
it('mọi giá trị 16 bit đổi sang chữ rồi đổi lại đều giữ nguyên', {timeout: 30_000}, () => {
  const wrong: string[] = [];
  for (let b = 0; b <= 0xffff; b++) {
    const code = keycodes.toCode(b);
    const back = keycodes.toByte(code);
    if (back !== b) wrong.push(`0x${b.toString(16)} ${code} ${back}`);
  }
  expect(wrong.slice(0, 20)).toEqual([]);
});
