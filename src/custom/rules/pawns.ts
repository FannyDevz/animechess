// Aturan 30 Pion roster dan wujud evolusinya.
// Efek yang belum bisa dibuat persis disederhanakan; teks kartu dibuat dari data ini (describe.ts),
// jadi yang tampil selalu sama dengan aturan yang berjalan. Penyederhanaan ditandai "Disederhanakan".
import { plainFirst, reorder } from './order.ts';
import {
  AROUND, BACK, BACK_DIAGONAL, DIAGONAL, FORWARD, FORWARD_DIAGONAL, KNIGHT, PAWN, SIDE, STRAIGHT,
  type Attack, type Effect, type Form, type Hit, type Passive, type Pattern, type PawnRule, type Step,
} from './spec.ts';

// ----- Penyingkat -----
const step = (dirs: readonly Step[], range: Pattern['range'] = 1, more: Partial<Pattern> = {}): Pattern => ({ dirs, range, ...more });
const pawnMove = step(PAWN);
const queen = (range: Pattern['range'], more: Partial<Pattern> = {}) => step(AROUND, range, more);
const knight = step(KNIGHT, 1, { leap: true });

const capture: Hit = { kind: 'capture' };
const shoot = (dirs: readonly Step[], range: number, more: { pierce?: number; over?: number; kill?: false } = {}): Hit => ({ kind: 'shoot', dirs, range, ...more });
const pull = (range: number, kill?: false): Hit => (kill === false ? { kind: 'pull', range, kill } : { kind: 'pull', range });
const near = (count: number, more: { dirs?: readonly Step[]; kill?: false } = {}): Hit => ({ kind: 'near', count, ...more });
const self: Hit = { kind: 'self' };
const atk = (hit: Hit, ...effects: Effect[]): Attack => (effects.length ? { hit, effects } : { hit });
const plain = atk(capture);

const immune = (...to: Extract<Passive, { p: 'immune' }>['to']): Passive => ({ p: 'immune', to });
const evade = (n = 1, more: Partial<Extract<Passive, { p: 'evade' }>> = {}): Passive => ({ p: 'evade', n, ...more });

const form = (move: Pattern[], attacks: Form['attacks'], ...passives: Passive[]): Form => ({ move, attacks, passives });

export const PAWN_RULES: Record<string, PawnRule> = {
  naruto: {
    ...form(
      [pawnMove],
      [plain, atk({ kind: 'self' }, { e: 'clone', turns: 2 }), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 })],
      { p: 'firstImmune', to: ['freeze', 'push'] },
    ),
    evolveWhen: [{ lastStanding: true }, { captures: 3 }],
    evolution: form(
      [queen(4)],
      [plain, atk(capture, { e: 'push', who: 'nearTarget', dist: 1 }), atk(shoot(AROUND, 7, { pierce: 3 }))],
      immune('freeze', 'mind'),
    ),
  },
  tanjiro: {
    ...form(
      [pawnMove, step(SIDE, 1, { mode: 'capture' })],
      [plain, atk(capture, { e: 'through' }), atk(capture, { e: 'kill', who: 'behind' })],
      immune('illusion'),
    ),
    evolution: form(
      [queen(3)],
      [atk(capture, { e: 'again' }), atk(capture, { e: 'noRevive' }), atk(capture, { e: 'kill', who: 'behind' })],
      evade(),
    ),
  },
  deku: {
    // Disederhanakan: Jiwa Pahlawan (tukar tempat dengan Raja) diganti Mengelak 1× sambil mundur.
    ...form(
      [pawnMove, step(FORWARD, 2, { mode: 'move' })],
      [plain, atk(shoot(FORWARD, 3), { e: 'push', who: 'nearTarget', dist: 1, n: 2 }), atk(capture, { e: 'kill', who: 'behind' }, { e: 'selfFreeze', turns: 1 })],
      { p: 'swap', with: 'king' },
    ),
    evolution: form(
      [queen(3, { over: 1 })],
      [plain, atk(pull(3, false)), atk(capture, { e: 'kill', who: 'area3Target', n: 2 }, { e: 'selfFreeze', turns: 1 })],
      evade(),
    ),
  },
  anya: {
    // Disederhanakan: "lawan umumkan langkah" → musuh di sekitar target Beku.
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }), atk(capture, { e: 'allyStep' })],
      immune('illusion', 'mind'),
    ),
    evolution: form(
      [queen(1), step(STRAIGHT, 2, { leap: true, mode: 'move' })],
      [plain, atk(capture, { e: 'shield', who: 'ally', turns: 1 }), atk(capture, { e: 'freeze', who: 'area3Target', turns: 2 })],
      evade(2),
    ),
  },
  gon: {
    ...form(
      [pawnMove],
      [plain, atk({ kind: 'dash', dirs: FORWARD, range: 3 }, { e: 'kill', who: 'behind' }), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 })],
      { p: 'pawnProof', diagonal: true },
    ),
    evolveWhen: [{ allyFalls: 'killua' }],
    evolution: form(
      [step(STRAIGHT, 7), step(DIAGONAL, 1)],
      [plain, atk(shoot(STRAIGHT, 5), { e: 'push', who: 'nearTarget', dist: 2 }), atk(capture, { e: 'kill', who: 'area3Target' })],
      { p: 'expires', turns: 3, then: 'die' },
    ),
  },
  yuji: {
    ...form(
      [pawnMove, step(SIDE, 1)],
      [plain, atk(capture, { e: 'again' }), atk(capture, { e: 'push', who: 'nearTarget', dist: 2, n: 2 })],
      immune('burn'),
    ),
    evolution: form(
      [queen(3)],
      [plain, atk(shoot(AROUND, 4), { e: 'kill', who: 'nearTarget', n: 1 }), atk(self, { e: 'freeze', who: 'area5Self', turns: 2 })],
      evade(1, { stepBack: true }),
    ),
  },
  ichigo: {
    ...form(
      [pawnMove, step(FORWARD, { base: 1, per: 'alliesLost', step: 2, max: 2 }, { mode: 'move' })],
      [plain, atk(shoot(FORWARD, 3, { pierce: 1 })), atk({ kind: 'dash', dirs: AROUND, range: 4, over: 7 }, { e: 'kill', who: 'path' })],
      { p: 'surge' },
    ),
    evolution: form(
      [queen(4)],
      [plain, atk(shoot(STRAIGHT, 5, { pierce: 2 })), atk(shoot(STRAIGHT, 4), { e: 'kill', who: 'area3Target' })],
      { p: 'loner' },
    ),
  },
  asta: {
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'cleanse', who: 'area3Target' }), atk(shoot(FORWARD, 4, { pierce: 2 }))],
      immune('freeze', 'mind'),
    ),
    evolution: form(
      [knight, queen(2)],
      [plain, atk({ kind: 'leap', dirs: AROUND, range: 3 }, { e: 'kill', who: 'nearTarget', n: 1 }), atk(shoot(AROUND, 7, { pierce: 2 }))],
      immune('effects'),
    ),
  },
  denji: {
    ...form(
      [pawnMove],
      [plain, atk(pull(3)), atk(capture, { e: 'kill', who: 'nearTarget', n: 2 })],
      { p: 'revive', needPawn: true },
    ),
    evolveWhen: [{ revived: true }],
    evolution: form(
      [queen(3)],
      [plain, atk(pull(4), { e: 'noRevive' }), atk(capture, { e: 'kill', who: 'nearTarget' })],
      { p: 'revive', backRank: true },
    ),
  },
  natsu: {
    ...form(
      [pawnMove],
      [plain, atk(shoot(FORWARD, 3, { kill: false }), { e: 'burn', who: 'target' }), atk(capture, { e: 'burn', who: 'nearTarget' })],
      immune('burn'),
    ),
    evolution: form(
      [queen(3)],
      [plain, atk(shoot(STRAIGHT, 5), { e: 'burn', who: 'nearTarget', n: 2 }), atk(capture, { e: 'burn', who: 'area3Target' })],
      { p: 'burnAttacker' },
    ),
  },
  armin: {
    // Disederhanakan: Umpan → Tarik; Rencana Gila (tukar 2 sekutu) → 2 musuh di sebelah target Beku.
    ...form(
      [pawnMove, step(BACK, 1, { mode: 'move' })],
      [plain, atk(capture, { e: 'pull', range: 3 }), atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1, n: 2 })],
      { p: 'jamKing' },
    ),
    evolution: form(
      [queen(1)],
      [plain, atk(self, { e: 'freeze', who: 'area3Self', turns: 1 }), atk(self, { e: 'kill', who: 'area5Self', allies: true }, { e: 'die' })],
      { p: 'pawnProof' },
    ),
  },
  zenitsu: {
    ...form(
      [pawnMove],
      [plain, { hit: { kind: 'dash', dirs: FORWARD, range: 3 } }, atk({ kind: 'dash', dirs: FORWARD, range: 4, over: 7 }, { e: 'kill', who: 'path' })],
      { p: 'sleepFighter' },
    ),
    evolution: form(
      [step(DIAGONAL, 7), step(STRAIGHT, 1)],
      [plain, atk(capture, { e: 'again' }), atk({ kind: 'dash', dirs: AROUND, range: 7, over: 7 }, { e: 'kill', who: 'path' })],
      evade(),
    ),
  },
  lee: {
    ...form(
      [pawnMove, step(FORWARD, { base: 1, per: 'captures', max: 3 }, { mode: 'move' })],
      [plain, atk(capture, { e: 'push', who: 'behind', dist: 2 }), atk(capture, { e: 'kill', who: 'behind' }, { e: 'selfFreeze', turns: 1 })],
      { p: 'momentum' },
    ),
    evolution: form(
      [queen(4)],
      [plain, atk(capture, { e: 'again' }, { e: 'kill', who: 'nearTarget', n: 1 }), atk(shoot(STRAIGHT, 3, { pierce: 2 }), { e: 'selfFreeze', turns: 2 })],
      { p: 'expires', turns: 5, then: 'revert' },
    ),
  },
  gohan: {
    // Disederhanakan: Kamehameha Ayah-Anak selalu tembus 2 (tanpa syarat Goku).
    ...form(
      [pawnMove],
      [plain, atk(shoot(FORWARD, 3), { e: 'push', who: 'behind', dist: 1 }), atk(shoot(FORWARD, 5, { pierce: 2 }))],
      { p: 'rage' },
    ),
    evolution: form(
      [queen(4)],
      [plain, atk(shoot(STRAIGHT, 7, { pierce: 2 })), atk(shoot(STRAIGHT, 5), { e: 'kill', who: 'area3Target' })],
      immune('freeze'),
    ),
  },
  kirito: {
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'again' }), atk(capture, { e: 'kill', who: 'nearTarget', n: 2 })],
      { p: 'noEvolveKiller' },
    ),
    evolution: form(
      [knight, step(DIAGONAL, 2)],
      [plain, atk(capture, { e: 'kill', who: 'nearTarget', n: 2 }), atk(capture, { e: 'kill', who: 'area3Target' }, { e: 'selfFreeze', turns: 1 })],
      { p: 'revive', after: 3 },
    ),
  },
  nezuko: {
    ...form(
      [pawnMove, queen(1, { mode: 'move' })],
      [plain, atk(capture, { e: 'burn', who: 'nearTarget', n: 1 }), atk(capture, { e: 'shield', who: 'nearSelf', turns: 1 })],
      { p: 'guard', ally: 'tanjiro' },
    ),
    evolution: form(
      [queen(1), step(AROUND, 2, { leap: true })],
      [plain, atk(self, { e: 'burn', who: 'area3Self' }), atk(self, { e: 'selfImmune', turns: 3 })],
      evade(1, { stepBack: true }),
    ),
  },
  sakura: {
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }), atk(capture, { e: 'revive', what: 'pawn' })],
      { p: 'aura', to: 'burn' },
    ),
    evolution: form(
      [queen(2)],
      [plain, atk(self, { e: 'revive', what: 'piece' }), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 })],
      evade(),
    ),
  },
  rem: {
    ...form(
      [pawnMove],
      [plain, atk(shoot(FORWARD, 2, { kill: false }), { e: 'freeze', who: 'target', turns: 2 }), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 })],
      { p: 'takeHit', ally: 'subaru' },
    ),
    evolution: form(
      [queen({ base: 3, per: 'alliesLost', max: 5 })],
      [plain, atk(shoot(STRAIGHT, 3, { kill: false }), { e: 'freeze', who: 'path', turns: 2 }), atk(pull(4), { e: 'kill', who: 'nearTarget', n: 1 })],
      { p: 'grief', turns: 1, any: true },
    ),
  },
  yor: {
    ...form(
      [pawnMove, step(BACK_DIAGONAL, 1, { mode: 'capture' })],
      [plain, atk(capture, { e: 'push', who: 'nearTarget', dist: 1, n: 1 }), atk(near(1, { dirs: [...PAWN, ...BACK_DIAGONAL] }))],
      { p: 'hidden', range: 2 },
    ),
    evolution: form(
      [knight, queen(1)],
      [plain, atk(near(2), { e: 'noRevive' }), { hit: { kind: 'leap', dirs: KNIGHT, range: 1 }, effects: [{ e: 'again' }] }],
      evade(),
    ),
  },
  hinata: {
    ...form(
      [pawnMove, step(FORWARD, 2, { leap: true, mode: 'capture' })],
      [plain, atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }), atk(near(2, { dirs: FORWARD_DIAGONAL }))],
      immune('illusion'),
      { p: 'sense', range: 8 },
    ),
    evolution: form(
      [queen(2)],
      [plain, atk(shoot(AROUND, 3), { e: 'shield', who: 'self', turns: 1 }), atk(near(2))],
      { p: 'shieldNear', ally: 'naruto', range: 2 },
    ),
  },
  megumi: {
    // Disederhanakan: Domain → musuh di 3×3 Beku; Tusukan Bayangan → Tembak 2 petak.
    ...form(
      [pawnMove, step(AROUND, 1, { toAllies: true, mode: 'move', once: 'shadow' })],
      [plain, atk(shoot(DIAGONAL, 2)), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 })],
    ),
    evolution: form(
      [queen(2)],
      [plain, atk(shoot(AROUND, 2), { e: 'freeze', who: 'nearTarget', turns: 1, n: 1 }), atk(self, { e: 'kill', who: 'area3Self', allies: true }, { e: 'die' })],
      immune('pull'),
    ),
  },
  usopp: {
    // Disederhanakan: "8000 pengikut" → kabur (Mengelak 1× sambil mundur); Pop Green → target Beku 3 giliran.
    ...form(
      [pawnMove, step(BACK, 1, { mode: 'move' })],
      [plain, atk(shoot(DIAGONAL, 3)), atk(shoot(FORWARD, 5), { e: 'burn', who: 'nearTarget', n: 1 })],
      { p: 'shout' },
    ),
    evolution: form(
      [queen(1, { mode: 'move' })],
      [plain, atk(shoot(AROUND, 6, { kill: false }), { e: 'freeze', who: 'target', turns: 3 }), atk(shoot(AROUND, 6, { pierce: 1 }), { e: 'burn', who: 'nearTarget' })],
      { p: 'overShot' },
    ),
  },
  inosuke: {
    // Disederhanakan: Indra Sentuhan → tidak bisa ditembak dari jauh.
    ...form(
      [pawnMove, step(SIDE, 1)],
      [plain, atk(capture, { e: 'again' }), atk(capture, { e: 'kill', who: 'behind' })],
      { p: 'sense', range: 2 },
    ),
    evolution: form(
      [knight, queen(2)],
      [plain, { hit: { kind: 'leap', dirs: KNIGHT, range: 1 }, effects: [{ e: 'push', who: 'area3Target', dist: 1 }] }, atk(near(2))],
      immune('push', 'pull'),
    ),
  },
  bakugo: {
    ...form(
      [pawnMove, step(FORWARD, 2, { mode: 'move' })],
      [plain, atk(shoot(FORWARD, 2)), atk(capture, { e: 'kill', who: 'area3Target', n: 1 }, { e: 'again', as: step([...FORWARD, ...BACK], 1, { mode: 'move' }) })],
      { p: 'freeStep', ally: 'deku', on: 'capture' },
    ),
    evolution: form(
      [queen(3, { over: 7 })],
      [plain, atk(shoot(STRAIGHT, 2, { pierce: 1 }), { e: 'kill', who: 'area3Target', n: 2 }), atk(self, { e: 'kill', who: 'area3Self' }, { e: 'selfFreeze', turns: 2 })],
      immune('freeze'),
    ),
  },
  todoroki: {
    ...form(
      [pawnMove],
      [plain, atk(shoot(FORWARD, 3, { kill: false }), { e: 'freeze', who: 'path', turns: 2 }), atk(shoot(FORWARD, 3), { e: 'burn', who: 'nearTarget' })],
      immune('freeze', 'burn'),
    ),
    evolution: form(
      [queen(3)],
      [plain, atk(shoot(STRAIGHT, 5, { kill: false }), { e: 'freeze', who: 'path', turns: 2 }), atk(shoot(STRAIGHT, 5), { e: 'burn', who: 'area3Target' })],
      immune('mind'),
    ),
  },
  chopper: {
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }), atk(capture, { e: 'again', as: knight })],
      { p: 'medic', every: 5 },
    ),
    evolution: form(
      [queen(1), step(STRAIGHT, 2, { leap: true })],
      [plain, atk(near(2), { e: 'push', who: 'nearTarget', dist: 1 }), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 }, { e: 'selfFreeze', turns: 1 })],
      { p: 'pawnProof' },
    ),
  },
  mob: {
    ...form(
      [pawnMove, queen(1, { mode: 'move' })],
      [plain, atk(pull(3)), atk(capture, { e: 'push', who: 'nearTarget', dist: 2 })],
      immune('mind'),
    ),
    evolveWhen: [{ alliesLost: 3 }],
    evolution: form(
      [queen(3, { over: 7 })],
      [plain, atk(capture, { e: 'kill', who: 'area3Target', n: 2 }), atk(self, { e: 'freeze', who: 'area5Self', turns: 2 })],
      immune('effects'),
      { p: 'loner' },
    ),
  },
  yuno: {
    ...form(
      [pawnMove],
      [plain, atk(shoot(DIAGONAL, 2)), atk(shoot(FORWARD, 3), { e: 'push', who: 'behind', dist: 1 })],
      { p: 'freeStep', ally: 'asta', on: 'evolve' },
    ),
    evolution: form(
      [step(DIAGONAL, 7), step(STRAIGHT, 3)],
      [plain, atk(shoot(STRAIGHT, 7), { e: 'kill', who: 'nearTarget', n: 1 }), atk(shoot(DIAGONAL, 7), { e: 'freeze', who: 'path', turns: 1 })],
      immune('pull'),
    ),
  },
  mash: {
    ...form(
      [pawnMove, step(SIDE, 1)],
      [plain, { hit: { kind: 'leap', dirs: PAWN, range: 2 } }, atk(capture, { e: 'push', who: 'nearTarget', dist: 2 })],
      immune('mind'),
    ),
    evolution: form(
      [queen(3)],
      [plain, atk(shoot(STRAIGHT, 3), { e: 'push', who: 'behind', dist: 1 }), atk(self, { e: 'shield', who: 'ally', turns: 2 }, { e: 'shield', who: 'self', turns: 2 })],
      immune('freeze'),
    ),
  },
  kaneki: {
    ...form(
      [pawnMove],
      [plain, atk(pull(3)), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }, { e: 'shield', who: 'self', turns: 1 })],
      evade(0, { afterCaptures: 2 }),
    ),
    evolution: form(
      [queen(3)],
      [plain, atk(capture, { e: 'kill', who: 'nearTarget', n: 2 }), atk(self, { e: 'kill', who: 'area3Self', allies: true })],
      evade(1, { every: 4 }),
    ),
  },
};

/**
 * Wujud evolusi bergerak seperti Ratu, dan jurus 1-nya tangkapan polos. Efek yang tadinya menempel di jurus 1
 * pindah ke jurus 2/3 yang punya sasaran; kalau keduanya jurus ke diri sendiri, salah satunya diganti.
 */
function queenFirst([first, second, third]: Form['attacks']): Form['attacks'] {
  const rest = [second, third];
  // Kembali ke petak asal hanya berarti untuk jurus yang berpindah, jadi ikut dibuang.
  const moved = (first.effects ?? []).filter((e) => e.e !== 'return');
  const fits = rest.filter((a) => a.hit.kind !== 'self' && !('kill' in a.hit && a.hit.kill === false))
    .sort((a, b) => (a.effects?.length ?? 0) - (b.effects?.length ?? 0));
  if (moved.length) {
    if (fits.length) {
      const host = fits[0]!;
      const has = new Set((host.effects ?? []).map((e) => JSON.stringify(e)));
      rest[rest.indexOf(host)] = { ...host, effects: [...(host.effects ?? []), ...moved.filter((e) => !has.has(JSON.stringify(e)))] };
    } else {
      // Yang dikorbankan jurus dorong (paling lemah); kalau tidak ada, jurus 2.
      const weak = rest.findIndex((a) => a.effects?.some((e) => e.e === 'push'));
      rest[Math.max(0, weak)] = atk(capture, ...moved);
    }
  }
  return [plain, rest[0]!, rest[1]!];
}

// Urutan jurus baru (lihat order.ts).
for (const [id, rule] of Object.entries(PAWN_RULES)) {
  (rule as { attacks: unknown }).attacks = plainFirst(reorder(id, false, rule.attacks));
  Object.assign(rule.evolution, { move: [queen(7)], attacks: queenFirst(reorder(id, true, rule.evolution.attacks) as unknown as Form['attacks']) });
}
