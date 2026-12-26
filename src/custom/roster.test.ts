import { banLimit, bansFrom, DEFAULT_LINEUPS, lineupFrom, randomLineup, withoutBans } from './characters';
import { describe, expect, it } from 'vitest';
import { canPick, heroAt, heroOf, HEROES, lineupOf, QUEEN_SKILL, ROSTER, ROSTER_PAWNS, shownAs } from './characters';

const all = Object.values(ROSTER).flat();
const ids = [...all.map((c) => c.id), ...ROSTER_PAWNS.map((p) => p.evolution.id)];
const images = new Set(
  Object.keys(import.meta.glob('../assets/characters/*.{png,webp,jpg}')).map((file) => file.slice(file.lastIndexOf('/') + 1, file.lastIndexOf('.'))),
);

describe('roster anime', () => {
  it('30 Pion dan 10 karakter untuk tiap bidak lain', () => {
    expect(Object.fromEntries(Object.entries(ROSTER).map(([type, list]) => [type, list.length]))).toEqual({ p: 30, n: 10, b: 10, r: 10, q: 10, k: 10 });
  });

  it('id unik dan sesuai jenis bidaknya', () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const [type, list] of Object.entries(ROSTER)) for (const c of list) expect(c.piece).toBe(type);
  });

  it('setiap karakter dan wujud evolusi punya gambar', () => {
    expect(ids.filter((id) => !images.has(id))).toEqual([]);
  });

  it('tidak ada teks kosong', () => {
    const texts = JSON.stringify(all).match(/"[^"]*"/g) ?? [];
    expect(texts.filter((t) => t === '""')).toEqual([]);
  });

  it('tiap Ratu roster memakai salah satu jurus Ratu bawaan', () => {
    for (const q of ROSTER.q) expect(Object.keys(HEROES)).toContain(QUEEN_SKILL[q.id]);
    expect(heroOf('waktu')).toBe('waktu');
    expect(heroOf('subaru')).toBe('waktu');
  });

  it('pilihan hanya sah untuk jenis bidaknya', () => {
    expect(canPick('p', 'naruto')).toBe(true);
    expect(canPick('n', 'naruto')).toBe(false);
    expect(canPick('q', 'subaru')).toBe(true);
    // Karakter SVG lama sudah dihapus: tidak bisa dipilih lagi.
    expect(canPick('q', 'penyihir')).toBe(false);
    expect(canPick('k', '')).toBe(false);
  });

  it('Pion roster yang berevolusi tampil sebagai wujud evolusinya', () => {
    expect(shownAs('r', 'penyihir', 'saitama').image).toBe('saitama');
    expect(shownAs('p', 'penyihir', 'naruto', true).image).toBe('naruto_evo');
    // Tanpa pilihan (mis. lawan online): karakter anime pengganti.
    expect(shownAs('p', 'penyihir', '').image).toBe('naruto');
    expect(shownAs('q', 'waktu', 'waktu').image).toBe('subaru');
  });

  it('susunan per bidak: tiap Pion dan Benteng mendapat karakternya sendiri', () => {
    const lineup = { ...lineupOf({ p: '', n: '', b: '', r: '', q: 'subaru', k: 'lelouch' }), p: ['naruto', 'gon', '', '', '', '', '', 'deku'], r: ['saitama', 'goku'] };
    expect(heroAt(lineup, 'p', 'a2')).toBe('naruto');
    expect(heroAt(lineup, 'p', 'h7')).toBe('deku');
    expect(heroAt(lineup, 'r', 'h1')).toBe('goku');
    expect(heroAt(lineup, 'q', 'd1')).toBe('subaru');
  });
});

describe('susunan acak bot', () => {
  it('semua pilihan sah dan tidak kembar dalam satu jenis', () => {
    const lineup = randomLineup();
    expect(new Set(lineup.p).size).toBe(8);
    expect(lineupFrom(lineup, DEFAULT_LINEUPS.w)).toEqual(lineup);
  });
});

describe('ban list', () => {
  const types = Object.keys(ROSTER) as (keyof typeof ROSTER)[];
  const everyone = all.map((c) => c.id);

  it('membuang id asing dan kembar, dan menyisakan cukup karakter untuk satu tim', () => {
    expect(bansFrom(['naruto', 'naruto', 'xyz', 3, null])).toEqual(['naruto']);
    expect(bansFrom('naruto')).toEqual([]);
    const most = bansFrom(everyone);
    for (const type of types) expect(ROSTER[type].filter((c) => most.includes(c.id)).length).toBe(banLimit(type));
  });

  it('dengan ban list penuh, bot dan pemain tetap dapat susunan sah tanpa karakter terlarang', () => {
    const most = bansFrom(everyone);
    for (const lineup of [randomLineup(most), withoutBans(DEFAULT_LINEUPS.w, most), withoutBans(DEFAULT_LINEUPS.b, most)]) {
      expect(Object.values(lineup).flat().filter((id) => most.includes(id))).toEqual([]);
      expect(new Set(lineup.p).size).toBe(8);
      expect(lineupFrom(lineup, DEFAULT_LINEUPS.w)).toEqual(lineup);
    }
  });

  it('hanya mengganti karakter yang dilarang; bidak sejenis yang kembar tetap kembar', () => {
    const lineup = { ...DEFAULT_LINEUPS.w, p: Array<string>(8).fill('naruto') };
    const clean = withoutBans(lineup, ['naruto']);
    expect(new Set(clean.p).size).toBe(1);
    expect(clean.p[0]).not.toBe('naruto');
    expect({ ...clean, p: lineup.p }).toEqual(lineup);
  });
});
