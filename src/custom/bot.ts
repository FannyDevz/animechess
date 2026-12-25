import { tr } from '../i18n';
// Bot mode Custom: minimax dengan alpha-beta, diperdalam bertahap sampai batas waktu.
import { characterOf } from './characters';
import { advance, area, kingRuleOf, legalActions, openLegalActions, pieceAt, valueOf, type Action, type Color, type State } from './engine';

export interface BotLevel {
  id: number;
  name: string;
  depth: number; // jumlah giliran yang dilihat ke depan
  quiet: number; // tambahan giliran khusus pertukaran bidak
  random: number; // peluang jalan asal
  maxMs: number;
}

export const BOT_LEVELS: BotLevel[] = [
  { id: 1, name: tr('Beginner', 'Pemula'), depth: 1, quiet: 0, random: 0.5, maxMs: 500 },
  { id: 2, name: tr('Easy', 'Mudah'), depth: 1, quiet: 0, random: 0.15, maxMs: 800 },
  { id: 3, name: tr('Medium', 'Sedang'), depth: 2, quiet: 0, random: 0.05, maxMs: 1500 },
  { id: 4, name: tr('Hard', 'Sulit'), depth: 2, quiet: 3, random: 0, maxMs: 2500 },
  { id: 5, name: tr('Master', 'Master'), depth: 4, quiet: 4, random: 0, maxMs: 5000 },
];

const WIN = 1_000_000;

/** Nilai papan dari sudut pandang `color`. */
export function evaluate(state: State, color: Color): number {
  let score = 0;
  for (const piece of state.pieces) {
    let value = valueOf(piece);
    if (piece.type === 'q' && state.heroes[piece.color] === 'bangkit' && !piece.revived) value += 350;
    if (piece.frozen) value *= 0.85;
    if (piece.shielded) value += 10;
    if (piece.burnLeft) value *= 0.6;
    const file = piece.square.charCodeAt(0) - 97;
    const rank = Number(piece.square[1]) - 1;
    if (piece.type === 'p') value += 6 * (piece.color === 'w' ? rank - 1 : 6 - rank);
    if (piece.type !== 'k') value += 4 * (3 - Math.floor(Math.abs(file - 3.5))) + 4 * (3 - Math.floor(Math.abs(rank - 3.5)));
    score += piece.color === color ? value : -value;
  }
  const other = color === 'w' ? 'b' : 'w';
  return score + 12 * (state.energy[color] - state.energy[other]);
}

/** Perkiraan keuntungan sebuah aksi, untuk mengurutkan pencarian. */
function gain(state: State, action: Action): number {
  const victim = (square: string) => {
    const piece = pieceAt(state, square);
    return piece && piece.color !== state.turn ? valueOf(piece) : 0;
  };
  if (action.kind === 'move') return victim(action.to);
  if (action.kind === 'pass') return -10;
  if (action.kind === 'attack') return material(advance(state, action), state.turn) - material(state, state.turn) - 30;
  const piece = pieceAt(state, action.from)!;
  const king = kingRuleOf(piece);
  if (king) {
    const extra = { theWorld: 150, dice: 25, summon: 0, predator: 40, deathNote: 0, wall: -40, relocate: -30, geass: 0, swap: -20, whisper: 0 }[king.ability];
    const doomed = king.ability === 'deathNote' ? victim(action.targets[0]) * 0.8 : 0;
    return material(advance(state, action), state.turn) - material(state, state.turn) + extra + doomed - 10;
  }
  switch (characterOf(piece.type, state.heroes[piece.color]).skill) {
    case 'kilat': return action.targets.reduce((sum, s) => sum + victim(s), 0) - 40;
    case 'pusaran':
    case 'panah':
    case 'tinju': return victim(action.targets[0]) - 20;
    case 'panggil': return 60;
    case 'hampa': return area(action.targets[0]).reduce((sum, s) => sum + victim(s) / 8, 0) - 60;
    default: return -80;
  }
}

/** Selisih nilai bidak sendiri dan lawan. */
const material = (state: State, color: Color) =>
  state.pieces.reduce((sum, p) => sum + (p.color === color ? valueOf(p) : -valueOf(p)), 0);

/** Aksi yang hasilnya sama (mis. banyak pusat Ruang Hampa) cukup dicoba sekali. */
function candidates(state: State, list = openLegalActions): Action[] {
  const seen = new Set<string>();
  // Kemampuan Raja bisa punya ratusan pilihan (tukar, pindah): cukup coba beberapa yang tersebar.
  const all = list(state);
  const kingSkills = all.filter((a) => a.kind === 'skill' && kingRuleOf(pieceAt(state, a.from)!));
  const step = Math.max(1, Math.ceil(kingSkills.length / 8));
  const keep = new Set(kingSkills.filter((_, i) => i % step === 0));
  return all.filter((a) => {
    if (a.kind !== 'skill') return true;
    const piece = pieceAt(state, a.from)!;
    if (kingRuleOf(piece)) return keep.has(a);
    if (piece.type !== 'q' || state.heroes[piece.color] !== 'penyihir') return true;
    const hit = area(a.targets[0]).filter((s) => pieceAt(state, s)?.color !== piece.color && pieceAt(state, s)).join();
    return !seen.has(hit) && !!seen.add(hit);
  });
}

const ordered = (state: State, actions: Action[]) =>
  actions.map((action) => ({ action, gain: gain(state, action) })).sort((a, b) => b.gain - a.gain);

class Timeout extends Error {}

export function chooseAction(state: State, level: BotLevel, rng: () => number = Math.random, now: () => number = Date.now, onDepth?: (depth: number) => void): Action {
  // Hanya langkah yang benar-benar dimainkan yang harus sah soal skak; di dalam pencarian cukup aturan gerak.
  const actions = candidates(state, legalActions);
  const me = state.turn;

  const winning = actions.find((a) => advance(state, a).winner === me);
  if (winning) return winning;

  if (rng() < level.random) {
    // Asal jalan hanya dengan gerakan biasa, supaya energi tidak terbuang aneh.
    const moves = actions.filter((a) => a.kind === 'move');
    const pool = moves.length ? moves : actions;
    return pool[Math.floor(rng() * pool.length)];
  }

  const deadline = now() + level.maxMs;

  function search(node: State, depth: number, quiet: number, alpha: number, beta: number): number {
    if (node.winner === 'draw') return 0;
    // Menang lebih cepat bernilai lebih tinggi. Pemenangnya adalah pihak yang baru jalan.
    if (node.winner) return (node.winner === node.turn ? 1 : -1) * (WIN - node.ply);
    if (now() > deadline) throw new Timeout();

    let best = -Infinity;
    let list;
    if (depth > 0) {
      list = ordered(node, candidates(node));
    } else {
      best = evaluate(node, node.turn);
      if (quiet <= 0 || best >= beta) return best;
      alpha = Math.max(alpha, best);
      list = ordered(node, candidates(node)).filter((c) => c.gain >= 100);
    }

    for (const { action } of list) {
      const score = child(node, action, depth, quiet, alpha, beta);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  function child(node: State, action: Action, depth: number, quiet: number, alpha: number, beta: number): number {
    const next = advance(node, action);
    const d = Math.max(depth - 1, 0);
    const q = depth > 0 ? quiet : quiet - 1;
    // Giliran tidak berpindah kalau aksi ini memenangkan permainan atau lawan dilewati (semua beku):
    // nilainya tetap dari sudut pandang yang sama.
    return next.turn === node.turn ? search(next, d, q, alpha, beta) : -search(next, d, q, -beta, -alpha);
  }

  let order = ordered(state, actions).map((c) => c.action);
  let choice = order[0];
  try {
    for (let depth = 1; depth <= level.depth; depth++) {
      let best = -Infinity;
      let found = order[0];
      for (const action of order) {
        // rng memecah seri supaya permainan bot tidak selalu sama.
        const score = child(state, action, depth, level.quiet, best - 1, Infinity) + rng();
        if (score > best) [best, found] = [score, action];
      }
      choice = found;
      onDepth?.(depth);
      order = [found, ...order.filter((a) => a !== found)];
    }
  } catch (e) {
    if (!(e instanceof Timeout)) throw e;
  }
  return choice;
}
