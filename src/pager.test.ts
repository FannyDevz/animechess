import { expect, it } from 'vitest';
import { today } from './other';
import { clampPage, paged, turnPage } from './pager';

it('halaman: isi, batas, dan daftar yang memendek', () => {
  const list = Array.from({ length: 23 }, (_, i) => i);
  expect(paged('a', list, 10).items).toHaveLength(10);
  turnPage('a:2');
  expect(paged('a', list, 10)).toMatchObject({ first: 20, items: [20, 21, 22] });
  expect(paged('a', list.slice(0, 5), 10)).toMatchObject({ first: 0, nav: '' });
  expect(paged('kosong', [], 10)).toMatchObject({ items: [], nav: '' });
  expect(clampPage(9, 20, 10)).toBe(1);
});

it('popup harian memakai tanggal setempat', () => {
  expect(today(new Date(2027, 0, 2, 23, 59))).toBe('2027-01-02');
  expect(today(new Date(2027, 0, 3, 0, 1))).toBe('2027-01-03');
});
