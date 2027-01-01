import { describe, expect, it } from 'vitest';
import { lineupOf, ROSTER, type PieceType } from '../characters';
import { attackOptions, actionsFor, apply, formOf, explainMate, inCheck, kingCooldown, legalActions, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';
import { chooseAction } from '../bot';
import { kingSheetOf } from './describe';
import { KING_RULES } from './kings';

/** Papan uji; `ply` 40 = giliran ke-21, jadi semua Kemampuan Raja siap. */
function setup(list: string[], extra: Partial<State> = {}): State {
  const state = newGame();
  state.pieces = list.map((item, id) => {
    const [code, square, hero] = item.split(' ');
    const piece: Piece = { id, color: code[0] as Color, type: code[1] as PieceType, square, home: square, shielded: false, frozen: false, revived: false };
    if (hero) piece.hero = hero;
    return piece;
  });
  state.energy = { w: 50, b: 50 };
  state.ply = 40;
  return Object.assign(state, extra);
}
const move = (from: string, to: string): Action => ({ kind: 'move', from, to });
const skill = (from: string, ...targets: string[]): Action => ({ kind: 'skill', from, targets });
const at = (state: State, square: string) => pieceAt(state, square);
/** Langkah Raja hitam bolak-balik h8↔h7. */
const wait = (state: State) => {
  const king = state.pieces.find((p) => p.color === 'b' && p.type === 'k')!.square;
  return apply(state, move(king, king[0]! + (king[1] === '8' ? '7' : '8')));
};

it('cheat unlimitedGiliran: Skill Raja siap sejak awal dan setelah dipakai, hanya untuk tim itu', () => {
  const start = (freeKing?: Color[]) => setup(['wk e1 lelouch', 'bk h8', 'bn e4', 'bp d6', 'bn b5', 'bp c3'], { ply: 0, freeKing });
  const ready = (state: State) => actionsFor(state, 'e1').some((a) => a.kind === 'skill');
  expect(ready(start())).toBe(false);
  expect(ready(start(['b']))).toBe(false);
  expect(ready(start(['w']))).toBe(true);
  expect(ready(wait(apply(start(['w']), skill('e1', 'b5', 'c3'))))).toBe(true);
});

describe('Skak', () => {
  it('menandai Raja yang terancam, tidak kalau jalurnya terhalang', () => {
    expect(inCheck(setup(['wk e1', 'br e4', 'bk h8']), 'w')).toBe(true);
    expect(inCheck(setup(['wk e1', 'br e4', 'wn e2', 'bk h8']), 'w')).toBe(false);
  });

  const mate = (...pieces: string[]) => explainMate({ ...setup(pieces), winner: 'b' });

  it('skakmat menyebut penyerang dan penjaga petak kabur', () => {
    const { checkers, guarded, saved } = mate('wk a1', 'br h1', 'br h2', 'bk h8');
    expect(checkers.map((c) => c.piece.square)).toEqual(['h1']);
    expect(guarded).toEqual(expect.arrayContaining([expect.objectContaining({ square: 'a2', by: expect.objectContaining({ square: 'h2' }) })]));
    expect(saved).toEqual([]);
  });

  it('penyerang yang dilindungi pasifnya disebut beserta pasifnya', () => {
    const { saved } = mate('wk a1', 'wr h7', 'br h1 subaru', 'br g2', 'bk c8');
    expect(saved).toEqual([expect.objectContaining({ hero: 'subaru', piece: expect.objectContaining({ square: 'h1' }) })]);
  });
});

describe('Rokade', () => {
  const home = ['wk e1', 'wr h1', 'wr a1', 'bk h8'];

  it('dua sisi: Raja dan Benteng pindah bersama', () => {
    expect(at(apply(setup(home), move('e1', 'g1')), 'f1')?.type).toBe('r');
    expect(at(apply(setup(home), move('e1', 'c1')), 'd1')?.type).toBe('r');
  });

  it('tidak bisa kalau sudah pernah bergerak, terhalang, atau jalurnya diserang', () => {
    let state = apply(setup(home.map((p) => p.replace('bk h8', 'bk b8'))), move('h1', 'h2'));
    state = apply(wait(state), move('h2', 'h1'));
    state = wait(state);
    expect(actionsFor(state, 'e1')).not.toContainEqual(move('e1', 'g1'));
    expect(actionsFor(setup([...home, 'wn g1']), 'e1')).not.toContainEqual(move('e1', 'g1'));
    expect(actionsFor(setup([...home, 'br f5']), 'e1')).not.toContainEqual(move('e1', 'g1'));
  });
});

describe('Kemampuan Raja roster', () => {
  it('semua Raja roster punya aturan dan teks kartu lengkap', () => {
    for (const { id } of ROSTER.k) {
      expect(KING_RULES[id]).toBeTruthy();
      expect(JSON.stringify(kingSheetOf(id))).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it('baru siap mulai giliran tertentu, lalu menunggu lagi', () => {
    let state = setup(['wk e1 lelouch', 'bk h8', 'bn e4', 'bp d6'], { ply: 0 });
    expect(kingCooldown(state, at(state, 'e1')!)).toBe(9);
    expect(actionsFor(state, 'e1').some((a) => a.kind === 'skill')).toBe(false);
    state.ply = 18;
    expect(kingCooldown(state, at(state, 'e1')!)).toBe(0);
    state = wait(apply(state, skill('e1', 'e4', 'd6')));
    expect(kingCooldown(state, at(state, 'e1')!)).toBe(9);
  });

  it('Geass: musuh di garis pandang menangkap kawannya sendiri', () => {
    const state = apply(setup(['wk e1 lelouch', 'bk h8', 'bn e4', 'bp d6']), skill('e1', 'e4', 'd6'));
    expect(at(state, 'd6')).toMatchObject({ type: 'n', color: 'b', geassed: true });
    expect(state.pieces.filter((p) => p.color === 'b')).toHaveLength(2);
  });

  it('Geass menjangkau seluruh papan, bukan hanya garis pandang Raja', () => {
    // Ksatria hitam di b5 tidak segaris dengan Raja putih di e1.
    const state = apply(setup(['wk e1 lelouch', 'bk h8', 'bn b5', 'bp c3']), skill('e1', 'b5', 'c3'));
    expect(at(state, 'c3')).toMatchObject({ type: 'n', color: 'b', geassed: true });
  });

  it('Tembok Edward menghalangi jalan, lalu runtuh setelah 3 giliran', () => {
    let state = setup(['wk e1 edward', 'bk h8', 'wr a3', 'bb e6']);
    state = wait(apply(state, skill('e1', 'c3')));
    expect(at(state, 'c3')?.wall).toBeTruthy();
    expect(actionsFor(state, 'a3').some((a) => a.kind === 'move' && a.to === 'd3')).toBe(false);
    for (let i = 0; i < 3; i++) state = wait(apply(state, move(i % 2 ? 'a4' : 'a3', i % 2 ? 'a3' : 'a4')));
    expect(at(state, 'c3')).toBeUndefined();
  });

  it('dadu Yumeko: hasil 1–6 dan Pion hidup lagi kalau 4–6', () => {
    for (let ply = 40; ply < 60; ply += 2) {
      const state = setup(['wk e1 yumeko', 'bk h8'], { ply, fallenPawns: { w: 2, b: 0 } });
      const next = apply(state, skill('e1', 'a2'));
      expect(next.roll!.every((r) => r >= 1 && r <= 6)).toBe(true);
      const revived = next.pieces.filter((p) => p.type === 'p').length;
      expect(revived).toBe(next.roll!.filter((r) => r >= 4).length);
      if (next.roll!.includes(1)) expect(next.turn === 'b' || next.skipNext === 'w').toBe(true);
    }
  });

  it('dadu Yumeko: Pion dan petaknya sesuai pilihan', () => {
    for (let ply = 40; ply < 60; ply += 2) {
      const state = setup(['wk e1 yumeko', 'bk h8'], { ply, fallenPawns: { w: 2, b: 0 } });
      state.fallen = ['naruto', 'deku'].map((hero, i) => ({ id: 50 + i, color: 'w' as const, type: 'p' as const, hero, square: 'a2', home: 'a2', shielded: false, frozen: false, revived: false }));
      const next = apply(state, skill('e1', 'dead:50', 'f2'));
      if (next.roll!.some((r) => r >= 4)) expect(at(next, 'f2')?.hero).toBe('naruto');
      else expect(at(next, 'f2')).toBeUndefined();
    }
  });

  it('Johan menyingkirkan musuh, tapi tidak saat terancam; musuh di sebelahnya tidak bisa Serangan 3', () => {
    let state = setup(['wk e1 johan', 'bk h8', 'bn c6', 'bq a3 sukuna']);
    expect(actionsFor(state, 'e1').some((a) => a.kind === 'skill' && a.targets[0] === 'c6')).toBe(true);
    state = apply(state, skill('e1', 'c6'));
    expect(at(state, 'c6')).toBeUndefined();
    const threatened = setup(['wk e1 johan', 'bk h8', 'bn c6', 'br e5']);
    expect(actionsFor(threatened, 'e1').some((a) => a.kind === 'skill')).toBe(false);
    const hushed = setup(['wk e1 johan', 'bk h8', 'bq e2 sukuna'], { turn: 'b' });
    expect(actionsFor(hushed, 'e2').some((a) => a.kind === 'attack' && a.tier === 2)).toBe(false);
  });

  it('Death Note: korban mati setelah 2 gilirannya', () => {
    let state = setup(['wk e1 light', 'bk h8', 'bn c6']);
    state = apply(state, skill('e1', 'c6'));
    state = apply(state, move('c6', 'b4'));
    expect(at(state, 'b4')).toBeTruthy();
    state = wait(apply(state, move('e1', 'e2')));
    expect(at(state, 'b4')).toBeUndefined();
  });

  it('Aizen menukar dua musuh, dan tangkapan ke Aizen dialihkan ke sekutu di sebelahnya', () => {
    let state = setup(['wk e1 aizen', 'bk h8', 'bn c6', 'bp f5', 'wp d2', 'br e4']);
    state = apply(state, skill('e1', 'c6', 'f5'));
    expect(at(state, 'c6')?.type).toBe('p');
    expect(at(state, 'f5')?.type).toBe('n');
    state = apply(state, move('e4', 'e1'));
    expect(state.winner).toBeNull();
    expect(at(state, 'd2')).toBeUndefined();
  });

  it('The World: tidak memakai giliran, lalu lawan kehilangan giliran berikutnya', () => {
    let state = setup(['wk e1 dio', 'bk h8', 'wr a1']);
    state = apply(state, skill('e1', 'e1'));
    expect(state.turn).toBe('w');
    expect(state.timeStop).toBe('b');
    state = apply(state, move('a1', 'a2'));
    expect(state.turn).toBe('w');
    expect(state.timeStop).toBe('b');
    state = apply(state, move('a2', 'a3'));
    expect(state.turn).toBe('b');
    expect(state.timeStop).toBeUndefined();
  });

  it('Ainz memanggil Death Knight yang hilang setelah 6 giliran; Pion musuh tidak bisa mendekat', () => {
    let state = setup(['wk e1 ainz', 'bk h8', 'bp d3']);
    expect(actionsFor({ ...state, turn: 'b' }, 'd3').some((a) => a.kind === 'move' && a.to === 'd2')).toBe(false);
    state = wait(apply(state, skill('e1', 'f2')));
    expect(at(state, 'f2')?.hero).toBe('deathknight');
    expect(attackOptions(state, at(state, 'f2')!).slice(1).some((o) => o.ready)).toBe(false); // hanya tangkapan biasa
    expect(actionsFor(state, 'e1').some((a) => a.kind === 'skill')).toBe(false);
    for (let i = 0; i < 6; i++) {
      state = wait(apply(state, move(i % 2 ? 'f3' : 'f2', i % 2 ? 'f2' : 'f3')));
      state.seen = undefined; // bolak-balik ini hanya untuk menghabiskan waktu, bukan menguji seri
    }
    expect(state.pieces.some((p) => p.hero === 'deathknight')).toBe(false);
  });

  it('Predator Rimuru menyalin serangan dan pasif musuh gugur ke sekutu', () => {
    let state = setup(['wk e1 rimuru', 'bk h8', 'wn b1']);
    state.fallen = [{ id: 50, color: 'b', type: 'p', hero: 'gon', square: 'a7', home: 'a7', shielded: false, frozen: false, revived: false }];
    state = apply(state, skill('e1', 'dead:50', 'b1'));
    const ally = at(state, 'b1')!;
    expect(ally.copied).toMatchObject({ hero: 'gon' });
    const gon = formOf({ ...ally, type: 'p', hero: 'gon', copied: undefined })!;
    expect(formOf(ally)!.attacks).toBe(gon.attacks);
    expect(formOf(ally)!.passives).toContainEqual(gon.passives[0]);
  });

  it('Ayanokōji memindahkan sekutu sampai 3 petak', () => {
    const state = apply(setup(['wk e1 ayanokoji', 'bk h8', 'wn b1']), skill('e1', 'b1', 'b4'));
    expect(at(state, 'b4')?.type).toBe('n');
  });

  it('permainan acak dengan Raja roster selalu sah sampai selesai', () => {
    const kings = ROSTER.k.map((k) => k.id);
    let seed = 5;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let game = 0; game < 10; game++) {
      const lineup = (shift: number) => ({ ...lineupOf({ p: 'naruto', n: 'levi', b: 'gojo', r: 'saitama', q: 'sasuke', k: kings[(game + shift) % kings.length] }) });
      let state = newGame({ w: 'penyihir', b: 'bangkit' }, { w: lineup(0), b: lineup(3) });
      while (!state.winner) {
        const actions = legalActions(state);
        expect(actions.length).toBeGreaterThan(0);
        const skills = actions.filter((a) => a.kind === 'skill' || a.kind === 'attack');
        const pool = skills.length && rand() < 0.4 ? skills : actions;
        state = apply(state, pool[Math.floor(rand() * pool.length)]);
      }
    }
  }, 30000);

  it('bot memakai Kemampuan Raja tanpa error', () => {
    const level = { id: 0, name: 'tes', depth: 2, quiet: 2, random: 0, maxMs: 40 };
    let seed = 9;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const k of ['lelouch', 'edward', 'dio', 'aizen']) {
      let state = newGame({ w: 'penyihir', b: 'waktu' }, {
        w: lineupOf({ p: 'naruto', n: 'levi', b: 'gojo', r: 'saitama', q: 'sasuke', k }),
        b: lineupOf({ p: 'tanjiro', n: 'zoro', b: 'itachi', r: 'goku', q: 'luffy', k: 'yumeko' }),
      });
      for (let i = 0; i < 60 && !state.winner; i++) state = apply(state, chooseAction(state, level, rng));
    }
  }, 30_000);
});
