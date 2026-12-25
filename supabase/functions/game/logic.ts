// Aturan ruangan online. Tidak bergantung pada Supabase supaya bisa dites.
import { Chess } from 'chess.js';
import { DEFAULT_LINEUPS, heroOf, lineupFrom, variantFrom, type Hero, type Lineup, type Variant } from '../../../src/custom/characters.ts';
import { advance, apply, newGame, type Action, type State } from '../../../src/custom/engine.ts';

export type Seat = 'w' | 'b';
export type Mode = 'normal' | 'custom';

export interface Row {
  id: string;
  mode: Mode;
  white_hero: Hero | null;
  black_hero: Hero | null;
  white_lineup?: Lineup | null;
  black_lineup?: Lineup | null;
  variant?: Variant | null;
  /** Pemain yang menyerah; permainan selesai dan lawannya menang. */
  resigned: Seat | null;
  moves: string[];
  white_hash: string | null;
  black_hash: string | null;
  version: number;
}

export interface Store {
  create(room: Pick<Row, 'mode' | 'white_hash' | 'black_hash' | 'white_hero' | 'black_hero' | 'white_lineup' | 'black_lineup' | 'variant'>): Promise<Row>;
  get(id: string): Promise<Row | null>;
  /** Hanya menyimpan kalau version masih sama; null berarti keduluan permintaan lain. */
  update(id: string, version: number, patch: Partial<Row>): Promise<Row | null>;
}

export interface RoomState {
  id: string;
  color: Seat;
  mode: Mode;
  heroes: Record<Seat, Hero>;
  /** Custom: karakter tiap bidak; tidak ada di ruangan lama. */
  lineups?: Record<Seat, Lineup>;
  variant?: Variant;
  /** Normal: notasi SAN. Custom: aksi dalam bentuk JSON. */
  moves: string[];
  opponentJoined: boolean;
  /** Pemain yang menyerah, kalau ada. */
  resigned: Seat | null;
  version: number;
}

export type Result =
  | { status: 200; body: RoomState; changed: boolean }
  | { status: 400 | 403 | 404 | 409; body: { error: string }; changed: false };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (status: 400 | 403 | 404 | 409, error: string): Result => ({ status, body: { error }, changed: false });

const ok = (row: Row, color: Seat, changed: boolean): Result => ({
  status: 200,
  changed,
  body: {
    id: row.id,
    color,
    mode: row.mode,
    heroes: heroesOf(row),
    lineups: lineupsOf(row),
    variant: variantFrom(row.variant),
    moves: row.moves,
    opponentJoined: Boolean(row.white_hash && row.black_hash),
    resigned: row.resigned ?? null,
    version: row.version,
  },
});

const HEROES: Hero[] = ['penyihir', 'bangkit', 'waktu'];

export const heroesOf = (row: Pick<Row, 'white_hero' | 'black_hero'>): Record<Seat, Hero> => ({
  w: row.white_hero ?? 'penyihir',
  b: row.black_hero ?? 'penyihir',
});

/** Tiap pemain membawa pilihan Ratunya sendiri. */
function heroFor(input: unknown, seat: Seat): Hero {
  const chosen = (input as Partial<Record<Seat, unknown>> | undefined)?.[seat];
  return HEROES.includes(chosen as Hero) ? (chosen as Hero) : 'penyihir';
}

/** Kursi yang belum terisi memakai susunan bawaan. */
function lineupsOf(row: Pick<Row, 'white_lineup' | 'black_lineup'>): Record<Seat, Lineup> | undefined {
  if (!row.white_lineup && !row.black_lineup) return undefined;
  return { w: row.white_lineup ?? DEFAULT_LINEUPS.w, b: row.black_lineup ?? DEFAULT_LINEUPS.b };
}

/** Kolom susunan dan Ratu milik satu kursi, dari masukan pemain. */
function seatSetup(body: Record<string, unknown>, mode: Mode, seat: Seat) {
  const lineup = mode === 'custom' && body.lineup ? lineupFrom(body.lineup, DEFAULT_LINEUPS[seat]) : null;
  return { lineup, hero: lineup ? heroOf(lineup.q) : heroFor(body.heroes, seat) };
}

const start = (row: Row): State => newGame(heroesOf(row), lineupsOf(row), variantFrom(row.variant));

/** Menyusun ulang aksi dari masukan, dengan urutan kunci yang dipakai mesin aturan. */
function toAction(input: unknown): Action | null {
  const a = (input ?? {}) as Record<string, unknown>;
  if (typeof a.from !== 'string') return null;
  // Kunci tier hanya disertakan bila ada, supaya riwayat langkah lama tetap sama bentuknya.
  const tier = typeof a.tier === 'number' ? { tier: a.tier } : {};
  if (a.kind === 'move' && typeof a.to === 'string') return { kind: 'move', from: a.from, to: a.to, ...tier };
  if (a.kind === 'attack' && Array.isArray(a.targets) && a.targets.length <= 2 && a.targets.every((t) => typeof t === 'string')) {
    return { kind: 'attack', from: a.from, targets: a.targets as string[], ...tier };
  }
  if (a.kind === 'pass') return { kind: 'pass', from: a.from };
  if (a.kind === 'skill' && Array.isArray(a.targets) && a.targets.length <= 2 && a.targets.every((t) => typeof t === 'string')) {
    return { kind: 'skill', from: a.from, targets: a.targets as string[] };
  }
  return null;
}

function moveCustom(row: Row, seat: Seat, input: unknown): { error: string; status: 400 | 409 } | { moves: string[] } {
  let state = start(row);
  for (const saved of row.moves) state = advance(state, JSON.parse(saved) as Action);
  if (state.winner) return { status: 409, error: 'Permainan sudah selesai.' };
  if (state.turn !== seat) return { status: 409, error: 'Bukan giliran Anda.' };
  const action = toAction(input);
  if (!action) return { status: 400, error: 'Langkah tidak valid.' };
  try {
    apply(state, action);
  } catch {
    return { status: 400, error: 'Langkah tidak sah.' };
  }
  return { moves: [...row.moves, JSON.stringify(action)] };
}

/** Sudah ada pemenang atau seri lewat langkah biasa? */
function isOver(row: Row): boolean {
  if (row.mode === 'custom') {
    let state = start(row);
    for (const saved of row.moves) state = advance(state, JSON.parse(saved) as Action);
    return Boolean(state.winner);
  }
  const game = new Chess();
  for (const san of row.moves) game.move(san);
  return game.isGameOver();
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const seatOf = (row: Row, hash: string): Seat | null =>
  row.white_hash === hash ? 'w' : row.black_hash === hash ? 'b' : null;

export async function handle(input: unknown, store: Store): Promise<Result> {
  const body = (input ?? {}) as Record<string, unknown>;
  const { action, token, id } = body;
  // Token dibuat di browser, jadi permintaan yang diulang tidak mengambil kursi kedua.
  if (typeof token !== 'string' || !UUID.test(token)) return fail(400, 'Token tidak valid.');
  const hash = await hashToken(token);

  if (action === 'create') {
    const color: Seat = body.color === 'b' ? 'b' : 'w';
    const mode: Mode = body.mode === 'custom' ? 'custom' : 'normal';
    const mine = seatSetup(body, mode, color);
    const row = await store.create({
      mode,
      variant: mode === 'custom' ? variantFrom(body.variant) : 'free',
      white_hero: color === 'w' ? mine.hero : null,
      black_hero: color === 'b' ? mine.hero : null,
      white_lineup: color === 'w' ? mine.lineup : null,
      black_lineup: color === 'b' ? mine.lineup : null,
      white_hash: color === 'w' ? hash : null,
      black_hash: color === 'b' ? hash : null,
    });
    return ok(row, color, false);
  }

  if (typeof id !== 'string' || !UUID.test(id)) return fail(404, 'Ruangan tidak ditemukan.');
  const row = await store.get(id);
  if (!row) return fail(404, 'Ruangan tidak ditemukan.');
  const seat = seatOf(row, hash);

  if (action === 'join') {
    if (seat) return ok(row, seat, false);
    const empty: Seat | null = !row.white_hash ? 'w' : !row.black_hash ? 'b' : null;
    if (!empty) return fail(403, 'Ruangan sudah penuh.');
    const { hero, lineup } = seatSetup(body, row.mode, empty);
    const patch = empty === 'w' ? { white_hash: hash, white_hero: hero, white_lineup: lineup } : { black_hash: hash, black_hero: hero, black_lineup: lineup };
    const joined = await store.update(id, row.version, { ...patch, version: row.version + 1 });
    return joined ? ok(joined, empty, true) : fail(409, 'Ruangan baru saja berubah, coba lagi.');
  }

  if (!seat) return fail(403, 'Anda bukan pemain di ruangan ini.');
  if (action === 'get') return ok(row, seat, false);

  if (action === 'resign') {
    if (!row.white_hash || !row.black_hash) return fail(409, 'Menunggu teman bergabung.');
    if (row.resigned || isOver(row)) return fail(409, 'Permainan sudah selesai.');
    const stored = await store.update(id, row.version, { resigned: seat, version: row.version + 1 });
    return stored ? ok(stored, seat, true) : fail(409, 'Ruangan baru saja berubah, coba lagi.');
  }

  if (action === 'move') {
    if (!row.white_hash || !row.black_hash) return fail(409, 'Menunggu teman bergabung.');
    if (row.resigned) return fail(409, 'Permainan sudah selesai.');
    if (row.mode === 'custom') {
      const result = moveCustom(row, seat, body.move);
      if ('error' in result) return fail(result.status, result.error);
      const stored = await store.update(id, row.version, { moves: result.moves, version: row.version + 1 });
      return stored ? ok(stored, seat, true) : fail(409, 'Langkah keduluan, coba lagi.');
    }
    // Riwayat diputar ulang supaya aturan pengulangan posisi ikut terhitung.
    const game = new Chess();
    for (const san of row.moves) game.move(san);
    if (game.isGameOver()) return fail(409, 'Permainan sudah selesai.');
    if (game.turn() !== seat) return fail(409, 'Bukan giliran Anda.');

    const { from, to, promotion } = body;
    if (typeof from !== 'string' || typeof to !== 'string') return fail(400, 'Langkah tidak valid.');
    try {
      game.move({ from, to, promotion: typeof promotion === 'string' ? promotion : undefined });
    } catch {
      return fail(400, 'Langkah tidak sah.');
    }
    const saved = await store.update(id, row.version, { moves: game.history(), version: row.version + 1 });
    return saved ? ok(saved, seat, true) : fail(409, 'Langkah keduluan, coba lagi.');
  }

  return fail(400, 'Perintah tidak dikenal.');
}
