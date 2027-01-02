import { expect, it } from 'vitest';
import { botMatchFrom, botMatchUrl, localClock } from './bot-match';

it('alamat permainan dibaca kembali; isian yang salah ditolak', () => {
  const match = { level: 4, color: 'b', clock: '5+3' } as const;
  expect(botMatchFrom(new URL(botMatchUrl('normal', match), 'https://x.test').search)).toEqual(match);
  expect(botMatchFrom('')).toBeNull();
  expect(botMatchFrom('?bot=9')).toBeNull();
  expect(botMatchFrom('?bot=2&color=z&clock=99')).toEqual({ level: 2, color: 'w', clock: '10+5' });
});

it('jam berjalan untuk yang melangkah, bertambah saat giliran berpindah, dan berhenti di akhir', () => {
  let now = 0;
  const clock = localClock('5+3', () => now);
  clock.sync('w');
  now = 10_000;
  clock.sync('w'); // gambar ulang atau gerak tambahan: bukan pindah giliran
  expect(clock.left('w')).toBe(290_000);
  clock.sync('b');
  expect(clock.save()).toEqual({ w: 293_000, b: 300_000 });
  now = 400_000;
  expect(clock.left('b')).toBeLessThan(0);
  clock.sync(null);
  now = 500_000;
  expect([clock.running, clock.save()]).toEqual([null, { w: 293_000, b: 0 }]);
  clock.reset({ w: 1000, b: 2000 });
  clock.sync('b');
  now += 500;
  expect(clock.save()).toEqual({ w: 1000, b: 1500 });
});
