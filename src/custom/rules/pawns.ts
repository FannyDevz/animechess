// Aturan 30 Pion roster dan wujud evolusinya.
// Efek yang belum bisa dibuat persis disederhanakan; teks kartu dibuat dari data ini (describe.ts),
// jadi yang tampil selalu sama dengan aturan yang berjalan. Penyederhanaan ditandai "Disederhanakan".
import { plainFirst, reorder } from './order.ts';
import {
  AROUND, BACK, BACK_DIAGONAL, DIAGONAL, FORWARD, FORWARD_DIAGONAL, KNIGHT, PAWN, SIDE, STRAIGHT, WITHIN_2,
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
      [pawnMove, step(FORWARD, 2, { mode: 'move', once: 'bunshin' })],
      [plain, atk({ kind: 'self' }, { e: 'clone', turns: 2 }), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 })],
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
      [atk(shoot(FORWARD, 2)), atk(capture, { e: 'push', who: 'nearTarget', dist: 1, n: 1 }), atk(capture, { e: 'kill', who: 'behind' }, { e: 'selfFreeze', turns: 1 })],
      evade(1, { stepBack: true }),
    ),
    evolution: form(
      [queen(3, { over: 1 })],
      [atk(pull(3, false)), atk(shoot(AROUND, 2)), atk(capture, { e: 'kill', who: 'area3Target', n: 2 }, { e: 'selfFreeze', turns: 1 })],
      evade(),
    ),
  },
  anya: {
    // Disederhanakan: "lawan umumkan langkah" → 1 musuh di sebelah target Beku; Ramalan → Beku area.
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1, n: 1 }), atk(capture, { e: 'allyStep' })],
      immune('illusion', 'mind'),
    ),
    evolution: form(
      [queen(1), step(STRAIGHT, 2, { leap: true, mode: 'move' })],
      [{ hit: { kind: 'leap', dirs: STRAIGHT, range: 2 } }, atk(self, { e: 'freeze', who: 'area3Self', turns: 1 }), atk(capture, { e: 'shield', who: 'ally', turns: 1 })],
      evade(2),
    ),
  },
  gon: {
    ...form(
      [pawnMove],
      [plain, atk(shoot(FORWARD, 2)), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 })],
      { p: 'pawnProof', diagonal: true },
    ),
    evolveWhen: [{ allyFalls: 'killua' }],
    evolution: form(
      [step(STRAIGHT, 7), step(DIAGONAL, 1)],
      [atk(capture, { e: 'kill', who: 'area3Target' }), atk(capture, { e: 'kill', who: 'area3Target' }), atk(capture, { e: 'kill', who: 'area3Target' })],
      { p: 'expires', turns: 3, then: 'die' },
    ),
  },
  yuji: {
    ...form(
      [pawnMove, step(SIDE, 1)],
      [plain, atk(capture, { e: 'again' }), atk(capture, { e: 'push', who: 'nearTarget', dist: 2, n: 1 })],
      immune('burn'),
    ),
    evolution: form(
      [queen(3)],
      [atk(capture, { e: 'kill', who: 'nearSelf', n: 1 }), atk(shoot(DIAGONAL, 3)), atk(self, { e: 'freeze', who: 'area3Self', turns: 2 })],
      evade(1, { stepBack: true }),
    ),
  },
  ichigo: {
    ...form(
      [pawnMove, step(FORWARD, { base: 1, per: 'alliesLost', step: 2, max: 2 }, { mode: 'move' })],
      [plain, atk(shoot(FORWARD, 3)), atk(capture, { e: 'again', as: step(STRAIGHT, 2) })],
    ),
    evolution: form(
      [queen(4)],
      [atk(shoot(STRAIGHT, 5)), atk(capture, { e: 'again', as: step(WITHIN_2, 1, { leap: true }) }), atk(shoot(STRAIGHT, 3, { pierce: 2 }))],
      { p: 'loner' },
    ),
  },
  asta: {
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'cleanse', who: 'area3Target' }), atk(capture, { e: 'kill', who: 'behind' })],
      immune('freeze', 'mind'),
    ),
    evolution: form(
      [knight, queen(2)],
      [{ hit: { kind: 'leap', dirs: AROUND, range: 2 } }, atk(near(1, { kill: false }), { e: 'strip', who: 'target' }), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 })],
      immune('effects'),
    ),
  },
  denji: {
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'pull', range: 2 }), atk(capture, { e: 'kill', who: 'nearSelf', n: 1 })],
      { p: 'revive' },
    ),
    evolveWhen: [{ revived: true }],
    evolution: form(
      [queen(3)],
      [atk(pull(4)), atk(capture, { e: 'noRevive' }), atk(capture, { e: 'kill', who: 'nearTarget' })],
      { p: 'revive' },
    ),
  },
  natsu: {
    ...form(
      [pawnMove],
      [plain, atk(shoot(FORWARD, 2, { kill: false }), { e: 'burn', who: 'target' }), atk(capture, { e: 'burn', who: 'nearTarget' })],
      immune('burn'),
    ),
    evolution: form(
      [queen(3)],
      [atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(shoot(STRAIGHT, 5)), atk(capture, { e: 'burn', who: 'area3Target' })],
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
      [atk(self, { e: 'freeze', who: 'area3Self', turns: 1 }), plain, atk(self, { e: 'kill', who: 'area5Self', allies: true }, { e: 'die' })],
      { p: 'pawnProof' },
    ),
  },
  zenitsu: {
    ...form(
      [pawnMove],
      [{ hit: { kind: 'dash', dirs: FORWARD, range: 3 } }, atk(capture, { e: 'return' }), atk(capture, { e: 'kill', who: 'behind' })],
      { p: 'sleepFighter' },
    ),
    evolution: form(
      [step(DIAGONAL, 7), step(STRAIGHT, 1)],
      [
        atk(capture, { e: 'again' }),
        { hit: { kind: 'dash', dirs: DIAGONAL, range: 7, over: 7 } },
        { hit: { kind: 'dash', dirs: DIAGONAL, range: 7, over: 7 } },
      ],
      evade(),
    ),
  },
  lee: {
    ...form(
      [pawnMove, step(FORWARD, { base: 1, per: 'captures', max: 3 }, { mode: 'move' })],
      [plain, atk(capture, { e: 'push', who: 'behind', dist: 2 }), atk(capture, { e: 'kill', who: 'behind' }, { e: 'selfFreeze', turns: 1 })],
    ),
    evolution: form(
      [queen(4)],
      [atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(capture, { e: 'again' }), atk(shoot(STRAIGHT, 3, { pierce: 2 }), { e: 'selfFreeze', turns: 2 })],
      { p: 'expires', turns: 5, then: 'revert' },
    ),
  },
  gohan: {
    // Disederhanakan: Kamehameha Ayah-Anak selalu tembus 1 (tanpa syarat Goku).
    ...form(
      [pawnMove],
      [plain, atk(shoot(FORWARD, 3)), atk(shoot(FORWARD, 5, { pierce: 1 }))],
      { p: 'rage' },
    ),
    evolution: form(
      [queen(4)],
      [atk(capture, { e: 'push', who: 'behind', dist: 2 }), atk(shoot(STRAIGHT, 3), { e: 'kill', who: 'nearTarget', n: 1 }), atk(self, { e: 'kill', who: 'nearSelf' })],
      immune('freeze'),
    ),
  },
  kirito: {
    // Disederhanakan: Switch → kembali ke petak asal; Respawn langsung di dekat petak awal.
    ...form(
      [pawnMove],
      [plain, atk(capture, { e: 'return' }), atk(capture, { e: 'kill', who: 'nearSelf', n: 1 })],
      { p: 'noEvolveKiller' },
    ),
    evolution: form(
      [knight, step(DIAGONAL, 2)],
      [atk(near(2)), atk(capture, { e: 'push', who: 'nearSelf', dist: 1 }), atk(near(1, { kill: false }), { e: 'strip', who: 'target' })],
      { p: 'revive' },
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
      [atk(self, { e: 'burn', who: 'area3Self' }), plain, atk(self, { e: 'selfImmune', turns: 3 })],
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
      [atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(self, { e: 'revive', what: 'piece' }), atk(self, { e: 'push', who: 'area3Self', dist: 2 })],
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
      [atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(shoot(STRAIGHT, 3, { kill: false }), { e: 'freeze', who: 'path', turns: 2 }), atk(pull(4))],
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
      [{ hit: { kind: 'leap', dirs: KNIGHT, range: 1 } }, atk(near(2)), atk(capture, { e: 'noRevive' })],
      evade(),
    ),
  },
  hinata: {
    ...form(
      [pawnMove, step(FORWARD, 2, { leap: true, mode: 'capture' })],
      [plain, atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }), atk(near(2, { dirs: FORWARD_DIAGONAL }))],
      immune('illusion'),
    ),
    evolution: form(
      [queen(2)],
      [atk(capture, { e: 'shield', who: 'self', turns: 1 }), atk(shoot(AROUND, 3)), atk(near(2))],
      { p: 'shieldNear', ally: 'naruto', range: 2 },
    ),
  },
  megumi: {
    // Disederhanakan: Domain → musuh di 3×3 Beku; Tusukan Bayangan → Tembak 2 petak.
    ...form(
      [pawnMove, step(WITHIN_2, 1, { leap: true, mode: 'move', once: 'shadow' })],
      [plain, atk(shoot(DIAGONAL, 2)), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 })],
    ),
    evolution: form(
      [queen(2)],
      [atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1, n: 1 }), atk(shoot(AROUND, 2)), atk(self, { e: 'kill', who: 'area3Self', allies: true }, { e: 'die' })],
      immune('pull'),
    ),
  },
  usopp: {
    // Disederhanakan: "8000 pengikut" → kabur (Mengelak 1× sambil mundur); Pop Green → target Beku 3 giliran.
    ...form(
      [pawnMove, step(BACK, 1, { mode: 'move' })],
      [plain, atk(shoot(DIAGONAL, 3)), atk(shoot(FORWARD, 5), { e: 'burn', who: 'nearTarget', n: 1 })],
      evade(1, { stepBack: true }),
    ),
    evolution: form(
      [queen(1, { mode: 'move' })],
      [atk(capture, { e: 'return' }), atk(shoot(AROUND, 6, { kill: false }), { e: 'freeze', who: 'target', turns: 3 }), atk(shoot(AROUND, 6, { pierce: 1 }))],
      { p: 'overShot' },
    ),
  },
  inosuke: {
    // Disederhanakan: Indra Sentuhan → tidak bisa ditembak dari jauh.
    ...form(
      [pawnMove, step(SIDE, 1)],
      [plain, atk(capture, { e: 'again' }), atk(capture, { e: 'kill', who: 'behind' })],
      { p: 'hidden', range: 2 },
    ),
    evolution: form(
      [knight, queen(2)],
      [atk(near(2)), { hit: { kind: 'leap', dirs: KNIGHT, range: 1 } }, atk(capture, { e: 'push', who: 'area3Target', dist: 1 })],
      immune('push', 'pull'),
    ),
  },
  bakugo: {
    ...form(
      [pawnMove, step(FORWARD, 2, { mode: 'move' })],
      [atk(shoot(FORWARD, 2)), atk(capture, { e: 'push', who: 'nearTarget', dist: 1 }), atk(capture, { e: 'kill', who: 'area3Target', n: 1 }, { e: 'stepBack' })],
      { p: 'freeStep', ally: 'deku', on: 'capture' },
    ),
    evolution: form(
      [queen(3, { over: 7 })],
      [atk(shoot(STRAIGHT, 2, { pierce: 1 })), atk(capture, { e: 'kill', who: 'area3Target', n: 2 }), atk(self, { e: 'kill', who: 'area3Self' }, { e: 'selfFreeze', turns: 2 })],
      immune('freeze'),
    ),
  },
  todoroki: {
    ...form(
      [pawnMove],
      [atk(capture, { e: 'freeze', who: 'behind', turns: 1 }), atk(capture, { e: 'burn', who: 'nearTarget', n: 1 }), atk(shoot(FORWARD, 3), { e: 'freeze', who: 'path', turns: 1 })],
      immune('freeze', 'burn'),
    ),
    evolution: form(
      [queen(3)],
      [atk(shoot(STRAIGHT, 4, { kill: false }), { e: 'freeze', who: 'path', turns: 2 }), atk(shoot(STRAIGHT, 4)), atk(capture, { e: 'burn', who: 'area3Target' })],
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
      [atk(capture, { e: 'push', who: 'nearTarget', dist: 1 }), atk(near(2)), atk(capture, { e: 'selfFreeze', turns: 1 })],
      { p: 'pawnProof' },
    ),
  },
  mob: {
    ...form(
      [pawnMove, queen(1, { mode: 'move' })],
      [atk(near(1, { kill: false }), { e: 'push', who: 'target', dist: 2 }), atk(pull(2)), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 })],
    ),
    evolveWhen: [{ alliesLost: 3 }],
    evolution: form(
      [queen(3, { over: 7 })],
      [atk(self, { e: 'push', who: 'area3Self', dist: 2 }), atk(capture, { e: 'kill', who: 'area3Target', n: 2 }), atk(self, { e: 'freeze', who: 'area5Self', turns: 2 })],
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
      [atk(shoot(STRAIGHT, 7)), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(shoot(DIAGONAL, 7, { kill: false }), { e: 'freeze', who: 'path', turns: 1 })],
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
      [atk(capture, { e: 'push', who: 'behind', dist: 1 }), atk(shoot(STRAIGHT, 3)), atk(self, { e: 'shield', who: 'ally', turns: 2 })],
      immune('freeze'),
    ),
  },
  kaneki: {
    ...form(
      [pawnMove],
      [plain, atk(pull(2)), atk(capture, { e: 'shield', who: 'self', turns: 1 })],
      evade(0, { afterCaptures: 2 }),
    ),
    evolution: form(
      [queen(3)],
      [atk(pull(3, false), { e: 'pull', range: 3 }), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(self, { e: 'kill', who: 'area3Self', allies: true })],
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
