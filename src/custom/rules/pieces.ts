// Aturan Kuda, Gajah, Benteng, dan Ratu roster. Gerak dasar: Kuda lompat L, Gajah diagonal + 1 petak lurus,
// Benteng lurus maks 4 petak, Ratu segala arah maks 3 petak. Efek yang belum bisa dibuat persis disederhanakan ("Disederhanakan").
import { plainFirst, reorder } from './order.ts';
import {
  AROUND, DIAGONAL, DOUBLE_KNIGHT, KNIGHT, STRAIGHT, WITHIN_2, WITHIN_3,
  type Attack, type Effect, type Hit, type Passive, type Pattern, type PieceRule, type Step,
} from './spec.ts';

const step = (dirs: readonly Step[], range: Pattern['range'] = 1, more: Partial<Pattern> = {}): Pattern => ({ dirs, range, ...more });
const knight = step(KNIGHT, 1, { leap: true });
const bishop = [step(DIAGONAL, 7), step(STRAIGHT, 1)];
const queen = step(AROUND, 3);
const rook = (range: Pattern['range'] = 4, dirs: readonly Step[] = STRAIGHT) => step(dirs, range);

const capture: Hit = { kind: 'capture' };
const shoot = (dirs: readonly Step[], range: number, more: { pierce?: number; over?: number; kill?: false; orStrip?: true } = {}): Hit => ({ kind: 'shoot', dirs, range, ...more });
/** Tembak sejauh lompatan Kuda. */
const knightShot = (kill?: false): Hit => shoot(KNIGHT, 1, kill === false ? { kill } : {});
const self: Hit = { kind: 'self' };
const atk = (hit: Hit, ...effects: Effect[]): Attack => (effects.length ? { hit, effects } : { hit });
const plain = atk(capture);
const ALL = 7; // tembus/melewati semua bidak di garis

const immune = (...to: Extract<Passive, { p: 'immune' }>['to']): Passive => ({ p: 'immune', to });
const evade = (n = 1, more: Partial<Extract<Passive, { p: 'evade' }>> = {}): Passive => ({ p: 'evade', n, ...more });
const rule = (move: Pattern[], attacks: PieceRule['attacks'], ...passives: Passive[]): PieceRule => ({ move, attacks, passives });

/** Karakter wanita di roster, untuk pasif Gentleman Sanji. */
const WOMEN = ['anya', 'hinata', 'sakura', 'rem', 'yor', 'nezuko', 'mikasa', 'yoruichi', 'shinobu', 'frieren', 'rukia', 'megumin', 'tatsumaki', 'robin', 'makima', 'erza', 'yumeko'];

export const PIECE_RULES: Record<string, PieceRule> = {
  // ----- Kuda -----
  levi: rule(
    [knight],
    [atk(capture, { e: 'again', as: knight }), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }, { e: 'again', as: knight })],
    immune('freeze', 'push'),
  ),
  killua: rule(
    [knight, step(AROUND, 1)],
    [atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }), atk(capture, { e: 'return' }), atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }, { e: 'again', as: knight })],
    evade(),
  ),
  zoro: rule(
    [knight, step(DOUBLE_KNIGHT, 1, { leap: true, once: 'buta' })],
    [plain, atk(capture, { e: 'push', who: 'nearTarget', dist: 1 }), atk(capture, { e: 'kill', who: 'area3Target', n: 2 })],
    evade(),
  ),
  mikasa: rule(
    // Disederhanakan: "lompat L lalu 1 lurus" → lompat L atau 1 petak lurus.
    [knight, step(STRAIGHT, 1)],
    [plain, atk(capture, { e: 'return' }), atk(knightShot(), { e: 'again', as: knight })],
    { p: 'avenge', every: 3 },
  ),
  minato: rule(
    // Disederhanakan: petak bertanda → teleport ke petak mana pun dalam 2 petak, sekali tiap 3 giliran.
    [knight, step(WITHIN_2, 1, { leap: true, mode: 'move', once: 'hiraishin', every: 3 })],
    [plain, atk(capture, { e: 'return' }), { hit: { kind: 'dash', dirs: AROUND, range: 4, over: ALL } }],
    evade(),
  ),
  sanji: rule(
    [knight, step(STRAIGHT, 2, { over: ALL })],
    [plain, atk(capture, { e: 'burn', who: 'nearTarget', n: 1 }), atk(capture, { e: 'burn', who: 'nearTarget' })],
    { p: 'spare', ids: WOMEN, label: 'women' },
  ),
  yoruichi: rule(
    [knight, step(STRAIGHT, 3)],
    [plain, atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1 }), atk(capture, { e: 'kill', who: 'area3Target', n: 1 }, { e: 'freeze', who: 'area3Target', turns: 1 })],
    // Disederhanakan: Wujud Kucing → Mengelak 1×.
    evade(),
  ),
  toji: rule(
    [knight, step(DIAGONAL, 2)],
    [plain, atk(capture, { e: 'cleanse', who: 'nearTarget' }, { e: 'strip', who: 'nearTarget' }), atk(capture, { e: 'push', who: 'nearTarget', dist: 2 })],
    immune('mind', 'illusion'),
  ),
  hisoka: rule(
    [knight],
    // Disederhanakan: Bungee Gum → target Beku 2 giliran; Pesulap → Mengelak 1×.
    [atk(knightShot(), { e: 'freeze', who: 'nearTarget', turns: 1, n: 1 }, { e: 'push', who: 'nearTarget', dist: 1, n: 1, inward: true }), atk(knightShot(false), { e: 'freeze', who: 'target', turns: 2 }), atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1, n: 1, illusion: true })],
    evade(),
  ),
  shinobu: rule(
    [knight, step(DIAGONAL, 1)],
    [atk(knightShot(false), { e: 'burn', poison: true, who: 'target' }), atk(capture, { e: 'return' }), atk(knightShot(), { e: 'burn', poison: true, who: 'nearTarget', n: 1 }, { e: 'again', as: knight })],
    // Tubuh Beracun: yang membunuhnya terkena racun (Bakar).
    { p: 'burnAttacker', poison: true },
  ),

  // ----- Gajah -----
  gojo: rule(
    bishop,
    [atk(capture), atk(shoot(AROUND, 3), { e: 'push', who: 'behind', dist: 2 }), atk(shoot(DIAGONAL, 4, { pierce: ALL }))],
    evade(1, { every: 6 }),
  ),
  frieren: rule(
    bishop,
    // Perisai menahan serangan langsung, selfImmune menahan jurus area dan status.
    [atk(capture), atk(self, { e: 'shield', who: 'self', turns: 3 }, { e: 'selfImmune', turns: 3 }), atk(capture, { e: 'kill', who: 'area3Target', n: 1 })],
    // Disederhanakan: Mana Tersembunyi → tidak bisa ditembak dari jauh.
    { p: 'hidden', range: 2 },
  ),
  rukia: rule(
    bishop,
    [plain, atk(shoot(DIAGONAL, 3, { kill: false }), { e: 'freeze', who: 'target', turns: 2 }), atk(capture, { e: 'freeze', who: 'area3Target', turns: 2 })],
    // Disederhanakan: Suhu Absolut → kebal Beku.
    immune('freeze'),
  ),
  megumin: rule(
    [step(DIAGONAL, 7), step(STRAIGHT, 1, { mode: 'move' })],
    [
      plain,
      // Kabur: selama 2 giliran, serangan ke dirinya luput karena ia lari diagonal.
      atk({ kind: 'self' }, { e: 'escape', turns: 2 }),
      atk({ kind: 'zone', dirs: DIAGONAL, range: 7 }, { e: 'kill', who: 'area3Target', allies: true }, { e: 'selfFreeze', turns: 2 }),
    ],
    { p: 'cooldown', turns: 5, only: 2 },
  ),
  itachi: rule(
    [...bishop, step(STRAIGHT, 2)],
    [
      atk(capture, { e: 'burn', who: 'nearTarget', n: 1 }),
      atk(shoot(DIAGONAL, 7, { kill: false }), { e: 'freeze', who: 'target', turns: 3, illusion: true }),
      atk(shoot(DIAGONAL, 3, { kill: false }), { e: 'burn', who: 'target', black: true }, { e: 'burn', who: 'nearTarget', black: true }),
    ],
    evade(),
  ),
  kakashi: rule(
    bishop,
    // Disederhanakan: Kamui → Tembak diagonal; Sharingan → Mengelak 1×. Peniru: salin jurus Gajah musuh pilihan, 1× pakai.
    [plain, atk(shoot(DIAGONAL, 7)), { ...atk({ kind: 'copy' }, { e: 'copy' }), cost: 1 }], // total = 1 + energi jurus yang dipinjam
    evade(),
  ),
  mustang: rule(
    bishop,
    [plain, atk(capture, { e: 'burn', who: 'nearTarget', n: 2 }), atk(capture, { e: 'burn', who: 'area3Target' })],
    // Disederhanakan: Hujan (lempar koin) → kebal Bakar.
    immune('burn'),
  ),
  tatsumaki: rule(
    [step(DIAGONAL, 7, { over: ALL }), step(STRAIGHT, 1)],
    [
      atk(capture, { e: 'push', who: 'nearTarget', dist: 2 }),
      atk(self, { e: 'pull', range: 4 }, { e: 'pull', range: 4 }),
      atk(self, { e: 'push', who: 'area3Self', dist: 2 }),
    ],
    { p: 'shotProof' },
  ),
  kurapika: rule(
    [...bishop, step(AROUND, 3, { once: 'emperor', every: 6 })],
    [plain, atk(shoot(DIAGONAL, 3, { kill: false }), { e: 'freeze', who: 'target', turns: 3 }), atk(shoot(DIAGONAL, 3, { kill: false }), { e: 'disarm', who: 'target' }, { e: 'seal', who: 'target' })],
    immune('mind'),
  ),
  robin: rule(
    bishop,
    [plain, atk({ kind: 'zone', dirs: AROUND, range: 4 }, { e: 'freeze', who: 'area3Target', turns: 2, n: 2 }), atk(capture, { e: 'push', who: 'area3Target', dist: 1 })],
    // Disederhanakan: Arkeolog → kebal Kontrol Pikiran dan Ilusi.
    immune('mind', 'illusion'),
  ),

  // ----- Benteng -----
  saitama: rule(
    [rook()],
    [plain, atk(capture, { e: 'push', who: 'nearTarget', dist: 2 }), atk(shoot(STRAIGHT, 7, { pierce: ALL }))],
    immune('push', 'pull'),
    { p: 'spare', ids: 'pawns', label: 'pawns' },
  ),
  goku: rule(
    // Disederhanakan: Spirit Bomb tanpa persiapan; Saiyan → jarak bertambah tiap tangkapan + Mengelak 1×.
    [rook({ base: 4, per: 'captures', max: 6 }), step(AROUND, 1, { toAllies: true, mode: 'move', once: 'instant', every: 5 })],
    [atk(capture, { e: 'push', who: 'behind', dist: 1 }), atk(shoot(STRAIGHT, 5, { over: 1 })), atk({ kind: 'zone', dirs: AROUND, range: 6 }, { e: 'kill', who: 'area3Target' })],
    evade(),
  ),
  eren: rule(
    [rook()],
    [plain, atk(capture, { e: 'push', who: 'nearTarget', dist: 1, from: 'target' }, { e: 'shield', who: 'nearSelf', turns: 1 }), atk(shoot(STRAIGHT, 4, { pierce: ALL }), { e: 'selfFreeze', turns: 2 })],
    evade(1, { every: 6 }),
  ),
  vegeta: rule(
    [rook()],
    [atk(shoot(STRAIGHT, 4)), atk(capture, { e: 'kill', who: 'area3Target', n: 1 }), atk(shoot(STRAIGHT, 7, { pierce: 2 }), { e: 'selfFreeze', turns: 1 })],
    { p: 'freeStep', ally: 'goku', on: 'capture' },
  ),
  allmight: rule(
    [rook(), step(AROUND, 1, { toAllies: true, mode: 'move', once: 'rescue', every: 3 })],
    [plain, atk(capture, { e: 'push', who: 'behind', dist: 2 }), atk(capture, { e: 'kill', who: 'area3Target', n: 2 }, { e: 'selfFreeze', turns: 2 })],
    { p: 'aura', to: 'freeze' },
  ),
  whitebeard: rule(
    [rook(3)],
    [plain, atk(shoot(STRAIGHT, 5), { e: 'push', who: 'nearTarget', dist: 1 }), atk(self, { e: 'push', who: 'area5Self', dist: ALL })],
    // Disederhanakan: Ayah → Perisai 1 giliran saat sekutu di sebelahnya gugur.
    { p: 'grief' },
  ),
  kenpachi: rule(
    [rook(4, [[1, 0], [-1, 0], [0, 1]])],
    [plain, atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(shoot(STRAIGHT, 5, { pierce: ALL }))],
    // Disederhanakan: Penutup Mata → bertahan 1×.
    evade(),
  ),
  escanor: rule(
    [rook({ day: 4, night: 1 })],
    [plain, atk(shoot(STRAIGHT, 4), { e: 'burn', who: 'nearTarget', n: 1 }), atk(shoot(STRAIGHT, 3, { pierce: ALL }))],
    immune('mind'),
  ),
  reiner: rule(
    [rook(3)],
    [atk(capture, { e: 'push', who: 'behind', dist: 1 }), atk(self, { e: 'shield', who: 'self', turns: 2 }), atk(shoot(STRAIGHT, 3, { pierce: ALL }))],
    { p: 'pawnProof' },
  ),
  guy: rule(
    [rook()],
    [plain, atk(shoot(STRAIGHT, 3, { pierce: 1 })), atk(shoot(STRAIGHT, 5, { pierce: ALL }), { e: 'disarm', who: 'self' })],
    // Disederhanakan: Guru Lee → langkah gratis saat Rock Lee sekutu menangkap.
    { p: 'freeStep', ally: 'lee', on: 'capture' },
  ),

  // ----- Ratu -----
  sasuke: rule(
    // Disederhanakan: Amenotejikara (tukar posisi) → lompat ke petak kosong dalam 3 petak, 1× tiap 4 giliran.
    [queen, step(WITHIN_3, 1, { leap: true, mode: 'move', once: 'amenotejikara', every: 4 })],
    // Disederhanakan: Kirin tanpa giliran persiapan.
    [plain, atk(shoot(AROUND, 3), { e: 'burn', who: 'nearTarget', n: 1, black: true }), atk(shoot(STRAIGHT, 4, { pierce: ALL }))],
    evade(1, { every: 6 }),
  ),
  subaru: rule(
    [queen],
    [plain, atk({ kind: 'pull', range: 3, kill: false }), atk(self, { e: 'confuse', who: 'area5Self', turns: 2 })],
    // Disederhanakan: Return by Death → langkah pembunuhnya dibatalkan (penyerang tetap di tempat), tanpa batas.
    evade(Infinity),
  ),
  luffy: rule(
    [queen, step(STRAIGHT, 5, { mode: 'capture' })],
    [atk(shoot(STRAIGHT, 3), { e: 'burn', who: 'nearTarget' }), atk(capture, { e: 'again', as: step(AROUND, 2) }), atk(capture, { e: 'kill', who: 'area3Target', n: 2 })],
    // Disederhanakan: Tubuh Karet → kebal semua Tembak.
    { p: 'shotProof' },
  ),
  sukuna: rule(
    [queen],
    // Disederhanakan: Malevolent Shrine tanpa cooldown (dibatasi biaya energinya).
    [atk(shoot(STRAIGHT, 4)), atk(capture, { e: 'kill', who: 'nearTarget', n: 1 }), atk(self, { e: 'kill', who: 'area5Self' })],
    immune('burn', 'freeze'),
  ),
  madara: rule(
    [queen],
    [
      atk(capture),
      atk(shoot(AROUND, 3), { e: 'push', who: 'nearTarget', dist: 1, from: 'target' }),
      atk({ kind: 'zone', dirs: AROUND, range: 7 }, { e: 'kill', who: 'area3Target', allies: true }),
    ],
    immune('illusion'),
  ),
  meliodas: rule(
    [queen],
    // Full Counter: 3 giliran lawan, setiap serangan yang mengenainya dipantulkan.
    [plain, atk(self, { e: 'counter', turns: 3 }), atk(capture, { e: 'kill', who: 'area3Target', n: 2 })],
    evade(),
  ),
  anos: rule(
    [queen],
    // Disederhanakan: Venuzdonoa → Tembak musuh mana pun dalam garis tanpa batas.
    [atk(capture, { e: 'push', who: 'nearTarget', dist: 1 }), atk(self, { e: 'revive', what: 'chosen' }), atk(shoot(AROUND, 7, { pierce: 2, orStrip: true }))],
    { p: 'revive' },
  ),
  makima: rule(
    [queen],
    // Disederhanakan: Kendali → Tarik 1 musuh dalam 3 petak ke sebelah Makima.
    [atk(capture, { e: 'freeze', who: 'nearTarget', turns: 1, n: 1 }), atk({ kind: 'pull', range: 3, kill: false }), atk(shoot(AROUND, 1, { kill: false }), { e: 'convert', who: 'target' })],
    { p: 'scapegoat' },
  ),
  erza: rule(
    [queen, knight],
    [plain, atk(shoot(AROUND, 3, { pierce: 1 })), atk(capture, { e: 'kill', who: 'behind', depth: 3 }, { e: 'push', who: 'nearTarget', dist: 1 })],
    // Disederhanakan: Armor Adamantine → Mengelak 1× tiap 5 giliran.
    evade(1, { every: 5 }),
  ),
  gilgamesh: rule(
    [queen],
    [atk(capture, { e: 'push', who: 'behind', dist: 2 }), atk(shoot(AROUND, 4, { kill: false }), { e: 'freeze', who: 'target', turns: 3, chain: true }), atk(shoot(STRAIGHT, 7, { pierce: ALL }))],
    immune('mind'),
  ),

  // ----- Panggilan -----
  /** Death Knight panggilan Ainz: 1 petak segala arah, tanpa jurus khusus. */
  deathknight: rule([step(AROUND, 1)], [plain, plain, plain]),
};

// Urutan jurus baru (lihat order.ts).
for (const [id, rule] of Object.entries(PIECE_RULES)) (rule as { attacks: unknown }).attacks = plainFirst(reorder(id, false, rule.attacks));

/** Biaya Serangan 2 dan 3 para Kuda, Gajah, Benteng, dan Ratu, disetel menurut kekuatan (energi maksimal 10). Kakashi disetel di atas. */
const SKILL_COST: Record<string, [number, number]> = {
  // Kuda
  levi: [3, 6], killua: [2, 5], mikasa: [2, 5], zoro: [3, 7], minato: [2, 4], sanji: [3, 5], yoruichi: [3, 6], toji: [3, 4], hisoka: [2, 5], shinobu: [3, 6],
  // Gajah
  gojo: [3, 5], frieren: [3, 4], rukia: [2, 4], megumin: [2, 6], itachi: [3, 6], mustang: [3, 6], tatsumaki: [2, 4], kurapika: [3, 5], robin: [3, 4],
  // Ratu
  sasuke: [3, 5], subaru: [2, 4], luffy: [3, 6], sukuna: [2, 8], madara: [3, 7], meliodas: [3, 6],
  anos: [4, 7], makima: [2, 6], erza: [3, 6], gilgamesh: [3, 7],
  // Benteng
  saitama: [2, 6], goku: [2, 7], whitebeard: [3, 5], vegeta: [2, 5], kenpachi: [3, 5],
  eren: [3, 5], allmight: [2, 6], escanor: [3, 4], reiner: [2, 4], guy: [2, 4],
};
for (const [id, [second, third]] of Object.entries(SKILL_COST)) {
  const [first, a, b] = PIECE_RULES[id].attacks;
  PIECE_RULES[id].attacks = [first, { ...a, cost: second }, { ...b, cost: third }];
}
