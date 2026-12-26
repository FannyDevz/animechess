// Papan uji pasif untuk katalog: menyusun posisi kecil, lalu mencari aksi sungguhan yang membuat pasif itu bekerja.
import { ROSTER, type PieceType } from './characters';
import { actionsFor, apply, hasPassive, newGame, type Action, type Color, type Piece, type State } from './engine';
import { PASSIVE_FX } from './fx/passives';

const HOME = 'd4';
type Setup = [Color, PieceType, string, string?][];

/** Pasif yang punya momen untuk diputar; sisanya selalu aktif. */
export const playable = (hero: string) => hero === 'subaru' || !!PASSIVE_FX[hero];

function position(type: PieceType, hero: string, turn: Color, ply: number, extra: Setup): State {
  const state = newGame();
  const list: Setup = [
    ...(type === 'k' ? [] : [['w', 'k', 'a1']] as Setup), ['b', 'k', 'h7'], ['w', type, HOME, hero],
    // Sekutu di sebelahnya dan selompat Kuda darinya, masing-masing bisa dimakan musuh (tumbal, duka, balas dendam).
    hero === 'vegeta' ? ['w', 'r', 'e4', 'goku'] : ['w', 'p', 'e4'], ['w', 'p', 'c6'], ['b', 'r', 'e8'], ['b', 'r', 'c8'],
    ...extra,
  ];
  state.pieces = list.map(([color, kind, square, id], i): Piece => ({ id: i, color, type: kind, square, home: square, ...(id ? { hero: id } : {}), shielded: false, frozen: false, revived: false }));
  const me = state.pieces.find((p) => p.square === HOME)!;
  if (type === 'p') Object.assign(me, { evolved: true, promoted: true, evolvedPly: ply - 10 }); // batas waktunya habis di giliran ini
  if (hasPassive(me, 'medic')) me.used = { medic: 4 };
  const victim = state.pieces.find((p) => p.square === 'd5');
  if (victim) Object.assign(victim, { frozen: true, freezeLeft: 2, iced: 1 }); // sudah satu giliran membeku di sebelah Rukia
  state.fallen = [{ id: 90, color: 'w', type: 'n', square: 'b1', home: 'b1', hero: 'levi', shielded: false, frozen: false, revived: false }];
  state.fallenPawns = { w: 2, b: 2 };
  return Object.assign(state, { turn, ply, energy: { w: 50, b: 50 } });
}

/** Semua posisi yang dicoba, dari yang paling sederhana. */
function* positions(type: PieceType, hero: string): Generator<State> {
  if (hero === 'rukia') yield position(type, hero, 'b', 41, [['b', 'p', 'd5']]);
  yield position(type, hero, 'b', 41, [['b', 'r', 'd8']]);
  yield position(type, hero, 'b', 41, [['b', 'r', 'd8', 'vegeta']]); // tembakan jarak jauh
  // Ply berbeda memberi lemparan dadu yang berbeda (Yumeko).
  for (let ply = 40; ply < (hero === 'yumeko' ? 100 : 41); ply += 2) yield position(type, hero, 'w', ply, []);
  // Kebal: Subaru dulu, karena beberapa karakter hanya terpicu olehnya dan mencari sampai ke sana butuh sedetik.
  yield position(type, hero, 'b', 41, [['b', 'q', 'd6', 'subaru']]);
  for (const kind of ['b', 'r', 'q', 'n'] as const) for (const { id } of ROSTER[kind]) for (const square of ['d6', 'e5', 'd8', 'e6']) {
    if (id !== hero) yield position(type, hero, 'b', 41, [['b', kind, square, id]]);
  }
}

/** Posisi dan aksi yang membuat pasif `hero` bekerja, atau null kalau tidak ada momennya. */
export function passiveDemo(type: PieceType, hero: string): { before: State; action: Action; after: State } | null {
  if (!playable(hero)) return null;
  for (const before of positions(type, hero)) {
    const near = (a: Action) => (a.from === HOME || (a.kind === 'move' ? a.to === HOME : a.kind !== 'pass' && a.targets.includes(HOME)) ? 0 : 1);
    const actions = before.pieces.filter((p) => p.color === before.turn).flatMap((p) => actionsFor(before, p.square)).sort((a, b) => near(a) - near(b));
    for (const action of actions) {
      const after = apply(before, action);
      if (after.procs?.some((p) => p.hero === hero)) return { before, action, after };
    }
  }
  return null;
}
