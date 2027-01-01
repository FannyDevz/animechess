import { expect, test } from 'vitest';
import { checkPath } from './check-path';

test('jalur skak hanya petak di antara penyerang dan Raja', () => {
  expect(checkPath(['e8'], 'e5')).toEqual(['e7', 'e6']);
  expect(checkPath(['h4'], 'e1')).toEqual(['g3', 'f2']);
  expect(checkPath(['f3', 'e2'], 'e1')).toEqual([]); // Kuda melompat, penyerang menempel
});
