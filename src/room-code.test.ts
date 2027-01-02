import { expect, it } from 'vitest';
import { joinRoute, makeCode } from './room-code';

it('kode room membawa modenya; link tempelan dan ketikan longgar diterima', () => {
  for (const mode of ['normal', 'custom'] as const) {
    const code = makeCode(mode);
    expect(joinRoute(` ${code.toUpperCase().slice(0, 3)}-${code.slice(3)} `)).toBe(`join/${code}/${mode}`);
  }
  expect(joinRoute('https://contoh.test/?lobby=ab12cd34&mode=custom')).toBe('join/ab12cd34/custom');
  for (const wrong of ['', 'abc', 'x234567', 'https://contoh.test/', 'a23456/custom']) expect(joinRoute(wrong)).toBeNull();
});
