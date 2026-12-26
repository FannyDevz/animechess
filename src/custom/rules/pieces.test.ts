import { describe, expect, it } from 'vitest';
import { lineupOf, ROSTER, type PieceType } from '../characters';
import { actionsFor, apply, attackOptions, confusedMove, legalActions, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';
import { sheetOf } from './describe';
import { PIECE_RULES } from './pieces';

/** Papan berisi bidak tertentu, misalnya ['wk a1', 'wn d4 levi', 'bp e6']. */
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
const KINGS = ['wk a1', 'bk h8'];
const wait = (state: State) => {
  const king = state.pieces.find((p) => p.color === 'b' && p.type === 'k')!.square;
  return apply(state, move(king, king[0]! + (king[1] === '8' ? '7' : '8')));
};
const at = (state: State, square: string) => pieceAt(state, square);
const moves = (state: State, from: string) => actionsFor(state, from).filter((a) => a.kind === 'move').map((a) => (a as { to: string }).to);
const IDS = { n: ROSTER.n.map((c) => c.id), b: ROSTER.b.map((c) => c.id), r: ROSTER.r.map((c) => c.id), q: ROSTER.q.map((c) => c.id) };

/** Gilirannya dilewatkan dengan langkah Raja yang aman. */
const idle = (state: State) => {
  const king = state.pieces.find((p) => p.color === state.turn && p.type === 'k')!.square;
  return apply(state, actionsFor(state, king).find((a) => a.kind === 'move')!);
};

describe('Venuzdonoa Anos', () => {
  it('bisa menghapus Pasif musuh tanpa membunuhnya', () => {
    const state = setup(['wk a1', 'bk h7', 'wq d1 anos', 'bn d4 levi']);
    state.energy.w = 50;
    const next = apply(state, { kind: 'attack', from: 'd1', targets: ['d4', 'strip'], tier: 2 });
    expect(at(next, 'd4')?.stripped).toBe(true);
    expect(actionsFor(state, 'd1')).toContainEqual({ kind: 'attack', from: 'd1', targets: ['d4'], tier: 2 });
  });

  it('tembakannya menembus 2 bidak lagi di belakang target', () => {
    const state = setup(['wk a1', 'bk h7', 'wq d1 anos', 'bp d3', 'bp d4', 'bp d5', 'bp d6']);
    state.energy.w = 50;
    const next = apply(state, { kind: 'attack', from: 'd1', targets: ['d3'], tier: 2 });
    expect(['d3', 'd4', 'd5', 'd6'].map((s) => !!at(next, s))).toEqual([false, false, false, true]);
    expect(next.energy.w).toBeLessThanOrEqual(40 + 1);
  });
});

describe('Armor Nakagami Erza', () => {
  it('menembus sampai 3 petak di belakang target, tidak lebih', () => {
    const state = setup(['wk a1', 'bk h7', 'wq d1 erza', 'bp d3', 'bp d4', 'bp d5', 'bp d6', 'bp d7']);
    state.energy.w = 50;
    const next = apply(state, { kind: 'move', from: 'd1', to: 'd3', tier: 2 });
    expect(['d4', 'd5', 'd6', 'd7'].map((s) => !!at(next, s))).toEqual([false, false, false, true]);
  });
});

describe('aturan Kuda, Gajah, Benteng roster', () => {
  it('semua Kuda, Gajah, dan Benteng roster punya aturan dan teks kartu lengkap', () => {
    const ids = [...IDS.n, ...IDS.b, ...IDS.r, ...IDS.q];
    expect(ids.filter((id) => !PIECE_RULES[id])).toEqual([]);
    for (const id of ids) {
      const sheet = sheetOf(id, false)!;
      expect(JSON.stringify(sheet)).not.toMatch(/undefined|NaN|\[object/);
      expect(sheet.attacks).toHaveLength(3);
      expect(sheet.attacks.every((a) => a.name && a.text)).toBe(true);
    }
  });

  it('jurus 1 Levi tangkapan biasa: giliran langsung pindah', () => {
    let state = setup([...KINGS, 'wn d4 levi', 'bp e6']);
    state = apply(state, move('d4', 'e6'));
    expect(state.turn).toBe('b');
    expect(state.bonus).toBeFalsy();
  });

  it('cambuk Subaru menarik musuh ke depannya tanpa membunuh', () => {
    const state = setup([...KINGS, 'wq d2 subaru', 'bn d5']);
    state.energy.w = 50;
    const pull = apply(state, special(1, 'd2', 'd5'));
    expect(at(pull, 'd3')?.type).toBe('n');
    expect(at(pull, 'd2')?.hero).toBe('subaru');
  });

  it('Shamak membuat musuh di sekitarnya Bingung 2 giliran: geraknya nyasar', () => {
    let state = setup(['wk b1', 'bk g8', 'wq d2 subaru', 'bn d4']);
    state.energy.w = 50;
    state = apply(state, special(2, 'd2', 'd2'));
    expect(at(state, 'd4')?.confused).toBe(2);
    const chosen = move('d4', 'e6');
    const real = confusedMove(state, chosen) as { to: string };
    expect(real.to).not.toBe('e6');
    state = apply(state, chosen);
    expect(at(state, real.to)?.type).toBe('n');
    expect(at(state, real.to)?.confused).toBe(1);
  });

  it('Susanoo Madara membunuh sasaran tanpa bergerak, musuh di sekitarnya mundur menjauhi sasaran', () => {
    const state = setup([...KINGS, 'wq d2 madara', 'bn d5', 'bp c5', 'bp e4']);
    state.energy.w = 50;
    const next = apply(state, special(1, 'd2', 'd5'));
    expect(at(next, 'd2')?.hero).toBe('madara');
    expect(at(next, 'd5')).toBeUndefined();
    expect(at(next, 'b5')?.type).toBe('p');
    expect(at(next, 'f3')?.type).toBe('p');
  });

  it('Boulder Smash Eren menangkap sasaran, musuh di sekitarnya terpental menjauh', () => {
    const state = setup([...KINGS, 'wr d2 eren', 'bn d5', 'bp c5', 'bp e4']);
    state.energy.w = 50;
    const next = apply(state, { kind: 'move', from: 'd2', to: 'd5', tier: 1 });
    expect(at(next, 'd5')?.hero).toBe('eren');
    expect(at(next, 'b5')?.type).toBe('p');
    expect(at(next, 'f3')?.type).toBe('p');
  });

  it('Night Guy membuat Guy cacat: tetap hidup dan bergerak, tidak bisa menyerang lagi', () => {
    let state = setup([...KINGS, 'wr d1 guy', 'bn d4', 'bp g1']);
    state.energy.w = 50;
    state = apply(state, special(2, 'd1', 'd4'));
    expect(at(state, 'd1')?.disarmed).toBe(true);
    state = wait(state);
    expect(moves(state, 'd1')).toContain('d4');
    expect(actionsFor(state, 'd1').map((a) => (a as { to?: string }).to)).not.toContain('g1');
    expect(actionsFor(state, 'd1').some((a) => a.kind === 'attack')).toBe(false);
  });

  it('Kabur Megumin: selama 2 giliran, serangan luput dan ia lari ke petak diagonal', () => {
    let state = setup([...KINGS, 'wb c1 megumin', 'br c5']);
    state = apply(state, special(1, 'c1', 'c1'));
    expect(at(state, 'c1')?.escapeLeft).toBe(2);
    state = apply(state, move('c5', 'c1'));
    expect(at(state, 'c5')?.type).toBe('r');
    const fled = state.pieces.find((p) => p.hero === 'megumin')!;
    expect(fled.square).not.toBe('c1');
    expect(Math.abs(fled.square.charCodeAt(0) - 99)).toBe(Number(fled.square[1]) - 1);
  });

  it('Peniru Kakashi meminjam jurus Gajah musuh pilihan untuk 1× pakai', () => {
    let state = setup([...KINGS, 'wb c1 kakashi', 'bb c5 megumin', 'bb f4 mustang']);
    state = apply(state, special(2, 'c1', 'c5'));
    expect(state.energy.w).toBe(49); // Copy: 1 energi
    expect(at(state, 'c1')?.copied?.hero).toBe('megumin');
    expect(at(state, 'c5')?.hero).toBe('megumin');
    state = wait(state);
    const before = state.energy.w;
    const cost = attackOptions(state, at(state, 'c1')!)[1].cost;
    state = apply(state, special(1, 'c1', 'c1'));
    expect(state.energy.w).toBe(before - cost); // ditambah energi jurus pinjaman
    expect(at(state, 'c1')?.escapeLeft).toBe(2);
    expect(at(state, 'c1')?.copied).toBeUndefined();
  });

  it('Saitama tidak mau menangkap Pion, tapi menangkap Kuda', () => {
    const state = setup([...KINGS, 'wr e1 saitama', 'bp e4', 'bn c1']);
    expect(moves(state, 'e1')).not.toContain('e4');
    expect(moves(state, 'e1')).toContain('c1');
  });

  it('Explosion Megumin mengenai sekutu juga, lalu Megumin Beku dan harus menunggu', () => {
    let state = setup([...KINGS, 'wb c1 megumin', 'wp d3', 'bn e3', 'bp e2']);
    state = apply(state, special(2, 'c1', 'd2'));
    expect(at(state, 'd3')).toBeUndefined();
    expect(at(state, 'e3')).toBeUndefined();
    expect(at(state, 'e2')).toBeUndefined();
    expect(at(state, 'c1')?.frozen).toBe(true);
  });

  it('Tatsumaki kebal Tembak', () => {
    const state = setup([...KINGS, 'wb c1 tatsumaki', 'br c5 vegeta']);
    expect(actionsFor({ ...state, turn: 'b' }, 'c5').some((a) => a.kind === 'attack' && a.targets[0] === 'c1')).toBe(false);
  });

  it('Escanor bergerak seperti Benteng standar: sejauh mungkin, tanpa siang/malam', () => {
    let state = setup([...KINGS, 'wr a3 escanor']);
    expect(moves(state, 'a3')).toContain('a8');
    state = wait(apply(state, move('a3', 'b3')));
    expect(moves(state, 'b3')).toContain('b8');
    expect(moves(state, 'b3')).toContain('h3');
  });

  it('Goku, All Might, Sasuke, Zoro, dan Naruto hanya bergerak seperti catur biasa', () => {
    const kings = ['wk b1', 'bk g8', 'wp g5'];
    for (const [piece, normal] of [['wr a3 goku', 'saitama'], ['wr a3 allmight', 'saitama'], ['wq d4 sasuke', 'madara'], ['wn d4 zoro', 'mikasa'], ['wp d4 naruto', 'yuji']] as const) {
      const [code, square] = piece.split(' ');
      expect(moves(setup([...kings, piece]), square!).sort()).toEqual(moves(setup([...kings, `${code} ${square} ${normal}`]), square!).sort());
    }
  });

  it('gerak dari pasif tetap ada: Emperor Time Kurapika lalu harus menunggu, Bayangan Megumi sekali saja', () => {
    let state = setup(['wk b1', 'bk g8', 'wb a3 kurapika', 'wp g5 megumi']);
    expect(moves(state, 'a3')).toContain('a6');
    expect(moves(state, 'g5')).toContain('a4');
    state = wait(apply(state, move('a3', 'a6')));
    expect(moves(state, 'a6')).not.toContain('a4');
    state = wait(apply(state, move('g5', 'a5')));
    expect(moves(state, 'a5')).toEqual([]);
  });

  it('Mikasa membalas penyerang sekutu sejauh lompatan Kuda', () => {
    let state = setup([...KINGS, 'wn d4 mikasa', 'wp e6', 'br e8'], { turn: 'b' });
    state = apply(state, move('e8', 'e6'));
    expect(at(state, 'e6')).toBeUndefined();
    expect(state.pieces.some((p) => p.color === 'b' && p.type === 'r')).toBe(false);
  });

  it('Judgment Chain Kurapika membuat target tidak bisa menangkap', () => {
    let state = setup([...KINGS, 'wb c1 kurapika', 'bn e3', 'wp d1']);
    state = apply(state, special(2, 'c1', 'e3'));
    expect(at(state, 'e3')?.disarmed).toBe(true);
    expect(moves(state, 'e3')).not.toContain('d1');
  });

  it('Ratu roster memakai aturannya sendiri, bukan jurus Ratu bawaan', () => {
    const state = setup([...KINGS, 'wq d4 luffy', 'bn d8']);
    // Karet: melar 5 petak lurus untuk menangkap.
    expect(actionsFor(state, 'd4').some((a) => a.kind === 'move' && a.to === 'd8')).toBe(true);
    expect(actionsFor(state, 'd4').some((a) => a.kind === 'skill')).toBe(false);
  });

  it('Return by Death: langkah pembunuh Subaru dibatalkan dan lawan memilih lagi', () => {
    let state = setup(['wk b1', 'bk g8', 'wq d4 subaru', 'br d8'], { turn: 'b' });
    state = apply(state, move('d8', 'd4'));
    expect(state.turn).toBe('b');
    // Animasi Return by Death (fx.ts) dipicu dari dua catatan ini.
    expect(state.banned).toHaveLength(1);
    expect(state.procs).toEqual([{ square: 'd4', hero: 'subaru', evolved: false }]);
    expect(at(state, 'd8')?.type).toBe('r');
    expect(() => apply(state, move('d8', 'd4'))).toThrow();
    state = apply(state, move('d8', 'd7'));
    expect(state.turn).toBe('w');
    expect(state.banned).toBeUndefined();
  });

  it('Return by Death: satu giliran penuh dihitung 1× pakai, lalu jeda 6 giliran', () => {
    const start = () => setup(['wk b1', 'bk g8', 'wq d4 subaru', 'br d8', 'br h4'], { turn: 'b' });
    let state = apply(start(), move('d8', 'd4'));
    state = apply(state, move('h4', 'd4'));
    expect(state.turn).toBe('b');
    expect(state.banned).toHaveLength(2);
    const later = (plies: number) => apply({ ...state, banned: undefined, ply: state.ply + plies }, move('d8', 'd4'));
    expect(at(later(10), 'd4')?.color).toBe('b');
    expect(at(later(12), 'd4')?.hero).toBe('subaru');
    // Cheat unlimitedSubaru(): tanpa jeda, tapi hanya untuk tim yang memakainya.
    state.freeRewind = ['w'];
    expect(at(later(2), 'd4')?.hero).toBe('subaru');
    state.freeRewind = ['b'];
    expect(at(later(2), 'd4')?.color).toBe('b');
  });

  it('energi: Bingung area dan hapus pasif dihitung per sasaran', () => {
    expect(sheetOf('subaru', false)!.attacks[2].cost).toBe(11);
    expect(sheetOf('toji', false)!.attacks[1].cost).toBe(7);
  });

  it('Iris Kebangkitan Anos menghidupkan sekutu gugur yang dipilih', () => {
    let state = setup([...KINGS, 'wq d4 anos']);
    state.fallen = [
      { id: 90, color: 'w', type: 'r', square: 'a3', home: 'a1', hero: 'saitama', shielded: false, frozen: false, revived: false },
      { id: 91, color: 'w', type: 'n', square: 'b3', home: 'b1', hero: 'kakashi', shielded: false, frozen: false, revived: false },
    ];
    expect(actionsFor(state, 'd4').filter((a) => a.kind === 'attack' && a.tier === 1).length).toBe(2);
    state = apply(state, special(1, 'd4', 'dead:90'));
    expect(state.pieces.some((p) => p.id === 90)).toBe(true);
    expect(state.fallen.map((p) => p.id)).toEqual([91]);
  });

  it('rantai Enkidu bertahan 3 giliran musuh lalu lepas', () => {
    let state = setup([...KINGS, 'wq d4 gilgamesh', 'br d6']);
    state = apply(state, special(1, 'd4', 'd6'));
    for (let i = 0; i < 3; i++) {
      expect(at(state, 'd6')?.chained && at(state, 'd6')?.frozen).toBe(true);
      state = idle(state);
      state = idle(state);
    }
    expect(at(state, 'd6')?.frozen).toBe(false);
    expect(at(state, 'd6')?.chained).toBeUndefined();
  });

  it('Amaterasu Sasuke meninggalkan api hitam pada target sebelahnya', () => {
    let state = setup([...KINGS, 'wq d4 sasuke', 'br d6', 'bn e6']);
    state = apply(state, special(1, 'd4', 'd6'));
    expect(at(state, 'e6')?.burnLeft).toBeTruthy();
    expect(at(state, 'e6')?.blackFire).toBe(true);
  });

  it('Full Counter Meliodas memantulkan serangan selama 3 giliran lawan', () => {
    let state = setup(['wk b1', 'bk g8', 'wq d4 meliodas', 'br d8', 'bn f5']);
    state = apply(state, special(1, 'd4', 'd4'));
    expect(at(state, 'd4')?.counterLeft).toBe(3);
    state = apply(state, move('d8', 'd4'));
    expect(at(state, 'd4')?.hero).toBe('meliodas');
    expect(state.pieces.some((p) => p.type === 'r')).toBe(false);
    state = idle(state);
    for (let i = 0; i < 2; i++) {
      state = idle(state);
      state = idle(state);
    }
    expect(at(state, 'd4')?.counterLeft).toBeUndefined();
  });

  it('Kontrak Makima membuat musuh di sebelahnya pindah pihak', () => {
    let state = setup([...KINGS, 'wq d4 makima', 'bn e5']);
    state = apply(state, special(2, 'd4', 'e5'));
    expect(at(state, 'e5')?.color).toBe('w');
  });

  it('Kontrak Pemerintah: tangkapan pertama ke Makima membunuh Pion sekutu', () => {
    let state = setup(['wk b1', 'bk g8', 'wq d4 makima', 'wp b2', 'br d8'], { turn: 'b' });
    state = apply(state, move('d8', 'd4'));
    expect(at(state, 'd4')?.hero).toBe('makima');
    expect(at(state, 'b2')).toBeUndefined();
  });

  it('Malevolent Shrine Sukuna membunuh musuh di 5×5, tapi bukan Raja', () => {
    let state = setup(['wk a1', 'wq d4 sukuna', 'bp f6', 'bn b2', 'bk e5']);
    state = apply(state, special(2, 'd4', 'd4'));
    expect(at(state, 'f6')).toBeUndefined();
    expect(at(state, 'b2')).toBeUndefined();
    expect(at(state, 'e5')?.type).toBe('k');
  });

  it('permainan acak dengan susunan roster lengkap selalu sah sampai selesai', () => {
    const pawns = ROSTER.p.map((p) => p.id);
    let seed = 11;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = (list: string[], n: number, shift: number) => Array.from({ length: n }, (_, i) => list[(shift + i * 3) % list.length]);
    for (let game = 0; game < 12; game++) {
      const lineup = (shift: number) => ({
        ...lineupOf({ p: '', n: '', b: '', r: '', q: 'penyihir', k: '' }),
        p: pick(pawns, 8, game + shift),
        n: pick(IDS.n, 2, game + shift),
        b: pick(IDS.b, 2, game * 2 + shift),
        r: pick(IDS.r, 2, game * 3 + shift),
        q: IDS.q[(game + shift) % IDS.q.length],
      });
      let state = newGame({ w: 'penyihir', b: 'bangkit' }, { w: lineup(0), b: lineup(5) });
      state.energy = { w: 25, b: 25 };
      while (!state.winner) {
        const actions = legalActions(state);
        expect(actions.length).toBeGreaterThan(0);
        const attacks = actions.filter((a) => a.kind === 'attack');
        const pool = attacks.length && rand() < 0.5 ? attacks : actions;
        state = apply(state, pool[Math.floor(rand() * pool.length)]);
      }
    }
  }, 30000);

  it('Judgment Chain menyegel tangkapan, jurus, dan pasif target', () => {
    let state = setup([...KINGS, 'wb c1 kurapika', 'bb e3 mustang']);
    state = apply(state, special(2, 'c1', 'e3'));
    const target = at(state, 'e3')!;
    expect([target.disarmed, target.sealed, target.stripped]).toEqual([true, true, true]);
    expect(attackOptions(state, target).slice(1).some((o) => o.ready)).toBe(false);
  });
});

describe('Rubber Snap Hisoka', () => {
  it('menewaskan sasaran, lalu menarik musuh di sebelahnya ke arah Hisoka dan membekukannya', () => {
    const state = setup([...KINGS, 'wn d4 hisoka', 'bp e6', 'br f7']);
    // jurus 3 = tembakan kartu (tier 0 sebelum disusun ulang)
    const shot = actionsFor(state, 'd4').find((a) => a.kind === 'attack' && a.tier === 2 && a.targets[0] === 'e6')!;
    const next = apply({ ...state }, shot);
    expect(at(next, 'e6')?.type).not.toBe('p');
    expect(at(next, 'f7')).toBeUndefined();
    expect(at(next, 'e6')).toMatchObject({ type: 'r', frozen: true });
  });
});
