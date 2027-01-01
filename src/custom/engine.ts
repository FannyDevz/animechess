// Aturan mode Custom. Murni (state masuk, state baru keluar) supaya bisa dipakai bot dan server.
// Bidak bawaan memakai jurus lama (characterOf). Pion roster memakai aturan dari rules/pawns.ts:
// gerak sendiri, tiga serangan bergiliran (biaya energi sesuai kekuatannya, lihat attackCost), pasif, dan wujud evolusi.
import { characterOf, heroAt, type Hero, type Lineup, type PieceType, uniformLineup, type Variant } from './characters.ts';
import { PAWN_RULES } from './rules/pawns.ts';
import { PIECE_RULES } from './rules/pieces.ts';
import { DEATH_NOTE_TURNS, KING_RULES, SUMMON_TURNS, WALL_TURNS, type KingRule } from './rules/kings.ts';
import {
  AROUND, attackCost, BACK, DIAGONAL, KNIGHT, STRAIGHT,
  type Attack, type Effect, type Form, type Passive, type Pattern, type Status, type Step, type Who,
} from './rules/spec.ts';

export type Color = 'w' | 'b';

export interface Piece {
  id: number;
  type: PieceType;
  color: Color;
  square: string;
  home: string;
  /** Pernah meninggalkan petak awal (untuk rokade). */
  moved?: boolean;
  shielded: boolean;
  frozen: boolean;
  revived: boolean;
  /** Pion yang sudah sampai ujung (Benteng, atau wujud evolusi untuk Pion roster); untuk tampilan. */
  promoted?: boolean;
  /** Id karakter roster ('' atau kosong = bawaan). Untuk Ratu bisa juga id Hero. */
  hero?: string;
  /** Serangan berikutnya: 0, 1, atau 2 (Serangan 1–3). */
  tier?: number;
  evolved?: boolean;
  /** Sisa giliran pemiliknya untuk Beku, Perisai, Kebal, dan Bakar (mati saat habis). */
  freezeLeft?: number;
  /** Beku karena rantai (Enkidu): rantainya terlihat selama beku. */
  chained?: boolean;
  /** Beku karena ilusi (genjutsu): tampilannya berbeda dari es. */
  illusion?: boolean;
  /** Sisa giliran Bingung (Shamak). */
  confused?: number;
  shieldLeft?: number;
  /** Karakter pemberi Perisai; menentukan tampilannya di petak (zirah Reiner, kristal Eren). */
  shieldSkin?: string;
  /** Karakter yang membekukan ("id" atau "id+"), untuk tanda beku sesuai jurusnya. */
  freezeSkin?: string;
  /** Sisa giliran lawan selama Full Counter: serangan yang mengenainya dipantulkan. */
  counterLeft?: number;
  /** Kabur: selama sisa giliran ini, serangan ke bidak ini luput karena ia lari ke petak diagonal. */
  escapeLeft?: number;
  immuneLeft?: number;
  burnLeft?: number;
  /** Bakar dari Amaterasu: apinya hitam. */
  blackFire?: boolean;
  /** Bakar berwujud racun (Shinobu): aturannya sama, tampilannya lain. */
  venom?: boolean;
  /** Penghitung pemakaian pasif dan gerak sekali pakai. */
  used?: Record<string, number>;
  captures?: number;
  /** Jumlah sekutu gugur saat bidak ini berevolusi (untuk jarak yang bertambah). */
  mark?: number;
  evolvedPly?: number;
  /** Giliran (ply) terakhir bidak ini bertindak. */
  actedPly?: number;
  /** Pasif sudah dihapus musuh. */
  stripped?: boolean;
  /** Tidak bisa menangkap lagi (Judgment Chain). */
  disarmed?: boolean;
  /** Jurus dan pasifnya disegel (Judgment Chain). */
  sealed?: boolean;
  /** Tidak bisa berevolusi lagi. */
  noEvolve?: boolean;
  evolveNow?: boolean;
  /** Tembok Edward: hilang saat ply mencapai nilai ini. Tidak bisa bergerak, ditangkap, atau dilewati. */
  wall?: number;
  /** Panggilan (Death Knight): hilang saat ply mencapai nilai ini. */
  summonEnd?: number;
  /** Kage Bunshin: klon hilang pada ply ini; `cloneOf` = id aslinya. */
  clone?: number;
  cloneOf?: number;
  /** Death Note: mati saat hitungan ini habis (giliran pemiliknya). */
  doomLeft?: number;
  /** Sudah pernah kena Geass. */
  geassed?: boolean;
  /** Petak bertanda kunai (Minato). */
  marks?: string[];
  /** Tangkapan sejak maju jauh terakhir (Rock Lee), jatah maju 2 petak (Ichigo), Serangan 3 gratis (Gohan). */
  momentum?: number;
  surge?: boolean;
  raging?: boolean;
  /** Giliran beku berturut-turut di sebelah Rukia. */
  iced?: number;
  /** Id penyerang yang tidak bisa lagi mengenainya (Sharingan Kakashi). */
  seen?: number[];
  /** Karakter musuh gugur yang disalin Predator Rimuru: serangan dan pasifnya ikut dipakai bidak ini. */
  copied?: { type: PieceType; hero: string; evolved: boolean; once?: true }; // once: salinan jurus Kakashi, habis sesudah dipakai
  basic?: true; // varian catur biasa: hanya gerak catur dan Serangan 1 polos, tanpa jurus dan pasif
}

export interface State {
  pieces: Piece[];
  turn: Color;
  energy: Record<Color, number>;
  fallenPawns: Record<Color, number>;
  heroes: Record<Color, Hero>;
  ply: number;
  winner: Color | 'draw' | null;
  /** Jumlah sekutu yang gugur per tim. */
  lost: Record<Color, number>;
  /** Bidak gugur yang masih bisa dihidupkan kembali, terbaru di akhir. */
  fallen: Piece[];
  /** Gerak tambahan yang sedang berlangsung: salah satu bidak ini boleh gerak sekali lagi (tanpa menangkap). */
  bonus?: { ids: number[]; as?: Pattern };
  /** Bidak yang menunggu giliran hidup lagi. */
  later?: { piece: Piece; ply: number }[];
  /** Pion tim ini tidak bisa bergerak satu giliran (Usopp). */
  halted?: Color;
  /** Langkah berikutnya tim ini boleh dilanjutkan sekali lagi (Lelouch). */
  twice?: Color;
  /** Great Sage: `before` terisi = langkah barusan bisa dibatalkan. */
  sage?: { color: Color; before?: State };
  /** Aksi yang dilarang di giliran ini (Return by Death). */
  banned?: string[];
  rewind?: number[];
  /** Ply terakhir tiap tim kehilangan bidak (untuk gugur beruntun). */
  lostPly?: Partial<Record<Color, number>>;
  /** Tim yang tidak boleh memakai Kemampuan Raja pada gilirannya kali ini (dipakai saat Kemampuan Raja aktif). */
  jammed?: Color;
  /** Tim yang kehilangan giliran berikutnya (dadu Yumeko, The World Dio). */
  skipNext?: Color;
  /** Aksi barusan tidak menghabiskan giliran (The World). */
  free?: boolean;
  /** Tim yang waktunya sedang berhenti (The World); dipakai tampilan untuk membekukan seluruh bidaknya. */
  timeStop?: Color;
  /** Cheat unlimitedGiliran(): Kemampuan Raja tim ini siap di setiap giliran. */
  freeKing?: Color[];
  /** Cheat unlimitedSubaru(): Return by Death tim ini tanpa jeda. */
  freeRewind?: Color[];
  /** Pasif yang terpicu di aksi terakhir; dipakai tampilan untuk memberi efek. */
  procs?: { square: string; hero: string; evolved: boolean }[];
  /** Petak yang baru dilompati Pion, bisa ditangkap en passant tepat di giliran berikutnya. */
  enPassant?: { square: string; ply: number };
  /** Aksi berturut-turut tanpa tangkapan dan tanpa gerak Pion (aturan 50 langkah). */
  quiet?: number;
  /** Berapa kali tiap posisi sudah muncul sejak tangkapan atau gerak Pion terakhir. */
  seen?: Record<string, number>;
  drawBy?: 'stalemate' | 'repetition' | 'fifty';
  /** Hasil dadu Yumeko terakhir, untuk riwayat. */
  roll?: number[];
}

/**
 * Jurus roster: Serangan 1 otomatis (tanpa `tier`) setiap kali bidak menangkap lewat gerak biasa. Serangan 2 dan 3 adalah
 * jurus spesial yang dipilih sendiri (`tier` 1 atau 2) dan memakai energi. `tier` -1 = tangkapan biasa tanpa efek.
 */
export type Action =
  | { kind: 'move'; from: string; to: string; tier?: number }
  | { kind: 'skill'; from: string; targets: string[] }
  /** Serangan roster yang bukan tangkapan biasa (tembak, tarik, area, ...). */
  | { kind: 'attack'; from: string; targets: string[]; tier?: number }
  /** Melewatkan gerak tambahan. */
  | { kind: 'pass'; from: string };

export const MAX_ENERGY = 50;
export const MAX_PLY = 300;
const IMMORTAL_REWARD = 3;
const BURN_TURNS = 2;
const WATER = ['tanjiro'];

const FILES = 'abcdefgh';

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const forward = (c: Color) => (c === 'w' ? 1 : -1);
const coords = (s: string): [number, number] => [FILES.indexOf(s[0]), Number(s[1]) - 1];
const lastRank = (c: Color) => (c === 'w' ? '8' : '1');
/** Arah relatif pemilik (maju = ke arah lawan) menjadi arah papan. */
const rel = (c: Color, [dx, dy]: Step): Step => [dx, dy * forward(c)];
const distance = (a: string, b: string) => {
  const [ax, ay] = coords(a);
  const [bx, by] = coords(b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
};
/** Arah satuan dari a ke b. */
const toward = (a: string, b: string): Step => {
  const [ax, ay] = coords(a);
  const [bx, by] = coords(b);
  return [Math.sign(bx - ax), Math.sign(by - ay)];
};

export const ALL_SQUARES = [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}`));

export function offset(square: string, [dx, dy]: Step): string | null {
  const [x, y] = coords(square);
  return x + dx >= 0 && x + dx < 8 && y + dy >= 0 && y + dy < 8 ? `${FILES[x + dx]}${y + dy + 1}` : null;
}

export const pieceAt = (state: State, square: string) => state.pieces.find((p) => p.square === square);

export function newGame(heroes: Record<Color, Hero> = { w: 'penyihir', b: 'penyihir' }, lineups?: Record<Color, Lineup>, variant: Variant = 'free'): State {
  const back: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const pieces: Piece[] = [];
  const add = (type: PieceType, color: Color, square: string) => {
    const piece: Piece = { id: pieces.length, type, color, square, home: square, shielded: false, frozen: false, revived: false };
    const lineup = lineups && (variant === 'role' ? uniformLineup(lineups[color]) : lineups[color]);
    const hero = lineup ? heroAt(lineup, type, square) : '';
    if (hero) piece.hero = hero;
    if (variant === 'basic') piece.basic = true;
    pieces.push(piece);
  };
  [...FILES].forEach((f, i) => {
    add(back[i], 'w', `${f}1`);
    add('p', 'w', `${f}2`);
    add('p', 'b', `${f}7`);
    add(back[i], 'b', `${f}8`);
  });
  return {
    pieces, turn: 'w', energy: { w: 1, b: 0 }, fallenPawns: { w: 0, b: 0 }, heroes, ply: 0, winner: null,
    lost: { w: 0, b: 0 }, fallen: [],
  };
}

// ----- Aturan roster -----

/** Aturan milik bidak itu sendiri (gerak dan evolusinya), atau undefined untuk bidak bawaan. */
export function ownForm(piece: Piece): Form | undefined {
  const form = heroForm(piece);
  return form && piece.basic ? BASIC_FORM : form;
}

const PLAIN: Attack = { hit: { kind: 'capture' } };
const BASIC_FORM: Form = { move: [], attacks: [PLAIN, PLAIN, PLAIN], passives: [] };

function heroForm(piece: Piece): Form | undefined {
  if (!piece.hero) return undefined;
  if (piece.type === 'p') {
    const rule = PAWN_RULES[piece.hero];
    return rule && (piece.evolved ? rule.evolution : rule);
  }
  return piece.type === 'k' ? undefined : PIECE_RULES[piece.hero];
}

/** Aturan yang berlaku: gerak sendiri, ditambah serangan dan pasif salinan Predator kalau ada. */
export function formOf(piece: Piece): Form | undefined {
  const own = ownForm(piece);
  const donor = piece.copied && ownForm({ ...piece, ...piece.copied });
  if (!donor) return own;
  // Pasif berbatas waktu tidak ikut disalin, supaya salinan tidak membunuh penerimanya.
  return { move: own?.move ?? [], attacks: donor.attacks, passives: [...(own?.passives ?? []), ...(piece.copied!.once ? [] : donor.passives.filter((p) => p.p !== 'expires'))] };
}

/** Karakter pemilik serangan yang sedang dipakai bidak ini. */
export const attackerOf = (piece: Piece) => piece.copied ?? { hero: piece.hero ?? '', evolved: !!piece.evolved };

/** Aturan Raja roster, atau undefined. */
export const kingRuleOf = (piece: Piece): KingRule | undefined => (piece.type === 'k' && piece.hero && !piece.basic ? KING_RULES[piece.hero] : undefined);

const passivesOf = (piece: Piece): Passive[] =>
  piece.stripped ? [] : [...(formOf(piece)?.passives ?? kingRuleOf(piece)?.passives ?? [])];
const has = <K extends Passive['p']>(piece: Piece, kind: K) =>
  passivesOf(piece).find((p): p is Extract<Passive, { p: K }> => p.p === kind);

/** Apakah bidak ini kebal terhadap status dari lawan (dipakai papan uji katalog). */
export const immuneTo = (state: State, piece: Piece, status: Status) => resists(state, piece, status, piece.color === 'w' ? 'b' : 'w');

/** Serangan berikutnya sebuah bidak roster, dan apakah energinya cukup. */
export function nextAttack(state: State, piece: Piece) {
  return attackInfo(state, piece, piece.tier ?? 0);
}

export interface AttackInfo { tier: number; attack: Attack; cost: number; ready: boolean }

/** Ketiga serangan sebuah bidak roster beserta biaya dan kesiapannya (energi cukup, tidak dibungkam). */
export const attackOptions = (state: State, piece: Piece): AttackInfo[] =>
  (piece.basic ? [] : formOf(piece)?.attacks ?? []).map((_, tier) => attackInfo(state, piece, tier)!);

/** Salinan state dengan serangan yang dipilih untuk bidak di `from`. */
export function withTier(state: State, from: string, tier: number): State {
  const next = clone(state);
  const piece = pieceAt(next, from);
  if (piece) piece.tier = tier;
  return next;
}

function attackInfo(state: State, piece: Piece, tier: number): AttackInfo | null {
  const form = formOf(piece);
  if (!form || !form.attacks[tier]) return null;
  const cost = attackCost(form.attacks[tier], tier, form.passives.some((p) => p.p === 'cooldown'));
  const hushed = tier === 2 && state.pieces.some((p) => p.color !== piece.color && distance(p.square, piece.square) === 1 && has(p, 'hush'));
  const price = tier === 2 && piece.raging ? 0 : cost;
  const locked = tier === 1 && !!has(piece, 'eyepatch') && !piece.used?.[formKey(piece, 'evade')];
  return { tier, attack: form.attacks[tier], cost: price, ready: state.energy[piece.color] >= price && !hushed && !locked && !((piece.sealed || piece.summonEnd || piece.clone) && tier > 0) }; // klon & Death Knight hanya tangkapan biasa
}

const VALUE: Record<PieceType, number> = { p: 100, n: 320, b: 340, r: 380, q: 800, k: 2000 };
export const valueOf = (piece: Piece) => (piece.wall ? 0 : piece.summonEnd ? 250 : piece.evolved ? 650 : VALUE[piece.type]);
const byValue = (a: Piece, b: Piece) => valueOf(b) - valueOf(a) || a.square.localeCompare(b.square);

const neighbors = (square: string) => AROUND.map((s) => offset(square, s)).filter((s): s is string => !!s);
const alliesOf = (state: State, piece: Piece) => state.pieces.filter((p) => p.color === piece.color && p.id !== piece.id);

/** Apakah tim `color` punya bidak yang bisa melihat yang disembunyikan di `square`. */
export const senses = (state: State, color: Color, square: string): boolean =>
  state.pieces.some((p) => p.color === color && distance(p.square, square) <= (has(p, 'sense')?.range ?? -1));

export const hasPassive = (piece: Piece, kind: Passive['p']): boolean => !!has(piece, kind);

/** Perisai, termasuk perisai dari pasif (Hinata dekat Naruto). */
export function isShielded(state: State, piece: Piece): boolean {
  if (piece.shielded) return true;
  const near = has(piece, 'shieldNear');
  return !!near && alliesOf(state, piece).some((a) => a.hero === near.ally && distance(a.square, piece.square) <= near.range);
}

/** Pasif `firstImmune`: menolak sekali saja, lalu habis. */
function firstImmune(state: State, target: Piece, status: Status): boolean {
  if (!has(target, 'firstImmune')?.to.includes(status) || target.used?.[`first:${status}`]) return false;
  use(target, `first:${status}`);
  proc(state, target);
  return true;
}

/** Benar kalau efek `status` (null = efek musuh apa pun) dari tim `source` ditolak `target`. */
function resists(state: State, target: Piece, status: Status | null, source: Color): boolean {
  if (target.color === source) return !!has(target, 'loner');
  if ((target.immuneLeft ?? 0) > 0) return true;
  const immune = has(target, 'immune');
  if (immune && (immune.to.includes('effects') || (status && immune.to.includes(status)))) return true;
  return !!status && alliesOf(state, target).some((a) => distance(a.square, target.square) === 1 && has(a, 'aura')?.to === status);
}

/** Seperti `resists`, untuk efek yang benar-benar dijalankan: kekebalan yang menahannya ikut dicatat. */
function blocks(state: State, target: Piece, status: Status | null, source: Color): boolean {
  const held = resists(state, target, status, source);
  if (held && target.color !== source) proc(state, target);
  return held;
}

const unevolvedPawn = (p: Piece) => p.type === 'p' && !p.evolved;

/** Bisakah `attacker` menyerang (membunuh) `target` dari petaknya sekarang. `range` = jarak untuk serangan jarak jauh. */
function canStrike(state: State, attacker: Piece, target: Piece | undefined, ranged = false): target is Piece {
  if (!target || target.wall || target.color === attacker.color || isShielded(state, target) || attacker.disarmed) return false;
  const spare = has(attacker, 'spare');
  if (spare && (spare.ids === 'pawns' ? unevolvedPawn(target) : !!target.hero && spare.ids.includes(target.hero))) return false;
  if (ranged && has(target, 'shotProof')) return false;
  if (has(attacker, 'sleepFighter') && attacker.actedPly !== undefined && state.ply - attacker.actedPly === 2) return false;
  if (unevolvedPawn(attacker)) {
    const proof = has(target, 'pawnProof');
    const [dx, dy] = toward(attacker.square, target.square);
    if (proof && (!proof.diagonal || (dx && dy))) return false;
    if (alliesOf(state, target).some((a) => distance(a.square, target.square) === 1 && has(a, 'guard')?.ally === target.hero && !!target.hero)) return false;
  }
  const hidden = has(target, 'hidden');
  return !(ranged && hidden && distance(attacker.square, target.square) > hidden.range);
}

function rangeOf(state: State, piece: Piece, range: Pattern['range']): number {
  if (typeof range === 'number') return range;
  // Giliran ke-1, 3, 5, ... pemiliknya adalah siang.
  if ('day' in range) return Math.floor(state.ply / 2) % 2 === 0 ? range.day : range.night;
  const count = range.per === 'captures' ? (piece.captures ?? 0) : state.lost[piece.color] - (piece.mark ?? 0);
  return Math.min(range.max, range.base + Math.floor(count / (range.step ?? 1)));
}

/** Petak yang bisa dicapai lewat satu pola gerak. */
function patternTargets(state: State, piece: Piece, pattern: Pattern, out: Set<string>) {
  if (pattern.toAllies) {
    for (const ally of alliesOf(state, piece)) neighbors(ally.square).filter((s) => !pieceAt(state, s)).forEach((s) => out.add(s));
    return;
  }
  const range = rangeOf(state, piece, pattern.range);
  const consider = (square: string, there: Piece | undefined) => {
    if (!there) {
      if (pattern.mode !== 'capture') out.add(square);
    } else if (pattern.mode !== 'move' && canStrike(state, piece, there)) out.add(square);
  };
  for (const dir of pattern.dirs) {
    const [dx, dy] = rel(piece.color, dir);
    if (pattern.leap) {
      const square = offset(piece.square, [dx * range, dy * range]);
      if (square) consider(square, pieceAt(state, square));
      continue;
    }
    let over = pattern.over ?? 0;
    for (let i = 1; i <= range; i++) {
      const square = offset(piece.square, [dx * i, dy * i]);
      if (!square) break;
      const there = pieceAt(state, square);
      consider(square, there);
      if (there && over-- <= 0) break;
    }
  }
}

/** Pola sekali pakai (atau sekali tiap `every` giliran) yang masih bisa dipakai. Pemakaian disimpan sebagai ply + 1. */
function patternReady(state: State, piece: Piece, pattern: Pattern): boolean {
  const last = pattern.once ? piece.used?.[pattern.once] : undefined;
  return !last || (!!pattern.every && state.ply + 1 - last >= pattern.every * 2);
}

// ----- Daftar aksi -----

const isEnemy = (state: State, piece: Piece, target: Piece | undefined): target is Piece =>
  !!target && !target.wall && target.color !== piece.color && !isShielded(state, target);

/** Petak tujuan gerakan biasa sebuah bidak. */
export function moveTargets(state: State, piece: Piece): string[] {
  const raw = [...new Set(rawMoveTargets(state, piece))];
  if (!unevolvedPawn(piece)) return raw;
  if (state.halted === piece.color) return [];
  // Aura Keputusasaan: Pion musuh tidak bisa masuk ke sebelah Raja ini.
  const auras = state.pieces.filter((p) => p.color !== piece.color && has(p, 'pawnAura'));
  return auras.length ? raw.filter((s) => !auras.some((a) => distance(a.square, s) === 1)) : raw;
}

/** Rokade yang sah: Raja dan Benteng belum pernah bergerak, jalurnya kosong, dan Raja tidak terancam di jalurnya. */
function castles(state: State, king: Piece): { to: string; rook: Piece; rookTo: string }[] {
  const rank = king.color === 'w' ? '1' : '8';
  if (king.type !== 'k' || king.moved || king.frozen || king.square !== `e${rank}` || king.home !== king.square) return [];
  const enemies = state.pieces.filter((p) => p.color !== king.color && !p.frozen && !p.wall);
  const safe = (square: string) => !enemies.some((p) => moveTargets(state, p).includes(square));
  return ([['h', 'g', 'f', 'fg'], ['a', 'c', 'd', 'bcd']] as const).flatMap(([corner, to, rookTo, between]) => {
    const rook = pieceAt(state, corner + rank);
    if (!rook || rook.type !== 'r' || rook.color !== king.color || rook.moved || rook.frozen || rook.wall || rook.home !== rook.square) return [];
    if ([...between].some((file) => pieceAt(state, file + rank))) return [];
    if (![king.square, rookTo + rank, to + rank].every(safe)) return [];
    return [{ to: to + rank, rook, rookTo: rookTo + rank }];
  });
}

/** Gerak dari pasif (Bayangan Megumi, Emperor Time Kurapika): dibatasi jumlah atau jeda pakainya. */
const isSpecialMove = (p: Pattern) => !!p.once || !!p.toAllies;

function rawMoveTargets(state: State, piece: Piece): string[] {
  const out = new Set(standardTargets(state, piece));
  const form = ownForm(piece);
  if (form && !piece.stripped) {
    for (const pattern of form.move) {
      if (isSpecialMove(pattern) && patternReady(state, piece, pattern)) patternTargets(state, piece, pattern, out);
    }
  }
  return [...out];
}

/** Jarak maju tambahan dari pasif (0 = hanya gerak standar). */
function reach(state: State, piece: Piece): number {
  let range = 0;
  if (has(piece, 'momentum') && piece.momentum) range = 1 + Math.min(2, piece.momentum);
  if (has(piece, 'surge') && piece.surge) range = Math.max(range, 2);
  const taught = piece.type === 'p' && !piece.evolved && alliesOf(state, piece).some((a) => {
    const teacher = has(a, 'teacher');
    return teacher && teacher.ally === piece.hero && distance(a.square, piece.square) <= teacher.range;
  });
  return taught ? Math.max(range, 1) + 1 : range;
}

/** Sasaran kemampuan pasif yang dipakai dengan klik: petak sendiri atau petak sekutu. */
function passiveTargets(state: State, piece: Piece): string[] {
  if (piece.sealed || piece.stripped || piece.clone) return [];
  const allies = alliesOf(state, piece).filter((a) => !a.wall && !a.summonEnd && !a.clone);
  const unused = (key: string) => !piece.used?.[key];
  const out: string[] = [];
  if (has(piece, 'shout') && unused('shout') && state.pieces.some((p) => p.color !== piece.color && unevolvedPawn(p))) out.push(piece.square);
  if (has(piece, 'veil') && unused('veil') && !piece.shielded) out.push(piece.square);
  if (has(piece, 'twice') && unused('twice')) out.push(piece.square);
  if (has(piece, 'sage') && unused('sage') && !state.sage) out.push(piece.square);
  const swap = has(piece, 'swap');
  if (swap && unused('swap')) out.push(...allies.filter((a) => swap.with === 'any' || (a.type === 'k' && distance(a.square, piece.square) === 1)).map((a) => a.square));
  if (has(piece, 'exchange') && unused('exchange') && exchangeable(state, piece.color)) out.push(...allies.filter(unevolvedPawn).map((a) => a.square));
  return out;
}

/** Bidak bukan-Pion paling berharga yang gugur dan petak asalnya kosong. */
const exchangeable = (state: State, color: Color): Piece | undefined =>
  state.fallen.filter((p) => p.color === color && p.type !== 'p' && p.type !== 'k' && !pieceAt(state, p.home)).sort(byValue)[0];

function usePassive(state: State, id: number, to: string): State {
  const next = clone(state);
  const me = next.pieces.find((p) => p.id === id)!;
  const target = pieceAt(next, to)!;
  if (target === me) {
    if (has(me, 'shout')) {
      use(me, 'shout');
      next.halted = other(me.color);
    } else if (has(me, 'veil')) {
      use(me, 'veil');
      me.shielded = true;
      me.shieldSkin = me.hero;
      me.shieldLeft = has(me, 'veil')!.turns;
    } else if (has(me, 'twice')) {
      use(me, 'twice');
      next.twice = me.color;
      next.free = true;
    } else if (has(me, 'sage')) {
      next.sage = { color: me.color };
      next.free = true;
    }
  } else if (has(me, 'swap')) {
    use(me, 'swap');
    [me.square, target.square] = [target.square, me.square];
  } else {
    use(me, 'exchange');
    const back = exchangeable(next, me.color)!;
    next.pieces = next.pieces.filter((p) => p !== target);
    next.fallen = [...next.fallen.filter((p) => p !== back), { ...target }];
    next.fallenPawns[me.color]++;
    next.pieces.push({ ...back, square: back.home, shielded: false, frozen: false, burnLeft: undefined, doomLeft: undefined });
  }
  proc(next, me);
  return next;
}

/** Pion lawan yang bisa ditangkap en passant kalau `piece` melangkah ke `to`. */
function passantVictim(state: State, piece: Piece, to: string): Piece | undefined {
  const skipped = state.enPassant;
  if (!skipped || skipped.square !== to || state.ply !== skipped.ply + 1 || piece.type !== 'p' || piece.evolved) return undefined;
  const behind = offset(to, [0, -forward(piece.color)]);
  const victim = behind ? pieceAt(state, behind) : undefined;
  return victim?.type === 'p' && victim.color !== piece.color && !victim.evolved ? victim : undefined;
}

/** Gerak standar catur sesuai peran bidak. Pion yang berevolusi bergerak seperti Ratu. */
function standardTargets(state: State, piece: Piece): string[] {
  const out: string[] = [];
  const tryAdd = (square: string | null): boolean => {
    if (!square) return false;
    const there = pieceAt(state, square);
    if (!there) {
      out.push(square);
      return true;
    }
    if (canStrike(state, piece, there)) out.push(square);
    return false;
  };
  const slide = (steps: Step[], range: number) => {
    for (const [dx, dy] of steps) {
      for (let i = 1; i <= range && tryAdd(offset(piece.square, [dx * i, dy * i])); i++);
    }
  };
  const jump = (steps: Step[]) => steps.forEach((s) => tryAdd(offset(piece.square, s)));

  // Death Knight panggilan (bertipe Kuda) bergerak seperti Raja.
  const role = piece.summonEnd ? 'k' : piece.type === 'p' && piece.evolved ? 'q' : piece.type;
  for (let i = 1; i <= reach(state, piece); i++) {
    const square = offset(piece.square, [0, i * forward(piece.color)]);
    if (!square || pieceAt(state, square)) break;
    out.push(square);
  }
  for (const mark of has(piece, 'marks') && !piece.used?.marks ? piece.marks ?? [] : []) if (!pieceAt(state, mark)) out.push(mark);
  switch (role) {
    case 'p': {
      const ahead = offset(piece.square, [0, forward(piece.color)]);
      if (ahead && !pieceAt(state, ahead)) {
        out.push(ahead);
        const far = offset(piece.square, [0, 2 * forward(piece.color)]);
        if (far && piece.square[1] === (piece.color === 'w' ? '2' : '7') && !pieceAt(state, far)) out.push(far);
      }
      for (const dx of [-1, 1]) {
        const diagonal = offset(piece.square, [dx, forward(piece.color)]);
        if (diagonal && (canStrike(state, piece, pieceAt(state, diagonal)) || canStrike(state, piece, passantVictim(state, piece, diagonal)))) out.push(diagonal);
      }
      break;
    }
    case 'n': jump(KNIGHT); break;
    case 'b': slide(DIAGONAL, 7); break;
    case 'r': slide(STRAIGHT, 7); break;
    case 'q': slide(AROUND, 7); break;
    case 'k': jump(AROUND); break;
  }
  return out;
}

/** Pilihan target skill bawaan. Tiap isi adalah urutan petak yang harus dipilih pemain. */
function skillTargets(state: State, piece: Piece): string[][] {
  const { skill, cost } = characterOf(piece.type, state.heroes[piece.color]);
  if (state.energy[piece.color] < cost) return [];
  const enemyOn = (square: string | null) => !!square && isEnemy(state, piece, pieceAt(state, square));

  switch (skill) {
    case 'pusaran': {
      const front = offset(piece.square, [0, forward(piece.color)]);
      return enemyOn(front) ? [[front!]] : [];
    }
    case 'kilat':
      return moveTargets(state, piece).flatMap((first) => {
        const next = run(state, piece.id, first);
        const moved = next.pieces.find((p) => p.id === piece.id);
        // Kalau Raja sudah kena, lompatan kedua tidak diperlukan.
        if (next.winner || !moved || moved.square !== first) return [[first]];
        return moveTargets(next, moved).map((second) => [first, second]);
      });
    case 'panah':
      return DIAGONAL.flatMap(([dx, dy]) => {
        for (let i = 1; i < 8; i++) {
          const square = offset(piece.square, [dx * i, dy * i]);
          if (!square) break;
          const there = pieceAt(state, square);
          if (there && there.color !== piece.color) return isShielded(state, there) ? [] : [[square]];
        }
        return [];
      });
    case 'perisai':
      return state.pieces.filter((p) => p.color === piece.color && !p.shielded && !resists(state, p, null, piece.color)).map((p) => [p.square]);
    case 'hampa':
      return ALL_SQUARES.filter((center) => area(center).some((s) => {
        const there = pieceAt(state, s);
        return isEnemy(state, piece, there) && !there.frozen;
      })).map((center) => [center]);
    case 'tinju': {
      const near = neighbors(piece.square).filter((s) => enemyOn(s));
      // Setelah bangkit, sekali pukul mengenai semuanya: cukup klik salah satu.
      return near.map((s) => [s]);
    }
    case 'loncat':
      return ALL_SQUARES.filter((s) => !pieceAt(state, s) && (coords(s)[1] < 4) === (piece.color === 'w')).map((s) => [s]);
    case 'panggil':
      if (!state.fallenPawns[piece.color]) return [];
      return neighbors(piece.square)
        .filter((s) => !pieceAt(state, s) && s[1] !== lastRank(piece.color))
        .map((s) => [s]);
  }
}

/** Petak di garis dari `from` ke arah `dir` sampai `range`, melewati sampai `over` bidak. */
function lineTargets(state: State, piece: Piece, dir: Step, range: number, over: number, ok: (p: Piece, i: number) => boolean): string[] {
  const out: string[] = [];
  for (let i = 1; i <= range; i++) {
    const square = offset(piece.square, [dir[0] * i, dir[1] * i]);
    if (!square) break;
    const there = pieceAt(state, square);
    if (!there) continue;
    if (there.color !== piece.color && ok(there, i)) out.push(square);
    if (over-- <= 0) break;
  }
  return out;
}

/** Sekutu gugur yang bisa dihidupkan lagi (bukan Ratu/Raja), terbaru dulu. */
const revivable = (state: State, color: Color) => [...state.fallen].reverse().filter((p) => p.color === color && p.type !== 'q' && p.type !== 'k');

/** Pilihan target serangan roster (selain tangkapan lewat gerak). */
function attackTargets(state: State, piece: Piece, tier = piece.tier ?? 0): string[][] {
  const next = attackInfo(state, piece, tier);
  if (!next || !next.ready || coolingDown(state, piece, tier)) return [];
  const { hit } = next.attack;
  const dirs = (list: readonly Step[]) => list.map((d) => rel(piece.color, d));
  const strike = (ranged: boolean) => (t: Piece) => canStrike(state, piece, t, ranged);
  switch (hit.kind) {
    case 'capture':
      return [];
    case 'self': {
      // Kebangkitan pilihan: satu aksi per sekutu gugur ('dead:id'); kalau belum ada, tetap bisa dipakai pada diri.
      const chosen = next.attack.effects?.some((x) => x.e === 'revive' && x.what === 'chosen');
      const dead = chosen ? revivable(state, piece.color) : [];
      // Satu klon saja, dan butuh petak kosong di sebelahnya.
      if (next.attack.effects?.some((x) => x.e === 'clone') && (state.pieces.some((p) => p.cloneOf === piece.id) || neighbors(piece.square).every((s) => pieceAt(state, s)))) return [];
      return dead.length ? dead.map((p) => [`dead:${p.id}`]) : [[piece.square]];
    }
    case 'dash':
      return dirs(hit.dirs).flatMap((d) => lineTargets(state, piece, d, hit.range, hit.over ?? 0, strike(false))).map((s) => [s]);
    case 'leap':
      return dirs(hit.dirs)
        .map((d) => offset(piece.square, [d[0] * hit.range, d[1] * hit.range]))
        .filter((s): s is string => !!s && canStrike(state, piece, pieceAt(state, s)))
        .map((s) => [s]);
    case 'shoot': {
      const over = (hit.over ?? 0) + (has(piece, 'overShot') ? 1 : 0);
      const shots = dirs(hit.dirs).flatMap((d) => lineTargets(state, piece, d, hit.range, over, strike(true)));
      const bare = !hit.orStrip ? [] : shots.filter((s) => {
        const t = pieceAt(state, s)!;
        return (passivesOf(t).length > 0 || (!t.stripped && !!ownForm(t)?.move.some(isSpecialMove))) && !resists(state, t, null, piece.color);
      });
      // Tembak didahulukan; 'strip' = pilihan menghapus Pasif target yang sama.
      return [...shots.map((s) => [s]), ...bare.map((s) => [s, 'strip'])];
    }
    case 'pull':
      return AROUND.flatMap((d) =>
        lineTargets(state, piece, d, hit.range, 0, (t, i) => strike(true)(t) && !resists(state, t, 'pull', piece.color) && (hit.kill !== false || i > 1)),
      ).map((s) => [s]);
    case 'near':
      return dirs(hit.dirs ?? AROUND)
        .map((d) => offset(piece.square, d))
        .filter((s): s is string => !!s && canStrike(state, piece, pieceAt(state, s)))
        .map((s) => [s]);
    case 'copy':
      return state.pieces.filter((p) => p.color !== piece.color && p.type === 'b' && p.hero && ownForm(p)).map((p) => [p.square]);
    case 'zone':
      return [...new Set(dirs(hit.dirs).flatMap((d) =>
        Array.from({ length: hit.range }, (_, i) => offset(piece.square, [d[0] * (i + 1), d[1] * (i + 1)])),
      ))]
        .filter((s): s is string => !!s && area(s).some((a) => isEnemy(state, piece, pieceAt(state, a))))
        .map((s) => [s]);
  }
}

/** Pasif `cooldown`: serangan baru bisa dipakai lagi setelah sekian giliran. */
function coolingDown(state: State, piece: Piece, tier: number): boolean {
  const cool = has(piece, 'cooldown');
  const last = piece.used?.cool;
  return !!cool && (cool.only ?? tier) === tier && !!last && state.ply + 1 - last < cool.turns * 2;
}

export const area = (center: string): string[] =>
  [[0, 0] as const, ...AROUND].map((s) => offset(center, s)).filter((s): s is string => !!s);

const area5 = (center: string): string[] =>
  [-2, -1, 0, 1, 2].flatMap((dx) => [-2, -1, 0, 1, 2].map((dy) => offset(center, [dx, dy]))).filter((s): s is string => !!s);

/** Petak tujuan gerak tambahan (selalu ke petak kosong). */
function bonusTargets(state: State, piece: Piece): string[] {
  if (piece.frozen) return [];
  const out = new Set<string>();
  const as = state.bonus?.as;
  if (as) patternTargets(state, piece, as, out);
  else standardTargets(state, piece).forEach((s) => out.add(s));
  return [...out].filter((s) => !pieceAt(state, s));
}

const bonusPieces = (state: State) =>
  (state.bonus?.ids ?? []).map((id) => state.pieces.find((p) => p.id === id)).filter((p): p is Piece => !!p && p.color === state.turn);

/** Raja `color` bisa dimakan kalau lawan yang jalan sekarang (skak). Hanya penanda: Raja baru kalah saat dimakan. */
export function inCheck(state: State, color: Color): boolean {
  const king = state.pieces.find((p) => p.type === 'k' && p.color === color);
  if (!king || state.winner) return false;
  const probe = attackProbe(state, color);
  return probe.pieces.some((p) => !!killingAction(probe, p, king));
}

/** Papan yang sama seandainya lawan `color` yang jalan sekarang. */
const attackProbe = (state: State, color: Color): State => ({ ...state, turn: other(color), winner: null, bonus: undefined, sage: undefined, banned: undefined });

/** Aksi `p` yang membunuh `king` saat ini juga. */
const killingAction = (probe: State, p: Piece, king: Piece): Action | undefined =>
  // Sasaran yang menunjuk petak Raja belum tentu membunuhnya (efek area, pengalihan), jadi dicoba dulu.
  p.color === king.color ? undefined : allActions(probe, p.square).find((a) =>
    (a.kind === 'move' ? a.to === king.square : a.kind !== 'pass' && !kingRuleOf(p) && a.targets.includes(king.square))
    && perform(probe, a).winner === other(king.color));

/** Bidak yang menskak dan aksi yang dipakainya. */
export interface Threat { piece: Piece; action: Action }

/** Semua penyerang Raja `color`; tetap terisi sesudah skakmat, untuk ditampilkan. */
export function threats(state: State, color: Color): Threat[] {
  const king = state.pieces.find((p) => p.type === 'k' && p.color === color);
  if (!king) return [];
  const probe = attackProbe(state, color);
  return probe.pieces.flatMap((piece) => {
    const action = killingAction(probe, piece, king);
    return action ? [{ piece, action }] : [];
  });
}

/** Kenapa skak ini tidak bisa dihindari. */
export interface MateReason {
  checkers: Threat[];
  /** Petak yang bisa dituju Raja, dan musuh yang menjaganya. */
  guarded: { square: string; by: Piece }[];
  /** Penyerang yang bisa dipukul tetapi selamat atau hidup lagi; `hero` = pemilik pasif yang menyelamatkannya. */
  saved: { piece: Piece; hero?: string; evolved: boolean }[];
  /** Penyerang yang bisa disingkirkan, tetapi Raja lalu diserang `by`. */
  covered: { piece: Piece; by: Piece }[];
}

/** Mencoba tiap langkah pihak yang terskakmat dan mencatat kenapa gagal. */
export function explainMate(state: State): MateReason {
  const color = state.turn;
  const live: State = { ...state, winner: null };
  const reason: MateReason = { checkers: threats(live, color), guarded: [], saved: [], covered: [] };
  for (const action of openLegalActions(live)) {
    if (action.kind === 'pass') continue;
    const mover = pieceAt(live, action.from)!;
    const aim = action.kind === 'move' ? action.to : action.targets[0];
    const hit = reason.checkers.find((c) => c.piece.square === aim)?.piece;
    const flees = mover.type === 'k' && action.kind === 'move';
    if (!hit && !flees) continue;
    const next = resolve(live, action);
    if (hit && next.pieces.some((p) => p.id === hit.id)) {
      const passive = next.procs?.find((p) => p.hero === hit.hero) ?? next.procs?.find((p) => p.hero !== mover.hero);
      if ((passive || hit.shielded) && !reason.saved.some((s) => s.piece.id === hit.id)) reason.saved.push({ piece: hit, hero: passive?.hero, evolved: !!passive?.evolved });
      continue;
    }
    const by = threats(next, color)[0]?.piece;
    if (!by) continue;
    if (flees) {
      if (!reason.guarded.some((g) => g.square === aim)) reason.guarded.push({ square: aim, by });
    } else if (hit && !reason.covered.some((c) => c.piece.id === hit.id)) reason.covered.push({ piece: hit, by });
  }
  return reason;
}

export function actionsFor(state: State, from: string): Action[] {
  const all = openActions(state, from);
  // Seperti catur: aksi yang membiarkan atau membuat Raja bisa dimakan tidak boleh.
  return all.filter((a) => escapes(state, a));
}

const pins = new WeakMap<State, string[]>();

/** Bidak (bukan Raja) yang geraknya dibatasi karena kalau pindah Raja akan termakan. Kosong saat sedang skak. */
export function pinnedSquares(state: State): string[] {
  let found = pins.get(state);
  if (!found) {
    found = state.winner || inCheck(state, state.turn) ? [] : state.pieces
      .filter((p) => p.color === state.turn && p.type !== 'k' && openActions(state, p.square).some((a) => !escapes(state, a)))
      .map((p) => p.square);
    pins.set(state, found);
  }
  return found;
}

/** Aksi menurut aturan gerak saja, belum memperhitungkan skak. */
function openActions(state: State, from: string): Action[] {
  const all = allActions(state, from);
  return state.banned ? all.filter((a) => !state.banned!.includes(actionKey(a))) : all;
}

/** Benar kalau sesudah `action` Raja pemain tidak bisa dimakan (atau permainan dimenangkannya). */
function escapes(state: State, action: Action, depth = 1): boolean {
  const color = state.turn;
  const next = resolve(state, action);
  if (next.winner) return next.winner !== other(color);
  if (!inCheck(next, color)) return true;
  // Giliran belum pindah (gerak tambahan, The World): masih boleh menyelamatkan diri dengan aksi lanjutan.
  return next.turn === color && depth > 0 && openLegalActions(next).some((a) => escapes(next, a, depth - 1));
}

/** Tidak ada satu aksi pun yang menjaga Raja tetap aman: skakmat, atau seri kalau tidak sedang skak. */
const stuck = (state: State): boolean => !openLegalActions(state).some((a) => escapes(state, a));

const actionKey = (a: Action) => JSON.stringify([a.kind, a.from, (a as { to?: string }).to, (a as { targets?: string[] }).targets, (a as { tier?: number }).tier || 0]);

function allActions(state: State, from: string): Action[] {
  const piece = pieceAt(state, from);
  if (state.winner || !piece || piece.color !== state.turn) return [];
  // Great Sage: batalkan (klik Rimuru lagi) atau pertahankan (lewati).
  if (state.sage?.before) return has(piece, 'sage') ? [{ kind: 'move', from, to: from }, { kind: 'pass', from }] : [];
  if (state.bonus) {
    if (!bonusPieces(state).includes(piece)) return [];
    return [...bonusTargets(state, piece).map((to): Action => ({ kind: 'move', from, to })), { kind: 'pass', from }];
  }
  if (piece.frozen || piece.wall) return [];
  const king = kingRuleOf(piece);
  // Raja yang memang bisa melompat 2 petak (Dio) tidak dapat langkah ganda ke petak yang sama.
  const steps = moveTargets(state, piece);
  const moves = [...steps, ...castles(state, piece).map((c) => c.to).filter((to) => !steps.includes(to)), ...passiveTargets(state, piece)];
  if (piece.basic) return moves.map((to): Action => ({ kind: 'move', from, to }));
  if (king) {
    return [
      ...moves.map((to): Action => ({ kind: 'move', from, to })),
      ...(piece.sealed ? [] : kingTargets(state, piece, king)).map((targets): Action => ({ kind: 'skill', from, targets })),
    ];
  }
  const form = formOf(piece);
  if (!form) {
    return [
      ...moves.map((to): Action => ({ kind: 'move', from, to })),
      ...(piece.sealed ? [] : skillTargets(state, piece)).map((targets): Action => ({ kind: 'skill', from, targets })),
    ];
  }
  return [...moves.map((to): Action => ({ kind: 'move', from, to })), ...specialActions(state, piece, steps)];
}

/** Jurus spesial (Serangan 2 dan 3) yang siap dipakai: tangkapan bertenaga lewat gerak, atau serangan tersendiri. */
export function specialActions(state: State, piece: Piece, steps = moveTargets(state, piece)): Action[] {
  const out: Action[] = [];
  for (const tier of [1, 2]) {
    const info = attackInfo(state, piece, tier);
    if (!info?.ready) continue;
    if (info.attack.hit.kind === 'capture') {
      for (const to of steps) if (isEnemy(state, piece, pieceAt(state, to))) out.push({ kind: 'move', from: piece.square, to, tier });
    } else {
      for (const targets of attackTargets(state, piece, tier)) out.push({ kind: 'attack', from: piece.square, targets, tier });
    }
  }
  return out;
}

export const legalActions = (state: State): Action[] => openLegalActions(state).filter((a) => escapes(state, a));

/** Aksi menurut aturan gerak saja; dipakai pencarian bot, yang menghukum Raja termakan dengan sendirinya. */
export const openLegalActions = (state: State): Action[] => {
  if (state.sage?.before) return state.pieces.filter((p) => p.color === state.turn).flatMap((p) => openActions(state, p.square));
  if (state.bonus) {
    const pieces = bonusPieces(state);
    return [...pieces.flatMap((p) => openActions(state, p.square).filter((a) => a.kind === 'move')), ...pieces.slice(0, 1).map((p): Action => ({ kind: 'pass', from: p.square }))];
  }
  return state.pieces.filter((p) => p.color === state.turn).flatMap((p) => openActions(state, p.square));
};

// ----- Menjalankan aksi -----

/** Petak kosong terdekat dari petak awal, mengutamakan sisi sendiri. */
function respawnSquare(state: State, piece: Piece): string | undefined {
  const [hx, hy] = coords(piece.home);
  const score = (s: string) => {
    const [x, y] = coords(s);
    return Math.max(Math.abs(x - hx), Math.abs(y - hy)) * 10 + Math.abs(y - hy);
  };
  return ALL_SQUARES.filter((s) => !pieceAt(state, s)).sort((a, b) => score(a) - score(b))[0];
}

interface Blow {
  /** Bidak penyerang di state yang sedang diubah, atau null (Bakar). */
  by: Piece | null;
  color: Color;
  /** Serangan langsung (boleh mengenai Raja); selain itu efek tambahan. */
  direct: boolean;
  /** Serangan Tembak (bisa diserap Rinnegan). */
  shot?: boolean;
  noRevive?: boolean;
  /** Mati karena status atau pengorbanan: tidak bisa dielak. */
  sure?: boolean;
  /** Serangan hasil pantulan: tidak dipantulkan lagi. */
  reflected?: boolean;
}

const use = (piece: Piece, key: string, value = (piece.used?.[key] ?? 0) + 1) => (piece.used = { ...piece.used, [key]: value });
const formKey = (piece: Piece, key: string) => (piece.evolved ? `${key}+` : key);

/** Mencatat bahwa pasif bidak ini baru saja bekerja. */
function proc(state: State, piece: Piece) {
  if (piece.hero) state.procs = [...(state.procs ?? []), { square: piece.square, hero: piece.hero, evolved: !!piece.evolved }];
}

function tryEvade(state: State, piece: Piece): boolean {
  const evade = has(piece, 'evade');
  if (!evade) return false;
  const key = formKey(piece, 'evade');
  if (evade.every) {
    const last = piece.used?.[key];
    if (last !== undefined && state.ply - last < evade.every * 2) return false;
    use(piece, key, state.ply);
  } else {
    const charges = evade.n + (evade.afterCaptures ? Math.floor((piece.captures ?? 0) / evade.afterCaptures) : 0);
    if ((piece.used?.[key] ?? 0) >= charges) return false;
    use(piece, key);
  }
  proc(state, piece);
  if (evade.stepBack) {
    const back = offset(piece.square, rel(piece.color, BACK[0]));
    if (back && !pieceAt(state, back)) piece.square = back;
  }
  return true;
}

/** Kabur: pindah ke petak diagonal kosong (maks 3), acak tapi sama di setiap perangkat. Gagal kalau terkurung. */
function tryEscape(state: State, piece: Piece): boolean {
  if (!piece.escapeLeft || piece.frozen) return false;
  const free = DIAGONAL.flatMap(([dx, dy]) => [1, 2, 3].map((i) => offset(piece.square, [dx * i, dy * i])))
    .filter((s): s is string => !!s && !pieceAt(state, s));
  if (!free.length) return false;
  piece.square = free[(rollDie(state, piece.id) * 7 + state.ply + piece.id) % free.length];
  return true;
}

/**
 * Mengalahkan bidak (mengubah state). Hasil 'saved' kalau ia selamat (mengelak, digantikan);
 * bidak yang akan hidup lagi dimasukkan ke `back` dan dikembalikan setelah aksi selesai.
 */
function kill(state: State, target: Piece, blow: Blow, back: Piece[]): 'saved' | 'dead' {
  if (!state.pieces.includes(target)) return 'dead';
  if (!blow.direct && target.type === 'k') return 'saved';
  // Full Counter: serangan musuh berbalik ke penyerangnya. Raja tidak mati, serangannya hanya batal.
  if (target.counterLeft && blow.by && blow.by.color !== target.color && !blow.reflected) {
    kill(state, blow.by, { by: target, color: target.color, direct: false, sure: true, reflected: true }, back);
    return 'saved';
  }
  // Kage Bunshin: serangan pertama ke Naruto maupun klonnya selalu mengenai klon.
  if (target.clone) {
    state.pieces = state.pieces.filter((p) => p !== target);
    return 'dead';
  }
  const twin = state.pieces.find((p) => p.cloneOf === target.id);
  if (twin) {
    // Aslinya pindah ke tempat klon, jadi yang tampak mati persis petak yang diserang.
    state.pieces = [...state.pieces.filter((p) => p !== target && p !== twin), { ...target, id: twin.id, square: twin.square }];
    return 'dead';
  }
  if (!blow.sure) {
    const guardian = target.hero && alliesOf(state, target).find((a) => distance(a.square, target.square) === 1 && has(a, 'takeHit')?.ally === target.hero);
    if (guardian) {
      proc(state, guardian);
      kill(state, guardian, { ...blow, direct: true }, back);
      return 'saved';
    }
    const goat = has(target, 'scapegoat');
    const scapegoat = goat && !target.used?.scapegoat
      ? alliesOf(state, target)
        .filter((a) => !a.wall && a.type !== 'k' && (goat.near ? distance(a.square, target.square) === 1 : unevolvedPawn(a)))
        .sort((x, y) => distance(x.square, target.square) - distance(y.square, target.square))[0]
      : undefined;
    if (scapegoat) {
      use(target, 'scapegoat');
      proc(state, target);
      kill(state, scapegoat, { ...blow, direct: true, sure: true }, back);
      return 'saved';
    }
    if (blow.shot && has(target, 'absorbShot') && !target.used?.absorb) {
      use(target, 'absorb');
      proc(state, target);
      return 'saved';
    }
    if (blow.by && blow.by.color !== target.color) {
      if (target.seen?.includes(blow.by.id)) {
        proc(state, target);
        return 'saved';
      }
      const rewind = has(target, 'rewind');
      const last = target.used?.rewind;
      // Seluruh giliran lawan itu dihitung satu kali pakai: langkah pembunuh lain di giliran yang sama juga dibatalkan.
      if (rewind && (state.freeRewind?.includes(target.color) || last === undefined || last === state.ply || state.ply - last >= rewind.every * 2)) {
        state.rewind = [...(state.rewind ?? []), target.id];
        proc(state, target);
        return 'saved';
      }
    }
    if (tryEscape(state, target)) return 'saved';
    if (tryEvade(state, target)) {
      if (has(target, 'sharingan') && blow.by) target.seen = [...(target.seen ?? []), blow.by.id];
      return 'saved';
    }
  }

  state.pieces = state.pieces.filter((p) => p.id !== target.id);
  const color = target.color;
  if (blow.by && blow.by.color !== color) blow.by.captures = (blow.by.captures ?? 0) + 1;

  // Ratu roster memakai pasifnya sendiri, bukan pasif Ratu bawaan.
  const hero = target.type === 'q' && !ownForm(target) ? state.heroes[color] : null;
  const revive = has(target, 'revive');
  if (!blow.noRevive && (hero === 'waktu' || (hero === 'bangkit' && !target.revived))) {
    if (hero === 'waktu') state.energy[blow.color] = Math.min(MAX_ENERGY, state.energy[blow.color] + IMMORTAL_REWARD);
    back.push(target); // dikembalikan setelah penyerang menempati petaknya
    return 'dead';
  }
  if (!blow.noRevive && revive && !target.used?.[formKey(target, 'revive')] && (!revive.needPawn || state.fallenPawns[other(color)] > 0)) {
    use(target, formKey(target, 'revive'));
    proc(state, target);
    if (revive.backRank) target.home = target.home[0] + (color === 'w' ? '1' : '8');
    if (revive.after) state.later = [...(state.later ?? []), { piece: { ...target }, ply: state.ply + revive.after * 2 }];
    else back.push(target);
    return 'dead';
  }

  // Panggilan tidak dihitung sebagai sekutu gugur dan tidak bisa dihidupkan.
  if (target.summonEnd) return 'dead';
  state.lost[color]++;
  const previousLoss = state.lostPly?.[color];
  if (target.type === 'k') state.winner = blow.color;
  else if (!blow.noRevive) {
    if (target.type === 'p') state.fallenPawns[color]++;
    state.fallen.push({ ...target });
  }
  if (blow.by && state.pieces.includes(blow.by)) {
    const burner = has(target, 'burnAttacker');
    if (burner) {
      proc(state, target);
      burn(state, blow.by, color);
      if (burner.poison && blow.by.burnLeft) blow.by.venom = true;
    }
    if (has(target, 'noEvolveKiller') && unevolvedPawn(blow.by)) {
      proc(state, target);
      blow.by.noEvolve = true;
    }
  }
  for (const ally of state.pieces.filter((p) => p.color === color)) {
    if (has(ally, 'rage') && distance(ally.square, target.square) === 1) {
      ally.raging = true;
      proc(state, ally);
    }
    const grief = has(ally, 'grief');
    // +1 karena akhir giliran penyerang ikut mengurangi hitungan.
    if (grief && (grief.any || distance(ally.square, target.square) === 1)) {
      Object.assign(ally, { shielded: true, shieldLeft: grief.turns + 1 });
      proc(state, ally);
    }
    // Gugur di giliran lawan yang berurutan.
    if (has(ally, 'surge') && state.ply - (previousLoss ?? -9) === 2) {
      ally.surge = true;
      proc(state, ally);
    }
    const avenge = has(ally, 'avenge');
    const killer = blow.by;
    const [dx, dy] = [0, 1].map((i) => Math.abs(coords(ally.square)[i] - coords(target.square)[i]));
    if (avenge && killer && state.pieces.includes(killer) && killer.color !== color && killer.type !== 'k' && dx * dy === 2) {
      const last = ally.used?.avenge;
      if (!last || state.ply + 1 - last >= avenge.every * 2) {
        use(ally, 'avenge', state.ply + 1);
        proc(state, ally);
        kill(state, killer, { by: ally, color, direct: true, sure: true }, back);
      }
    }
    const rule = ally.hero ? PAWN_RULES[ally.hero] : undefined;
    if (target.hero && ally.type === 'p' && rule?.evolveWhen?.some((w) => 'allyFalls' in w && w.allyFalls === target.hero)) ally.evolveNow = true;
  }
  state.lostPly = { ...state.lostPly, [color]: state.ply };
  return 'dead';
}

function burn(state: State, target: Piece, source: Color) {
  if (has(target, 'sunWeak')) {
    Object.assign(target, { frozen: true, freezeLeft: Math.max(target.freezeLeft ?? 1, 2), freezeSkin: undefined });
    return;
  }
  if (target.type === 'k') return freeze(state, target, 1, source);
  if (resists(state, target, 'burn', source)) return void (target.color !== source && proc(state, target));
  if (!target.burnLeft) target.blackFire = target.venom = undefined; // sisa dari Bakar sebelumnya
  target.burnLeft ||= BURN_TURNS;
}

function freeze(state: State, target: Piece, turns: number, source: Color, status: Status = 'freeze') {
  if (resists(state, target, status, source)) return void (target.color !== source && proc(state, target));
  if (status === 'freeze' && firstImmune(state, target, 'freeze')) return;
  target.frozen = true;
  target.freezeSkin = undefined;
  target.chained = undefined;
  target.illusion = status === 'illusion' || undefined;
  target.freezeLeft = Math.max(target.freezeLeft ?? 1, turns);
}

function respawn(state: State, piece: Piece) {
  const square = respawnSquare(state, piece);
  if (square) state.pieces.push({ ...piece, square, revived: true, frozen: false, shielded: false, freezeLeft: undefined, chained: undefined, illusion: undefined, shieldLeft: undefined, counterLeft: undefined, escapeLeft: undefined, burnLeft: undefined, confused: undefined });
}

/** Menghidupkan Pion yang gugur di petak `square`. */
/** Petak asal Pion yang masih kosong. */
function pawnHomes(state: State, color: Color): string[] {
  const rank = color === 'w' ? '2' : '7';
  return [...'abcdefgh'].map((f) => `${f}${rank}`).filter((s) => !pieceAt(state, s));
}

function revivePawn(state: State, color: Color, square: string, pick?: number) {
  const index = lastIndex(state.fallen, (p) => p.color === color && p.type === 'p' && (pick === undefined || p.id === pick));
  const pawn = index >= 0 ? state.fallen.splice(index, 1)[0] : undefined;
  state.fallenPawns[color]--;
  const id = Math.max(...state.pieces.map((p) => p.id), ...state.fallen.map((p) => p.id), 31) + 1;
  const fresh: Piece = { id, type: 'p', color, square, home: square, shielded: false, frozen: false, revived: false };
  if (pawn?.hero) fresh.hero = pawn.hero;
  state.pieces.push(fresh);
}

function lastIndex<T>(list: T[], ok: (item: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (ok(list[i])) return i;
  return -1;
}

const clone = (s: State): State => ({
  ...s,
  pieces: s.pieces.map((p) => ({ ...p })),
  energy: { ...s.energy },
  fallenPawns: { ...s.fallenPawns },
  lost: { ...s.lost },
  fallen: [...s.fallen],
});

/** Menandai gerak sekali pakai kalau tujuan hanya bisa dicapai lewat pola itu. */
function markOnce(state: State, piece: Piece, to: string) {
  // Teleport ke kunai; petak bertanda yang memang sejauh lompatan Kuda tidak memakai jatahnya.
  if (has(piece, 'marks') && piece.marks?.includes(to) && !KNIGHT.some((s) => offset(piece.square, s) === to)) use(piece, 'marks');
  const form = ownForm(piece);
  if (!form || standardTargets(state, piece).includes(to)) return;
  const pattern = form.move.find((p) => {
    if (!p.once || !patternReady(state, piece, p)) return false;
    const out = new Set<string>();
    patternTargets(state, piece, p, out);
    return out.has(to);
  });
  if (pattern?.once) use(piece, pattern.once, state.ply + 1);
}

/** Satu gerakan bidak tanpa mengakhiri giliran. `power` = pakai serangan roster saat menangkap. */
function run(state: State, id: number, to: string, power = false): State {
  const next = clone(state);
  const piece = next.pieces.find((p) => p.id === id)!;
  const from = piece.square;
  markOnce(next, piece, to);
  const target = pieceAt(next, to) ?? passantVictim(next, piece, to);
  const back: Piece[] = [];
  const planned = power && target ? nextAttack(next, piece) : null;
  const attack = planned?.ready && planned.attack.hit.kind === 'capture' ? planned : null;
  let saved = false;
  const castle = castles(state, state.pieces.find((p) => p.id === id)!).find((c) => c.to === to);
  if (castle) next.pieces.find((p) => p.id === castle.rook.id)!.square = castle.rookTo;
  if (target) {
    if (attack) next.energy[piece.color] -= attack.cost;
    const noRevive = !!attack?.attack.effects?.some((e) => e.e === 'noRevive');
    saved = kill(next, target, { by: piece, color: piece.color, direct: true, noRevive }, back) === 'saved';
  }
  if (!saved) piece.square = to;
  const step = offset(from, [0, forward(piece.color)]);
  if (piece.type === 'p' && !piece.evolved && step && piece.square === offset(step, [0, forward(piece.color)])) next.enPassant = { square: step, ply: state.ply };
  const marks = has(piece, 'marks');
  if (marks && piece.square !== from) piece.marks = [from, ...(piece.marks ?? []).filter((s) => s !== from && s !== to)].slice(0, marks.max);
  if (attack) {
    applyEffects(next, attack.attack.effects ?? [], { me: piece, from, target: to, dir: toward(from, to), range: distance(from, to), back });
  }
  piece.tier = 0;
  if (!ownForm(piece) && piece.type === 'p' && !piece.hero && piece.square[1] === lastRank(piece.color)) {
    piece.type = 'r';
    piece.promoted = true;
  }
  back.forEach((p) => respawn(next, p));
  return next;
}

interface Context {
  me: Piece;
  /** Petak penyerang sebelum menyerang. */
  from: string;
  target: string;
  dir: Step | null;
  range: number;
  back: Piece[];
  /** Sekutu gugur yang dipilih pemain untuk dihidupkan. */
  pick?: number;
}

function whoSquares(ctx: Context, who: Who, depth = 1): string[] {
  const { me, target, dir } = ctx;
  switch (who) {
    case 'target': return [target];
    case 'nearTarget': return neighbors(target);
    case 'behind':
      return dir ? Array.from({ length: depth }, (_, i) => offset(target, [dir[0] * (i + 1), dir[1] * (i + 1)])).filter((s): s is string => !!s) : [];
    case 'nearSelf': return neighbors(me.square);
    case 'area3Target': return area(target);
    case 'area3Self': return area(me.square);
    case 'area5Self': return area5(me.square);
    case 'path':
      return dir ? Array.from({ length: ctx.range }, (_, i) => offset(ctx.from, [dir[0] * (i + 1), dir[1] * (i + 1)])).filter((s): s is string => !!s) : [];
  }
}

function victims(state: State, ctx: Context, who: Who, n?: number, allies = false, depth?: number): Piece[] {
  const squares = new Set(whoSquares(ctx, who, depth));
  return state.pieces
    .filter((p) => squares.has(p.square) && !p.wall && p.id !== ctx.me.id && (allies || p.color !== ctx.me.color))
    .sort(byValue)
    .slice(0, n ?? Infinity);
}

function push(state: State, piece: Piece, dir: Step, dist: number) {
  for (let i = 0; i < dist; i++) {
    const square = offset(piece.square, dir);
    if (!square || pieceAt(state, square)) return;
    piece.square = square;
  }
}

function applyEffects(state: State, effects: Effect[], ctx: Context) {
  const { me } = ctx;
  const color = me.color;
  const bonus = (ids: number[], as?: Pattern) => {
    if (ids.length) state.bonus = { ids: [...(state.bonus?.ids ?? []), ...ids], ...(as ? { as } : {}) };
  };
  for (const effect of effects) {
    if (state.winner) return;
    switch (effect.e) {
      case 'kill':
        for (const v of victims(state, ctx, effect.who, effect.n, effect.allies, effect.depth).filter((p) => p.type !== 'k' && !blocks(state, p, null, color))) {
          kill(state, v, { by: me, color, direct: false, sure: v.color === color }, ctx.back);
        }
        break;
      case 'push':
        for (const v of victims(state, ctx, effect.who, effect.n).filter((p) => !blocks(state, p, 'push', color) && !firstImmune(state, p, 'push'))) {
          const origin = effect.from ? ctx.target : me.square;
          push(state, v, effect.inward ? toward(v.square, origin) : toward(origin, v.square), effect.dist);
        }
        break;
      case 'pull': {
        const v = AROUND.flatMap((d) => {
          const found = lineTargets(state, me, d, effect.range, 0, (t, i) => i > 1 && !resists(state, t, 'pull', color));
          return found.map((s) => pieceAt(state, s)!);
        }).sort(byValue)[0];
        if (v) v.square = offset(me.square, toward(me.square, v.square))!;
        break;
      }
      case 'freeze':
        victims(state, ctx, effect.who, effect.n).forEach((v) => {
          freeze(state, v, effect.turns, color, effect.illusion ? 'illusion' : 'freeze');
          const by = attackerOf(me);
          if (v.frozen && by.hero) v.freezeSkin = by.evolved ? `${by.hero}+` : by.hero;
          if (effect.chain && v.frozen) v.chained = true;
        });
        break;
      case 'confuse':
        victims(state, ctx, effect.who).filter((v) => !blocks(state, v, 'mind', color)).forEach((v) => (v.confused = effect.turns));
        break;
      case 'disarm':
        if (effect.who === 'self') me.disarmed = true;
        else victims(state, ctx, effect.who).filter((p) => !blocks(state, p, null, color)).forEach((p) => (p.disarmed = true));
        break;
      case 'burn':
        victims(state, ctx, effect.who, effect.n).forEach((v) => {
          // Hujan: melawan pengguna air, apinya gagal separuh waktu.
          if (has(me, 'rain') && WATER.includes(v.hero ?? '') && rollDie(state, v.id) % 2) return;
          burn(state, v, color);
          if (effect.black && v.burnLeft) v.blackFire = true;
          if (effect.poison && v.burnLeft) v.venom = true;
        });
        break;
      case 'counter':
        me.counterLeft = effect.turns;
        break;
      case 'escape':
        me.escapeLeft = effect.turns;
        break;
      case 'copy': {
        const donor = pieceAt(state, ctx.target)!;
        me.copied = { type: donor.type, hero: donor.hero!, evolved: !!donor.evolved, once: true };
        break;
      }
      case 'shield': {
        const near = alliesOf(state, me).filter((a) => distance(a.square, me.square) === 1 && !resists(state, a, null, color)).sort(byValue);
        const list = effect.who === 'self' ? [me] : effect.who === 'ally' ? near.slice(0, 1) : near;
        for (const p of list) {
          p.shielded = true;
          p.shieldSkin = me.hero;
          p.shieldLeft = Math.max(p.shieldLeft ?? 1, effect.turns);
        }
        break;
      }
      case 'cleanse': {
        const squares = new Set(whoSquares(ctx, effect.who));
        for (const p of state.pieces.filter((p) => squares.has(p.square))) {
          p.shielded = p.frozen = false;
          p.shieldLeft = p.freezeLeft = p.burnLeft = p.confused = undefined;
        }
        break;
      }
      case 'seal':
        victims(state, ctx, effect.who).filter((p) => !blocks(state, p, null, color)).forEach((p) => (p.sealed = p.stripped = true));
        break;
      case 'strip':
        victims(state, ctx, effect.who).filter((p) => !blocks(state, p, null, color)).forEach((p) => (p.stripped = true));
        break;
      case 'again':
        if (state.pieces.includes(me)) bonus([me.id], effect.as);
        break;
      case 'allyStep':
        bonus(alliesOf(state, me).filter((a) => distance(a.square, me.square) === 1).map((a) => a.id));
        break;
      case 'return':
        if (!pieceAt(state, ctx.from)) me.square = ctx.from;
        break;
      case 'stepBack': {
        const back = offset(me.square, rel(color, BACK[0]));
        if (back && !pieceAt(state, back)) me.square = back;
        break;
      }
      case 'selfFreeze':
        // +1 karena giliran ini sendiri ikut dihitung saat giliran berakhir.
        me.frozen = true;
        me.freezeSkin = undefined;
        me.freezeLeft = effect.turns + 1;
        break;
      case 'selfImmune':
        me.immuneLeft = effect.turns + 1;
        break;
      case 'noRevive':
        break; // sudah diterapkan saat target dikalahkan
      case 'convert':
        for (const v of victims(state, ctx, effect.who).filter((p) => p.type !== 'q' && p.type !== 'k' && !blocks(state, p, 'mind', color))) {
          v.color = color;
          v.frozen = false;
          v.freezeLeft = 0;
          v.burnLeft = 0;
        }
        break;
      case 'revive': {
        if (effect.what === 'pawn') {
          const square = neighbors(me.square).find((s) => !pieceAt(state, s) && s[1] !== lastRank(color));
          if (square && state.fallenPawns[color] > 0) revivePawn(state, color, square);
        } else {
          const index = lastIndex(state.fallen, (p) => p.color === color && p.type !== 'q' && p.type !== 'k' && (ctx.pick === undefined || p.id === ctx.pick));
          if (index >= 0) {
            const [piece] = state.fallen.splice(index, 1);
            if (piece.type === 'p') state.fallenPawns[color]--;
            respawn(state, { ...piece, evolved: false, promoted: false, tier: 0, revived: false });
          }
        }
        break;
      }
      case 'clone': {
        const square = neighbors(me.square).find((s) => !pieceAt(state, s));
        if (square) state.pieces.push({ ...me, id: newId(state), square, home: square, clone: state.ply + effect.turns * 2, cloneOf: me.id });
        break;
      }
      case 'through': {
        const beyond = ctx.dir && offset(ctx.target, ctx.dir);
        if (beyond && !pieceAt(state, beyond)) me.square = beyond;
        break;
      }
      case 'die':
        kill(state, me, { by: null, color: other(color), direct: true, sure: true }, ctx.back);
        break;
    }
  }
}

/** Serangan roster sebagai aksi tersendiri. */
function attack(state: State, from: string, targets: string[]): State {
  const next = clone(state);
  const me = pieceAt(next, from)!;
  const { attack, cost, tier } = nextAttack(next, me)!;
  next.energy[me.color] -= cost;
  const cool = has(me, 'cooldown');
  if (cool && (cool.only ?? tier) === tier) use(me, 'cool', next.ply + 1);
  const [first] = targets;
  const pick = first.startsWith('dead:') ? Number(first.slice(5)) : undefined;
  const target = pick === undefined ? first : from;
  const back: Piece[] = [];
  const noRevive = !!attack.effects?.some((e) => e.e === 'noRevive');
  const blow: Blow = { by: me, color: me.color, direct: true, noRevive, shot: attack.hit.kind === 'shoot' };
  const hit = attack.hit;
  if (targets[1] === 'strip') {
    pieceAt(next, first)!.stripped = true;
    me.tier = 0;
    return next;
  }
  const dir = target === from ? null : toward(from, target);
  let range = distance(from, target);
  const victim = pieceAt(next, target);

  switch (hit.kind) {
    case 'dash':
    case 'leap':
      if (victim && kill(next, victim, blow, back) === 'dead') me.square = target;
      break;
    case 'shoot':
      range = hit.range;
      if (victim && hit.kill !== false && kill(next, victim, blow, back) === 'dead' && hit.pierce) {
        let left = hit.pierce;
        for (let i = distance(from, target) + 1; i <= hit.range && left > 0 && dir; i++) {
          const square = offset(from, [dir[0] * i, dir[1] * i]);
          const there = square ? pieceAt(next, square) : undefined;
          if (!square) break;
          if (there && there.color !== me.color && there.type !== 'k') {
            kill(next, there, blow, back);
            left--;
          }
        }
      }
      break;
    case 'pull':
      if (victim && dir) {
        const beside = offset(from, dir)!;
        victim.square = beside;
        if (hit.kill !== false && kill(next, victim, blow, back) === 'dead') me.square = beside;
      }
      break;
    case 'near':
      if (victim && hit.kill !== false) {
        kill(next, victim, blow, back);
        const more = (hit.dirs ?? AROUND)
          .map((d) => offset(from, rel(me.color, d)))
          .map((s) => (s ? pieceAt(next, s) : undefined))
          .filter((p): p is Piece => !!p && p.type !== 'k' && canStrike(next, me, p))
          .sort(byValue)
          .slice(0, hit.count - 1);
        more.forEach((p) => kill(next, p, blow, back));
      }
      break;
    case 'capture':
    case 'self':
    case 'zone':
    case 'copy':
      break;
  }
  applyEffects(next, attack.effects ?? [], { me, from, target, dir, range, back, pick });
  me.tier = 0;
  back.forEach((p) => respawn(next, p));
  return next;
}

function endTurn(state: State) {
  const done = state.turn;
  const next = other(done);
  const back: Piece[] = [];
  for (const p of [...state.pieces]) {
    if (p.color === done) {
      const rukia = p.frozen && !p.illusion && !p.chained && state.pieces.find((a) => a.color !== done && distance(a.square, p.square) === 1 && has(a, 'absoluteZero'));
      p.iced = rukia ? (p.iced ?? 0) + 1 : undefined;
      if (rukia && p.iced! >= 2) {
        proc(state, rukia);
        kill(state, p, { by: null, color: next, direct: false, sure: true }, back);
      }
      if (p.frozen) {
        // sudah menjalani satu giliran beku
        const left = (p.freezeLeft ?? 1) - 1;
        p.frozen = left > 0;
        p.freezeLeft = left > 0 ? left : undefined;
        if (!p.frozen) p.chained = p.illusion = undefined;
      }
      if (p.confused) p.confused = p.confused > 1 ? p.confused - 1 : undefined;
      if (p.immuneLeft) p.immuneLeft = p.immuneLeft > 1 ? p.immuneLeft - 1 : undefined;
      const medic = has(p, 'medic');
      if (medic) {
        use(p, 'medic');
        const ally = alliesOf(state, p).filter((a) => distance(a.square, p.square) === 1 && !resists(state, a, null, done)).sort(byValue)[0];
        const chosen = medic.self && !p.shielded ? [p, ...(ally ? [ally] : [])].sort(byValue)[0] : ally;
        if (chosen && p.used!.medic % medic.every === 0 && !chosen.shielded) {
          chosen.shielded = true;
          proc(state, p);
        }
      }
      const expires = p.evolved ? has(p, 'expires') : undefined;
      if (expires && Math.ceil((state.ply - (p.evolvedPly ?? state.ply)) / 2) >= expires.turns) {
        proc(state, p);
        if (expires.then === 'die') kill(state, p, { by: null, color: next, direct: true, sure: true, noRevive: true }, back);
        else Object.assign(p, { evolved: false, promoted: false, tier: 0, noEvolve: true });
      }
      if (p.burnLeft && state.pieces.includes(p)) {
        p.burnLeft--;
        if (!p.burnLeft) kill(state, p, { by: null, color: next, direct: false, sure: true }, back);
      }
      if (p.doomLeft && state.pieces.includes(p)) {
        p.doomLeft--;
        if (!p.doomLeft) kill(state, p, { by: null, color: next, direct: false, sure: true, noRevive: true }, back);
      }
      // Tembok dan Death Knight habis waktunya.
      if ((p.wall && state.ply + 1 >= p.wall) || (p.summonEnd && state.ply + 1 >= p.summonEnd) || (p.clone && state.ply + 1 >= p.clone)) {
        state.pieces = state.pieces.filter((x) => x.id !== p.id);
      }
    }
    if (p.color === next && p.counterLeft) p.counterLeft = p.counterLeft > 1 ? p.counterLeft - 1 : undefined;
    if (p.color === next && p.escapeLeft) p.escapeLeft = p.escapeLeft > 1 ? p.escapeLeft - 1 : undefined;
    if (p.color === next && p.shielded) {
      // perisai sudah melewati giliran lawan
      const left = (p.shieldLeft ?? 1) - 1;
      p.shielded = left > 0;
      p.shieldLeft = left > 0 ? left : undefined;
    }
  }
  back.forEach((p) => respawn(state, p));
  state.later?.filter((l) => l.ply <= state.ply + 1).forEach((l) => respawn(state, l.piece));
  state.later = state.later?.filter((l) => l.ply > state.ply + 1);
  if (state.halted === done) state.halted = undefined;
  if (state.twice === done) state.twice = undefined;
  if (state.sage?.before) state.sage = undefined;
  state.banned = undefined;
  if (state.jammed === done) state.jammed = undefined;
  state.turn = next;
  state.energy[next] = Math.min(MAX_ENERGY, state.energy[next] + 1);
  state.ply++;
  if (state.ply >= MAX_PLY) state.winner ??= 'draw';
  // Waktu kembali berjalan begitu tim yang dibekukan benar-benar mendapat giliran.
  if (state.timeStop === next && state.skipNext !== next) state.timeStop = undefined;
  if (state.skipNext === next && !state.winner) {
    state.skipNext = undefined;
    endTurn(state);
  }
}

function evolve(state: State, piece: Piece, allowBonus: boolean) {
  // Aslinya berubah wujud: klonnya buyar supaya tidak jadi penanda.
  state.pieces = state.pieces.filter((p) => p.cloneOf !== piece.id);
  Object.assign(piece, { evolved: true, promoted: true, tier: 0, mark: state.lost[piece.color], evolvedPly: state.ply, evolveNow: false });
  const freed = alliesOf(state, piece).filter((a) => {
    const free = has(a, 'freeStep');
    return free?.on === 'evolve' && free.ally === piece.hero;
  });
  if (freed.length && allowBonus && piece.color === state.turn) freed.forEach((p) => proc(state, p));
  if (freed.length && allowBonus && piece.color === state.turn) state.bonus = { ids: [...(state.bonus?.ids ?? []), ...freed.map((p) => p.id)] };
}

/** Evolusi yang terpicu setelah sebuah aksi. `allowBonus` = langkah gratis masih bisa dipakai giliran ini. */
function settle(state: State, allowBonus: boolean) {
  for (const piece of state.pieces) {
    if (piece.square !== piece.home) piece.moved = true;
    const rule = piece.type === 'p' && piece.hero ? PAWN_RULES[piece.hero] : undefined;
    if (!rule || piece.evolved || piece.noEvolve || piece.clone) continue;
    const ready =
      piece.evolveNow ||
      piece.square[1] === lastRank(piece.color) ||
      !piece.basic && rule.evolveWhen?.some((w) =>
        'captures' in w ? (piece.captures ?? 0) >= w.captures
        : 'revived' in w ? piece.revived
        : 'alliesLost' in w ? state.lost[piece.color] >= w.alliesLost
        : 'lastStanding' in w ? state.pieces.filter((p) => p.color === piece.color && p.type !== 'k' && !p.wall && !p.summonEnd && !p.clone).length === 1
        : false,
      );
    if (ready) evolve(state, piece, allowBonus);
  }
}

function perform(state: State, action: Action): State {
  if (action.kind === 'pass') return { ...clone(state), bonus: undefined, sage: state.sage?.before ? undefined : state.sage };
  const piece = pieceAt(state, action.from)!;
  if (state.sage?.before) {
    // Batalkan: kembali ke sebelum langkah tadi, Great Sage terpakai.
    const back = clone(state.sage.before);
    use(back.pieces.find((p) => p.id === piece.id)!, 'sage');
    return { ...back, sage: undefined, free: true };
  }
  if (action.kind === 'move' && pieceAt(state, action.to)?.color === piece.color) return usePassive(state, piece.id, action.to);
  if (state.bonus) {
    const next = run({ ...state, bonus: undefined }, piece.id, (action as { to: string }).to);
    return next;
  }
  let next: State;
  const tier = 'tier' in action ? action.tier : undefined;
  if (action.kind === 'move') next = tier === -1 ? run(state, piece.id, action.to, false) : run(tier === undefined ? state : withTier(state, action.from, tier), piece.id, action.to, true);
  else if (action.kind === 'attack') next = attack(tier === undefined ? state : withTier(state, action.from, tier), action.from, action.targets);
  else if (kingRuleOf(piece)) next = kingAct(state, piece, action.targets);
  else next = skill(state, piece, action.targets);

  const me = next.pieces.find((p) => p.id === piece.id);
  if (me) me.actedPly = state.ply;
  if (me && tier === 2) me.raging = false;
  // Jurus pinjaman Kakashi hilang sesudah satu kali dipakai.
  if (me && tier && piece.copied?.once) delete me.copied;
  const captured = (me?.captures ?? 0) > (piece.captures ?? 0);
  if (me && has(me, 'momentum')) {
    if (me.square !== piece.square && distance(me.square, piece.square) > 1) me.momentum = 0;
    if (captured) me.momentum = Math.min(2, (me.momentum ?? 0) + 1);
  }
  if (me && me.surge && distance(me.square, piece.square) === 2) me.surge = false;
  if (next.twice === piece.color && me) {
    next.twice = undefined;
    next.bonus = { ids: [...(next.bonus?.ids ?? []), me.id] };
  }
  if (state.sage && !state.sage.before && state.sage.color === piece.color && !next.winner) {
    next.sage = { color: piece.color, before: { ...state, sage: undefined } };
    next.free = true;
  }
  if (me && captured) {
    if (has(me, 'jamKing')) {
      next.jammed = other(me.color);
      proc(next, me);
    }
    const freed = alliesOf(next, me).filter((a) => {
      const free = has(a, 'freeStep');
      return free?.on === 'capture' && free.ally === me.hero;
    });
    freed.forEach((p) => proc(next, p));
    if (freed.length) next.bonus = { ids: [...(next.bonus?.ids ?? []), ...freed.map((p) => p.id)], ...(next.bonus?.as ? { as: next.bonus.as } : {}) };
  }
  return next;
}

/** Jurus bawaan. */
function skill(state: State, piece: Piece, targets: string[]): State {
  const character = characterOf(piece.type, state.heroes[piece.color]);
  let next = clone(state);
  next.energy[piece.color] -= character.cost;
  const [first, second] = targets;
  const back: Piece[] = [];
  const strike = (squares: string[]) => {
    for (const s of squares) {
      const target = pieceAt(next, s);
      if (target) kill(next, target, { by: next.pieces.find((p) => p.id === piece.id) ?? null, color: piece.color, direct: true }, back);
    }
  };

  switch (character.skill) {
    case 'kilat':
      next = run(next, piece.id, first);
      if (second && next.pieces.some((p) => p.id === piece.id)) next = run(next, piece.id, second);
      break;
    case 'pusaran':
    case 'panah':
      strike([first]);
      break;
    case 'tinju':
      strike(piece.revived ? neighbors(piece.square).filter((s) => isEnemy(next, piece, pieceAt(next, s))) : [first]);
      break;
    case 'perisai':
      pieceAt(next, first)!.shielded = true;
      break;
    case 'hampa':
      for (const square of area(first)) {
        const there = pieceAt(next, square);
        if (isEnemy(next, piece, there)) freeze(next, there, 1, piece.color);
      }
      break;
    case 'loncat':
      pieceAt(next, piece.square)!.square = first;
      break;
    case 'panggil':
      revivePawn(next, piece.color, first);
      break;
  }
  back.forEach((p) => respawn(next, p));
  return next;
}

// ----- Kemampuan Raja roster -----

/** Giliran ke berapa bagi pemilik giliran sekarang (1, 2, 3, ...). */
const turnNumber = (state: State) => Math.floor(state.ply / 2) + 1;

/** Kemampuan Raja siap dipakai, atau berapa giliran lagi. 0 = siap. */
export function kingCooldown(state: State, piece: Piece): number {
  const rule = kingRuleOf(piece);
  if (!rule) return Infinity;
  if (state.freeKing?.includes(piece.color)) return 0;
  const last = piece.used?.king;
  const wait = last ? rule.every - Math.floor((state.ply + 1 - last) / 2) : rule.start - turnNumber(state);
  return Math.max(0, wait);
}

const chebyshev = (a: string, b: string) => distance(a, b);
const newId = (state: State) => Math.max(...state.pieces.map((p) => p.id), ...state.fallen.map((p) => p.id), 31) + 1;
const freeSquares = (state: State) => ALL_SQUARES.filter((s) => !pieceAt(state, s));
const regular = (p: Piece) => !p.wall && p.type !== 'k';

/** Salinan state dengan warna satu bidak dibalik (untuk Geass: bidak musuh bergerak dengan aturan sendiri). */
function asTraitor(state: State, piece: Piece): [State, Piece] {
  const copy = clone(state);
  const traitor = copy.pieces.find((p) => p.id === piece.id)!;
  traitor.color = other(traitor.color);
  return [copy, traitor];
}

/** Geass menjangkau seluruh papan: Raja memerintah, jadi tidak terbatas pada garis pandang. */
function geassTargets(state: State, king: Piece): Piece[] {
  return state.pieces.filter((there) => there.color !== king.color && regular(there) && !there.geassed && !there.frozen && !resists(state, there, 'mind', king.color));
}

function kingTargets(state: State, king: Piece, rule: KingRule): string[][] {
  if (state.jammed === king.color || kingCooldown(state, king) > 0) return [];
  const enemies = state.pieces.filter((p) => p.color !== king.color && regular(p));
  const allies = state.pieces.filter((p) => p.color === king.color && regular(p));
  switch (rule.ability) {
    case 'geass':
      return geassTargets(state, king).flatMap((enemy) => {
        const [copy, traitor] = asTraitor(state, enemy);
        return moveTargets(copy, traitor).filter((s) => pieceAt(state, s)?.type !== 'k').map((to) => [enemy.square, to]);
      });
    case 'wall': {
      const foe = state.pieces.find((p) => p.color !== king.color && p.type === 'k');
      return freeSquares(state)
        .filter((s) => chebyshev(s, king.square) <= 3)
        // Tembok tidak boleh mengurung Raja lawan sepenuhnya.
        .filter((s) => !foe || neighbors(foe.square).some((n) => n !== s && !pieceAt(state, n)))
        .map((s) => [s]);
    }
    case 'theWorld':
      return [[king.square]];
    case 'dice': {
      // Pion mana yang mau dihidupkan ('dead:id') dan di petak asal yang mana; dipilih sebelum dadu dilempar.
      const homes = pawnHomes(state, king.color);
      if (state.fallenPawns[king.color] <= 0 || !homes.length) return [[king.square]];
      const seen = new Set<string>();
      const pawns = [...state.fallen].reverse().filter((p) => {
        if (p.color !== king.color || p.type !== 'p' || seen.has(p.hero ?? '')) return false;
        seen.add(p.hero ?? '');
        return true;
      });
      return pawns.length ? pawns.flatMap((p) => homes.map((s) => [`dead:${p.id}`, s])) : homes.map((s) => [s]);
    }
    case 'whisper': {
      const threatened = state.pieces.some((p) => p.color !== king.color && !p.frozen && moveTargets(state, p).includes(king.square));
      if (threatened) return [];
      return enemies.filter((p) => !p.evolved && !resists(state, p, 'mind', king.color)).map((p) => [p.square]);
    }
    case 'deathNote':
      return enemies.filter((p) => !p.doomLeft && !resists(state, p, 'mind', king.color)).map((p) => [p.square]);
    case 'swap': {
      const ok = enemies.filter((p) => !resists(state, p, 'illusion', king.color));
      return ok.flatMap((a) => ok.filter((b) => b.square > a.square).map((b) => [a.square, b.square]));
    }
    case 'summon':
      if (state.pieces.some((p) => p.color === king.color && p.summonEnd)) return [];
      return neighbors(king.square).filter((s) => !pieceAt(state, s)).map((s) => [s]);
    case 'predator':
      // Dua pilihan: musuh gugur yang disalin ('dead:id'), lalu sekutu penerimanya.
      return donorsFor(state, king.color).flatMap((dead) =>
        allies.filter((p) => p.type !== 'k' && !p.copied && !p.summonEnd).map((p) => [`dead:${dead.id}`, p.square]));
    case 'relocate':
      return allies.filter((p) => !p.frozen).flatMap((p) => freeSquares(state).filter((s) => chebyshev(s, p.square) <= 3).map((s) => [p.square, s]));
  }
}

/** Musuh gugur yang kemampuannya bisa disalin Predator: satu per karakter, terbaru dulu. */
export function donorsFor(state: State, color: Color): Piece[] {
  const seen = new Set<string>();
  return [...state.fallen].reverse().filter((dead) => {
    const key = `${dead.hero}:${!!dead.evolved}`;
    if (dead.color === color || dead.type === 'k' || seen.has(key) || !ownForm(dead)) return false;
    seen.add(key);
    return true;
  });
}

/** Dadu Yumeko: angka 1–6 yang bisa diulang (tergantung keadaan papan, bukan Math.random). */
function rollDie(state: State, salt: number): number {
  let h = state.ply * 2654435761 + salt * 40503 + state.pieces.length * 97 + state.energy.w * 13 + state.energy.b * 7;
  h = (h ^ (h >>> 15)) >>> 0;
  return (h % 6) + 1;
}

function kingAct(state: State, piece: Piece, targets: string[]): State {
  let next = clone(state);
  const king = next.pieces.find((p) => p.id === piece.id)!;
  const rule = kingRuleOf(king)!;
  use(king, 'king', state.ply + 1);
  const [first, second] = targets;
  const color = king.color;
  const back: Piece[] = [];
  switch (rule.ability) {
    case 'geass': {
      const enemy = pieceAt(next, first)!;
      const [copy, traitor] = asTraitor(next, enemy);
      next = run(copy, traitor.id, second);
      const moved = next.pieces.find((p) => p.id === enemy.id);
      if (moved) Object.assign(moved, { color: other(color), geassed: true });
      // Penangkapan tetap dihitung sebagai kematian di tim lawan.
      next.pieces.find((p) => p.id === king.id)!.used = { ...king.used };
      break;
    }
    case 'wall':
      next.pieces.push({ id: newId(next), color, type: 'p', square: first, home: first, hero: 'wall', shielded: false, frozen: false, revived: false, wall: next.ply + WALL_TURNS * 2 });
      break;
    case 'dice': {
      const rolls = [rollDie(next, 1)];
      if (rolls[0] === 6 && has(king, 'reroll')) {
        rolls.push(rollDie(next, 2));
        proc(next, king);
      }
      let wanted = first.startsWith('dead:') ? Number(first.slice(5)) : undefined;
      let spot = first.startsWith('dead:') ? second : first;
      for (const roll of rolls) {
        if (roll >= 4 && next.fallenPawns[color] > 0) {
          // Pion pertama sesuai pilihan; dadu 6 yang memberi Pion kedua mengisinya otomatis.
          const home = pieceAt(next, spot) ? pawnHomes(next, color)[0] : spot;
          if (home) revivePawn(next, color, home, wanted);
          wanted = undefined;
          spot = king.square;
        }
        if (roll === 1) next.skipNext = color;
      }
      next.roll = rolls;
      break;
    }
    case 'whisper':
      kill(next, pieceAt(next, first)!, { by: king, color, direct: false, sure: true, noRevive: true }, back);
      break;
    case 'deathNote':
      pieceAt(next, first)!.doomLeft = DEATH_NOTE_TURNS;
      break;
    case 'swap': {
      const a = pieceAt(next, first)!;
      const b = pieceAt(next, second)!;
      [a.square, b.square] = [b.square, a.square];
      break;
    }
    case 'theWorld':
      next.free = true;
      next.skipNext = other(color);
      next.timeStop = other(color);
      break;
    case 'summon':
      next.pieces.push({ id: newId(next), color, type: 'n', square: first, home: first, hero: 'deathknight', shielded: false, frozen: false, revived: false, summonEnd: next.ply + SUMMON_TURNS * 2 });
      break;
    case 'predator': {
      const dead = next.fallen.find((p) => `dead:${p.id}` === first)!;
      Object.assign(pieceAt(next, second)!, { copied: { type: dead.type, hero: dead.hero!, evolved: !!dead.evolved }, tier: 0 });
      break;
    }
    case 'relocate':
      pieceAt(next, first)!.square = second;
      break;
  }
  back.forEach((p) => respawn(next, p));
  return next;
}

const sameAction = (a: Action, b: Action) =>
  a.kind === b.kind && a.from === b.from && ((a as { to?: string }).to ?? '') === ((b as { to?: string }).to ?? '')
  && ((a as { targets?: string[] }).targets ?? []).join() === ((b as { targets?: string[] }).targets ?? []).join()
  && ((a as { tier?: number }).tier || 0) === ((b as { tier?: number }).tier || 0);

export function apply(state: State, action: Action): State {
  const { tier } = action as { tier?: number };
  if (tier !== undefined && (!Number.isInteger(tier) || tier < -1 || tier > 2)) throw new Error('Aksi tidak sah.');
  const piece = pieceAt(state, action.from);
  const legal = actionsFor(state, action.from);
  if (tier === -1) {
    // Tangkapan biasa tanpa efek: hanya untuk bidak roster yang menangkap.
    const target = action.kind === 'move' ? pieceAt(state, action.to) : undefined;
    const ok = !!piece && !!formOf(piece) && !!target && target.color !== piece.color
      && legal.some((a) => a.kind === 'move' && a.to === (action as { to: string }).to && !a.tier);
    if (!ok) throw new Error('Aksi tidak sah.');
  } else if (!legal.some((a) => sameAction(a, action))) throw new Error('Aksi tidak sah.');
  // Tangkapan biasa bisa berbeda hasilnya dari jurus, jadi diperiksa sendiri saat diskak.
  if (tier === -1 && !escapes(state, action)) throw new Error('Aksi tidak sah.');
  return advance(state, action);
}

/** Gerak yang benar-benar terjadi: bidak Bingung nyasar ke petak sah lain (deterministik, supaya server dan bot sepakat). */
export function confusedMove(state: State, action: Action): Action {
  const piece = action.kind === 'move' ? pieceAt(state, action.from) : undefined;
  if (action.kind !== 'move' || !piece?.confused) return action;
  if (pieceAt(state, action.to)?.color === piece.color) return action; // kemampuan pasif tidak ikut nyasar
  const others = actionsFor(state, piece.square).filter((a) => a.kind === 'move' && !a.tier && a.to !== action.to && pieceAt(state, a.to)?.color !== piece.color);
  const seed = state.ply * 7 + piece.id * 13 + action.to.charCodeAt(0) * 3 + action.to.charCodeAt(1);
  return others[seed % others.length] ?? action;
}

const canAct = (state: State) =>
  state.pieces.some((p) => p.color === state.turn && !p.frozen && openActions(state, p.square).length > 0);

/** Seperti apply tanpa pemeriksaan; hanya untuk aksi yang berasal dari legalActions. */
export function advance(state: State, action: Action): State {
  const next = resolve(state, confusedMove(state, action));
  // Skakmat memenangkan lawan tanpa harus memakan Raja; buntu tanpa skak = seri.
  if (!next.winner && stuck(next)) {
    next.winner = inCheck(next, next.turn) ? other(next.turn) : 'draw';
    if (next.winner === 'draw') next.drawBy = 'stalemate';
  }
  if (!next.winner && next.turn !== state.turn) countDraws(state, next);
  return next;
}

/** Posisi untuk hitungan pengulangan: letak dan keadaan bidak (hak rokade), bukan energi atau jeda jurus. */
const positionKey = (state: State) => [
  state.turn,
  state.enPassant && state.ply === state.enPassant.ply + 1 ? state.enPassant.square : '',
  ...state.pieces.map((p) => [p.square, p.color, p.type, p.hero, +!!p.evolved, +(!!p.moved && (p.type === 'k' || p.type === 'r')), +p.frozen, +p.shielded, p.burnLeft ?? 0, p.confused ?? 0].join()).sort(),
].join(';');

/** Seri kalau posisi yang sama muncul 3 kali, atau 50 langkah tiap pihak tanpa tangkapan dan gerak Pion. */
function countDraws(before: State, next: State) {
  const pawns = (s: State) => s.pieces.filter((p) => p.type === 'p').map((p) => `${p.id}${p.square}`).sort().join();
  const progress = next.pieces.length < before.pieces.length || pawns(next) !== pawns(before);
  next.quiet = progress ? 0 : (before.quiet ?? 0) + 1;
  const seen = progress ? {} : before.seen ?? { [positionKey(before)]: 1 };
  const key = positionKey(next);
  next.seen = { ...seen, [key]: (seen[key] ?? 0) + 1 };
  const drawBy = next.seen[key]! >= 3 ? 'repetition' : next.quiet >= 100 ? 'fifty' : undefined;
  if (drawBy) Object.assign(next, { winner: 'draw', drawBy });
}

/** Menjalankan satu aksi sampai giliran berpindah, tanpa memeriksa skakmat. */
function resolve(state: State, action: Action): State {
  const next = perform({ ...state, procs: undefined }, action);
  if (next.rewind) {
    // Papan kembali; energi yang terpakai tidak kembali, dan jeda pasifnya tetap tercatat.
    const saved = next.rewind;
    const pieces = state.pieces.map((p) => (saved.includes(p.id) ? { ...p, used: { ...p.used, rewind: state.ply } } : p));
    const back = { ...state, pieces, banned: [...(state.banned ?? []), actionKey(action)], energy: { ...state.energy, [state.turn]: next.energy[state.turn] } };
    back.procs = next.procs;
    if (!canAct(back)) endTurn(back);
    return back;
  }
  settle(next, true);
  if (next.winner) return next;
  if (next.free) {
    next.free = undefined;
    return next;
  }
  if (next.bonus) {
    if (bonusPieces(next).some((p) => bonusTargets(next, p).length)) return next;
    next.bonus = undefined;
  }
  endTurn(next);
  settle(next, false);
  // Kalau semua bidak beku atau terkurung, giliran dilewati.
  if (!next.winner && !canAct(next)) {
    endTurn(next);
    if (!canAct(next)) next.winner = 'draw';
  }
  return next;
}
