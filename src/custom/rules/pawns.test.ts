import { describe, expect, it } from 'vitest';
import { lineupOf, ROSTER_PAWNS, type PieceType } from '../characters';
import { actionsFor, apply, legalActions, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';
import { chooseAction } from '../bot';
import { sheetOf } from './describe';
import { PAWN_RULES } from './pawns';

/** Papan berisi bidak tertentu, misalnya ['wk a1', 'wp e2 naruto', 'bn e4']. */
function setup(list: string[], extra: Partial<State> = {}): State {
  const state = newGame();
  state.pieces = list.map((item, id) => {
    const [code, square, hero] = item.split(' ');
    const piece: Piece = { id, color: code[0] as Color, type: code[1] as PieceType, square, home: square, shielded: false, frozen: false, revived: false };
    if (hero) piece.hero = hero;
    return piece;
  });
  state.energy = { w: 50, b: 50 };
  return Object.assign(state, extra);
}
const move = (from: string, to: string): Action => ({ kind: 'move', from, to });
/** Jurus spesial (Serangan 2 atau 3), dipilih langsung. */
const special = (tier: number, from: string, ...targets: string[]): Action => ({ kind: 'attack', from, targets, tier });
const moveWith = (tier: number, from: string, to: string): Action => ({ kind: 'move', from, to, tier });
const KINGS = ['wk a1', 'bk h8'];
/** Langkah Raja hitam bolak-balik supaya putih jalan lagi. */
const wait = (state: State) => apply(state, move(pieceAt(state, 'h8') ? 'h8' : 'h7', pieceAt(state, 'h8') ? 'h7' : 'h8'));
const at = (state: State, square: string) => pieceAt(state, square);

/** Gilirannya dilewatkan dengan langkah Raja yang aman. */
const idle = (state: State) => {
  const king = state.pieces.find((p) => p.color === state.turn && p.type === 'k')!.square;
  return apply(state, actionsFor(state, king).find((a) => a.kind === 'move')!);
};

describe('aturan Pion roster', () => {
  it('semua Pion roster punya aturan', () => {
    expect(ROSTER_PAWNS.filter((p) => !PAWN_RULES[p.id]).map((p) => p.id)).toEqual([]);
  });

  it('Serangan 1 otomatis gratis; Serangan 2 dan 3 dipilih sendiri dan berbayar', () => {
    let state = setup([...KINGS, 'wp b2 naruto', 'bp c3', 'bp d5', 'bp e6', 'bp e7', 'br d7', 'bb f8', 'wn b1']);
    state = apply(state, move('b2', 'c3'));
    expect(state.energy.w).toBe(50);
    expect(at(state, 'c3')?.tier ?? 0).toBe(0); // tidak ada urutan 1→2→3 lagi
    state = wait(state);
    state = apply(state, move('c3', 'c4'));
    state = wait(state);
    // Kage Bunshin (Serangan 2): panggil klon, 6 energi, Naruto tidak pindah.
    state = apply(state, { kind: 'attack', from: 'c4', targets: ['c4'], tier: 1 });
    expect(state.energy.w).toBe(50 - 6);
    expect(state.pieces.filter((p) => p.hero === 'naruto')).toHaveLength(2);
    state = wait(state);
    state = apply(state, move('c4', 'd5'));
    state = wait(state);
    state = apply(state, move('d5', 'd6'));
    state = wait(state);
    // Rasenshuriken (Serangan 3): tangkap Pion + 1 musuh di sebelahnya (Benteng paling berharga).
    state = apply(state, moveWith(2, 'd6', 'e7'));
    expect(at(state, 'e7')?.hero).toBe('naruto');
    expect(at(state, 'd7')).toBeUndefined();
    expect(at(state, 'f8')).toBeDefined();
  });

  it('energi kurang: tetap menangkap biasa tanpa efek dan tingkat tidak naik', () => {
    let state = setup([...KINGS, 'wp e4 naruto', 'bp f5', 'bp g6', 'wn b1'], { energy: { w: 0, b: 50 } });
    expect(() => apply(state, moveWith(1, 'e4', 'f5'))).toThrow(); // Serangan 2 butuh 2 energi
    state = apply(state, move('e4', 'f5'));
    expect(at(state, 'g6')?.color).toBe('b');
  });

  it('Tembak: Deku mengenai target 2 petak di depan tanpa pindah', () => {
    const state = apply(setup([...KINGS, 'wp e2 deku', 'bn e4']), special(1, 'e2', 'e4'));
    expect(at(state, 'e4')).toBeUndefined();
    expect(at(state, 'e2')?.hero).toBe('deku');
  });

  it('Gon tidak bisa ditangkap Pion dari serong', () => {
    const state = setup([...KINGS, 'wp d4', 'wr a5', 'bp e5 gon'], { turn: 'w' });
    expect(actionsFor(state, 'd4').some((a) => a.kind === 'move' && a.to === 'e5')).toBe(false);
    expect(actionsFor(state, 'a5').some((a) => a.kind === 'move' && a.to === 'e5')).toBe(true);
  });

  it('Deku bertukar posisi dengan Raja di sebelahnya, sekali', () => {
    let state = setup(['wk e1', 'bk e8', 'wp e2 deku'], { turn: 'w' });
    state = apply(state, move('e2', 'e1'));
    expect(at(state, 'e1')?.hero).toBe('deku');
    expect(at(state, 'e2')?.type).toBe('k');
    state = apply(state, move('e8', 'd8'));
    expect(actionsFor(state, 'e1').some((a) => a.kind === 'move' && a.to === 'e2')).toBe(false);
  });

  it('Bakar: korban mati setelah 2 giliran pemiliknya', () => {
    let state = setup([...KINGS, 'wp e2 natsu', 'bn e4']);
    state = apply(state, special(1, 'e2', 'e4'));
    expect(at(state, 'e4')?.burnLeft).toBe(2);
    state = apply(state, move('e4', 'g5'));
    expect(at(state, 'g5')?.burnLeft).toBe(1);
    state = apply(state, move('a1', 'a2'));
    state = apply(state, move('g5', 'f7'));
    expect(state.pieces.some((p) => p.type === 'n')).toBe(false);
  });

  it('Beku beberapa giliran: Rem membekukan target 2 giliran', () => {
    let state = setup([...KINGS, 'wp e2 rem', 'bn e4']);
    state = apply(state, special(1, 'e2', 'e4'));
    expect(actionsFor(state, 'e4')).toEqual([]);
    state = apply(state, move('h8', 'h7'));
    state = apply(state, move('a1', 'a2'));
    expect(actionsFor(state, 'e4')).toEqual([]);
    state = apply(state, move('h7', 'h8'));
    state = apply(state, move('a2', 'a1'));
    expect(actionsFor(state, 'e4').length).toBeGreaterThan(0);
  });

  it('Gerak lagi: Yuji (Black Flash) boleh gerak sekali lagi lalu giliran berpindah', () => {
    let state = setup([...KINGS, 'wp e4 yuji', 'bp f5']);
    state = apply(state, moveWith(1, 'e4', 'f5'));
    expect(state.turn).toBe('w');
    expect(legalActions(state).some((a) => a.kind === 'pass')).toBe(true);
    expect(legalActions(state).every((a) => a.from === 'f5')).toBe(true);
    state = apply(state, move('f5', 'f6'));
    expect(state.turn).toBe('b');
    expect(state.bonus).toBeUndefined();
  });

  it('evolusi di baris terakhir: Naruto jadi wujud Bijū (bukan Benteng)', () => {
    const state = apply(setup([...KINGS, 'wp e7 naruto']), move('e7', 'e8'));
    const naruto = at(state, 'e8')!;
    expect(naruto.type).toBe('p');
    expect(naruto.evolved).toBe(true);
    expect(naruto.promoted).toBe(true);
    // Seperti Ratu, maks 4 petak.
    const next = wait(state);
    expect(actionsFor(next, 'e8').some((a) => a.kind === 'move' && a.to === 'e4')).toBe(true);
  });

  it('evolusi lewat syarat khusus: Gon saat Killua gugur, lalu mati setelah 3 giliran', () => {
    let state = setup([...KINGS, 'wp e2 gon', 'wn b1 killua', 'bb d3'], { turn: 'b' });
    // Mengelak Killua sudah terpakai.
    state.pieces[3].used = { evade: 1 };
    state = apply(state, move('d3', 'b1'));
    expect(at(state, 'e2')?.evolved).toBe(true);
    for (let i = 0; i < 3; i++) {
      state = idle(state);
      expect(state.pieces.some((p) => p.hero === 'gon')).toBe(i < 2);
      state = idle(state);
    }
    expect(state.pieces.some((p) => p.hero === 'gon')).toBe(false);
  });

  it('Roda Air mendarat di belakang target, atau di petak target kalau terhalang', () => {
    const roll = (extra: string[]) => apply(setup([...KINGS, 'wp e3 tanjiro', 'bp f4', ...extra]), moveWith(1, 'e3', 'f4'));
    expect(at(roll([]), 'g5')?.hero).toBe('tanjiro');
    expect(at(roll(['bp g5']), 'f4')?.hero).toBe('tanjiro');
  });

  it('Beast Cannon Gohan meledak 3×3 di sekitar target', () => {
    const start = setup([...KINGS, 'wp a2 gohan', 'bp a5', 'bp b5', 'bp b6', 'bp a8']);
    start.pieces[2]!.evolved = true;
    const state = apply(start, { kind: 'attack', from: 'a2', targets: ['a5'], tier: 2 });
    expect(['a5', 'b5', 'b6'].map((sq) => at(state, sq))).toEqual([undefined, undefined, undefined]);
    expect(at(state, 'a8')).toBeDefined();
  });

  it('Bankai Ichigo melesat menebas semua musuh di jalurnya', () => {
    const state = apply(setup([...KINGS, 'wp a2 ichigo', 'bp b3', 'bp c4', 'bp d5']), { kind: 'attack', from: 'a2', targets: ['d5'], tier: 2 });
    expect(at(state, 'd5')?.hero).toBe('ichigo');
    expect(['b3', 'c4'].map((sq) => at(state, sq))).toEqual([undefined, undefined]);
  });

  it('Raja tidak ikut mati karena efek tambahan', () => {
    let state = setup(['wk a1', 'wp e4 naruto', 'bp f5', 'bk g5']);
    state = apply(state, moveWith(2, 'e4', 'f5'));
    expect(state.pieces.some((p) => p.type === 'k' && p.color === 'b')).toBe(true); // terpental, tidak mati
    expect(state.winner).toBeNull();
  });

  it('Horizontal Square Kirito hanya menangkap target lalu boleh bergerak lagi', () => {
    const state = apply(setup([...KINGS, 'wp d4 kirito', 'bp e5', 'bp f6']), moveWith(1, 'd4', 'e5'));
    expect(at(state, 'f6')).toBeDefined();
    expect(state.turn).toBe('w');
    expect(state.bonus?.ids).toHaveLength(1);
  });

  it('Raungan Naga Natsu membakar maks 2 musuh di sebelah target', () => {
    const start = setup([...KINGS, 'wp e2 natsu', 'bp e5', 'bp d5', 'bp f5', 'bp d6']);
    at(start, 'e2')!.evolved = true;
    const state = apply(start, special(1, 'e2', 'e5'));
    expect(at(state, 'e5')).toBeUndefined();
    expect(state.pieces.filter((p) => p.burnLeft)).toHaveLength(2);
  });

  it('Sogeking Snipe Usopp membakar semua musuh di sebelah target', () => {
    const start = setup([...KINGS, 'wp e2 usopp', 'bp e5', 'bp d5', 'bp f5', 'bp d6']);
    at(start, 'e2')!.evolved = true;
    const state = apply(start, special(2, 'e2', 'e5'));
    expect(at(state, 'e5')).toBeUndefined();
    expect(state.pieces.filter((p) => p.burnLeft)).toHaveLength(3);
  });

  it('Howitzer Impact Bakugo memberi gerak 1 petak maju atau mundur', () => {
    const start = setup([...KINGS, 'wp d4 bakugo', 'bp e5']);
    const state = apply(start, moveWith(2, 'd4', 'e5'));
    expect(state.turn).toBe('w');
    expect(actionsFor(state, 'e5').flatMap((a) => (a.kind === 'move' ? [a.to] : [])).sort()).toEqual(['e4', 'e6']);
  });

  it('Amukan Chopper mendorong musuh di sebelah target', () => {
    const start = setup([...KINGS, 'wp d4 chopper', 'bp e5', 'bp f5']);
    at(start, 'd4')!.evolved = true;
    const state = apply(start, moveWith(2, 'd4', 'e5'));
    expect(at(state, 'g5')?.color).toBe('b');
    expect(at(state, 'e5')?.frozen).toBe(true);
  });

  it('Zephyr Yuno mematikan target dan membekukan musuh lain di diagonal', () => {
    const start = setup(['wk a1', 'bk h1', 'wp b2 yuno', 'bp d4', 'bp f6']); // Raja di luar diagonal
    at(start, 'b2')!.evolved = true;
    const state = apply(start, special(2, 'b2', 'd4'));
    expect(at(state, 'd4')).toBeUndefined();
    expect(at(state, 'f6')?.frozen).toBe(true);
  });

  it('Kue Sus Mash memberi Perisai ke Mash dan sekutu', () => {
    const start = setup([...KINGS, 'wp d4 mash', 'wp c4']);
    at(start, 'd4')!.evolved = true;
    const state = apply(start, special(2, 'd4', 'd4'));
    expect(at(state, 'd4')?.shielded).toBe(true);
    expect(at(state, 'c4')?.shielded).toBe(true);
  });

  it('Pembunuhan Sempurna Yor memberi satu gerak lagi', () => {
    const start = setup([...KINGS, 'wp d4 yor', 'bp e6']);
    at(start, 'd4')!.evolved = true;
    const state = apply(start, special(2, 'd4', 'e6'));
    expect(state.turn).toBe('w');
    expect(state.bonus?.ids).toHaveLength(1);
  });

  it('Gunting Gon maju ke petak target dan menangkap yang tepat di belakangnya', () => {
    const state = apply(setup([...KINGS, 'wp e2 gon', 'bp e4', 'bp e5']), { kind: 'attack', from: 'e2', targets: ['e4'], tier: 1 });
    expect(at(state, 'e4')?.hero).toBe('gon');
    expect(at(state, 'e5')).toBeUndefined();
  });

  it('Six-Fold Zenitsu menangkap semua musuh di jalurnya', () => {
    let state = setup([...KINGS, 'wp e2 zenitsu', 'bp e3', 'bp e4', 'bp e5']);
    state = apply(state, { kind: 'attack', from: 'e2', targets: ['e5'], tier: 2 });
    expect(state.pieces.filter((p) => p.color === 'b' && p.type === 'p')).toEqual([]);
  });

  it('Denji bangkit sekali lalu berevolusi', () => {
    let state = setup(['wk a1', 'bk g8', 'wp e4 denji', 'bp d5'], { turn: 'b' });
    state.fallenPawns.b = 1;
    state = apply(state, move('d5', 'e4'));
    const denji = state.pieces.find((p) => p.hero === 'denji')!;
    expect(denji.revived).toBe(true);
    expect(denji.evolved).toBe(true);
  });

  it('Korban Pedang Merah (Tanjiro) tidak bisa bangkit', () => {
    let state = setup([...KINGS, 'wp e4 tanjiro', 'bp e5 denji']);
    Object.assign(state.pieces[2], { evolved: true, tier: 1 });
    state = apply(state, move('e4', 'e5'));
    expect(state.pieces.some((p) => p.hero === 'denji')).toBe(false);
  });

  it('permainan acak dengan Pion roster selalu sah sampai selesai', () => {
    const ids = ROSTER_PAWNS.map((p) => p.id);
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let game = 0; game < 12; game++) {
      const lineup = (shift: number) => ({ ...lineupOf({ p: '', n: '', b: '', r: '', q: 'penyihir', k: '' }), p: ids.slice(0, 8).map((_, i) => ids[(game * 8 + i + shift) % ids.length]) });
      let state = newGame({ w: 'penyihir', b: 'bangkit' }, { w: lineup(0), b: lineup(15) });
      state.energy = { w: 25, b: 25 };
      while (!state.winner) {
        const actions = legalActions(state);
        expect(actions.length).toBeGreaterThan(0);
        // Utamakan serangan supaya efek roster sering teruji.
        const attacks = actions.filter((a) => a.kind === 'attack');
        const pool = attacks.length && rand() < 0.5 ? attacks : actions;
        state = apply(state, pool[Math.floor(rand() * pool.length)]);
      }
    }
  }, 30000);
});

describe('teks kartu dari aturan', () => {
  it('setiap Pion dan evolusinya punya teks lengkap', () => {
    for (const { id } of ROSTER_PAWNS) {
      for (const evolved of [false, true]) {
        const sheet = sheetOf(id, evolved)!;
        const text = JSON.stringify(sheet);
        expect(text).not.toMatch(/undefined|NaN|\[object/);
        expect(sheet.attacks.every((a) => a.name && a.text)).toBe(true);
      }
    }
  });
});

describe('bot dengan Pion roster', () => {
  it('bot memilih aksi sah, termasuk serangan dan gerak tambahan', () => {
    const level = { id: 0, name: 'tes', depth: 2, quiet: 2, random: 0, maxMs: 40 };
    let seed = 3;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ids = ROSTER_PAWNS.map((p) => p.id);
    const lineup = (from: number) => ({ ...lineupOf({ p: '', n: '', b: '', r: '', q: 'penyihir', k: '' }), p: ids.slice(from, from + 8) });
    let state = newGame({ w: 'penyihir', b: 'waktu' }, { w: lineup(0), b: lineup(8) });
    const kinds = new Set<string>();
    for (let i = 0; i < 80 && !state.winner; i++) {
      const action = chooseAction(state, level, rng);
      kinds.add(action.kind);
      state = apply(state, action);
    }
    expect(kinds.has('move')).toBe(true);
  });
});

describe('jurus 1 Pion', () => {
  it('selalu tangkapan polos, dan wujud evolusinya bergerak seperti Ratu', () => {
    for (const [id, rule] of Object.entries(PAWN_RULES)) {
      expect([id, rule.attacks[0]]).toEqual([id, { hit: { kind: 'capture' }, effects: undefined }]);
      expect([id, rule.evolution.attacks[0]]).toEqual([id, { hit: { kind: 'capture' } }]);
      expect(rule.evolution.move).toHaveLength(1);
      expect([id, rule.evolution.move[0]!.dirs.length, rule.evolution.move[0]!.range]).toEqual([id, 8, 7]);
    }
  });
});
