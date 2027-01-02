// Aturan ruangan online. Tidak bergantung pada Supabase supaya bisa dites.
import { Chess } from 'chess.js';
import { DEFAULT_LINEUPS, heroOf, lineupFrom, variantFrom, type Hero, type Lineup, type Variant } from '../../../src/custom/characters.ts';
import { clockFrom, clockMs, type ClockId } from '../../../src/clocks.ts';
import { advance, apply, newGame, type Action, type State } from '../../../src/custom/engine.ts';

export type Seat = 'w' | 'b';
export type Mode = 'normal' | 'custom';

/** Akhir permainan: mate termasuk Raja yang gugur di mode Anime. */
export interface Ending {
  winner: Seat | 'draw';
  by: 'mate' | 'draw' | 'resign' | 'time' | 'left';
}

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
  /** Jam catur; kosong di ruangan tanpa jam dan ruangan lama. */
  clock?: ClockId | null;
  /** Sisa waktu pada saat turn_at. */
  white_ms?: number | null;
  black_ms?: number | null;
  /** Pemain yang jamnya berjalan, dan sejak kapan (ms); turn_at kosong = jam berhenti. */
  turn?: Seat | null;
  turn_at?: number | null;
  /** Hasil akhir; ruangan lama yang selesai tidak mengisinya. */
  winner?: Ending['winner'] | null;
  ended_by?: Ending['by'] | null;
  /** Akun pemilik kursi; kosong untuk tamu. Nama dan peringkat dicatat saat ia duduk. */
  white_user?: string | null;
  black_user?: string | null;
  white_name?: string | null;
  black_name?: string | null;
  white_elo?: number | null;
  black_elo?: number | null;
  /** Dihitung untuk peringkat; perubahannya terisi setelah permainan selesai. */
  rated?: boolean | null;
  white_delta?: number | null;
  black_delta?: number | null;
  /** Pemain yang menawarkan seri dan belum dijawab. */
  draw_offer?: Seat | null;
  /** Jumlah langkah saat seri terakhir ditawarkan. */
  draw_ply?: number | null;
  /** Pemain yang mengajak tanding ulang, dan ruangan barunya setelah disetujui. */
  rematch?: Seat | null;
  next_id?: string | null;
}

export interface Player { id: string; name: string }

/** Permainan berperingkat antara dua orang yang sama, per 24 jam; mencegah menaikkan peringkat dengan akun sendiri. */
export const MAX_PAIR_GAMES = 5;
/** Langkah (kedua pihak dihitung) sebelum seri boleh ditawarkan lagi, supaya lawan tidak terus diganggu. */
export const DRAW_WAIT = 10;

export interface Store {
  create(room: Omit<Row, 'id' | 'moves' | 'resigned' | 'version'> & { id?: string }): Promise<Row>;
  get(id: string): Promise<Row | null>;
  /** Hanya menyimpan kalau version masih sama; null berarti keduluan permintaan lain. */
  update(id: string, version: number, patch: Partial<Row>): Promise<Row | null>;
  ratingOf?(user: string, mode: Mode): Promise<number>;
  /** Jumlah permainan berperingkat kedua akun ini dalam 24 jam terakhir. */
  pairGames?(a: string, b: string): Promise<number>;
  /** Menghitung peringkat ruangan yang selesai, tepat satu kali; null kalau tidak ada yang perlu dihitung. */
  settle?(id: string): Promise<Row | null>;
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
  ended: Ending | null;
  rated?: boolean;
  /** Pemain yang masuk akun; null untuk tamu. */
  players?: Record<Seat, { name: string; rating: number; delta: number | null } | null>;
  /** Sisa waktu saat jawaban ini dibuat; tidak ada kalau ruangannya tanpa jam. */
  clock?: { w: number; b: number; running: Seat | null };
  /** Tawaran seri yang belum dijawab, dan jumlah langkah saat tawaran berikutnya boleh dikirim. */
  draw?: { offer: Seat | null; from: number };
  rematch?: Seat | null;
  /** Ruangan tanding ulang; tokennya sama dengan ruangan ini. */
  next?: string | null;
  version: number;
}

/** Yang diketahui server di luar isi ruangan. */
export interface Context {
  now: number;
  /** Benar kalau pemain itu sudah cukup lama terputus. */
  away(id: string, seat: Seat): boolean;
  /** Benar kalau halaman permainannya sedang terbuka. */
  here?(id: string, seat: Seat): boolean;
  /** Akun yang mengirim perintah ini. */
  user?: Player | null;
}

export type Result =
  | { status: 200; body: RoomState; changed: boolean }
  | { status: 400 | 403 | 404 | 409; body: { error: string }; changed: false };

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (status: 400 | 403 | 404 | 409, error: string): Result => ({ status, body: { error }, changed: false });

const other = (seat: Seat): Seat => (seat === 'w' ? 'b' : 'w');
const msKey = (seat: Seat) => (seat === 'w' ? 'white_ms' : 'black_ms');

const endingOf = (row: Row): Ending | null =>
  row.winner && row.ended_by ? { winner: row.winner, by: row.ended_by } : row.resigned ? { winner: other(row.resigned), by: 'resign' } : null;

/** Sisa waktu satu pemain sekarang; bisa negatif. */
const timeLeft = (row: Row, seat: Seat, now: number) =>
  (row[msKey(seat)] ?? 0) - (row.turn === seat && row.turn_at ? Math.max(0, now - row.turn_at) : 0);

/** Menghentikan jam dan mencatat hasil akhir. */
const finish = (row: Row, ending: Ending, now: number): Partial<Row> => ({
  winner: ending.winner,
  ended_by: ending.by,
  ...(row.clock && { white_ms: Math.max(0, Math.round(timeLeft(row, 'w', now))), black_ms: Math.max(0, Math.round(timeLeft(row, 'b', now))), turn_at: null }),
});

/** Jam setelah satu langkah. Tambahan waktu diberikan saat giliran berpindah, bukan di tengah gerak tambahan. */
function pressClock(row: Row, seat: Seat, next: Seat, now: number): Partial<Row> {
  if (!row.clock) return {};
  const step = next === seat ? 0 : clockMs(row.clock).step;
  return { [msKey(seat)]: Math.round(timeLeft(row, seat, now)) + step, turn: next, turn_at: now };
}

/** Waktu habis berarti kalah; catur biasa seri kalau lawannya tinggal Raja. */
function timeoutOf(row: Row, now: number): Ending | null {
  if (!row.clock || !row.turn || !row.turn_at || row.winner || timeLeft(row, row.turn, now) > 0) return null;
  const winner = other(row.turn);
  if (row.mode === 'normal') {
    const game = new Chess();
    for (const san of row.moves) game.move(san);
    if (game.board().flat().filter((p) => p?.color === winner).length === 1) return { winner: 'draw', by: 'time' };
  }
  return { winner, by: 'time' };
}

/** Kolom akun untuk satu kursi. */
async function seatPlayer(store: Store, seat: Seat, mode: Mode, user: Player | null | undefined): Promise<Partial<Row>> {
  if (!user) return {};
  const elo = (await store.ratingOf?.(user.id, mode)) ?? null;
  return seat === 'w' ? { white_user: user.id, white_name: user.name, white_elo: elo } : { black_user: user.id, black_name: user.name, black_elo: elo };
}

/** Menyimpan perubahan; kalau permainannya selesai, peringkatnya langsung dihitung. */
async function save(store: Store, row: Row, patch: Partial<Row>): Promise<Row | null> {
  const stored = await store.update(row.id, row.version, { ...patch, version: row.version + 1 });
  return stored?.winner && stored.rated ? ((await store.settle?.(row.id)) ?? stored) : stored;
}

/** Dipanggil server secara berkala: menutup ruangan yang waktunya habis tanpa ada yang bertanya. */
export async function closeOverdue(id: string, store: Store, now: number): Promise<boolean> {
  const row = await store.get(id);
  const timeout = row && timeoutOf(row, now);
  if (timeout) return !!(await save(store, row, finish(row, timeout, now)));
  return !!(await store.settle?.(id));
}

const playersOf = (row: Row): RoomState['players'] => ({
  w: row.white_name ? { name: row.white_name, rating: row.white_elo ?? 0, delta: row.white_delta ?? null } : null,
  b: row.black_name ? { name: row.black_name, rating: row.black_elo ?? 0, delta: row.black_delta ?? null } : null,
});

const drawFrom = (row: Row) => (row.draw_ply == null ? 2 : row.draw_ply + DRAW_WAIT);

const ok = (row: Row, color: Seat, changed: boolean, now: number): Result => ({ status: 200, changed, body: viewOf(row, color, now) });

/** Ruangan seperti yang dilihat salah satu pemainnya; token tidak pernah ikut. */
export function viewOf(row: Row, color: Seat, now: number): RoomState {
  return {
    id: row.id,
    color,
    mode: row.mode,
    heroes: heroesOf(row),
    lineups: lineupsOf(row),
    variant: variantFrom(row.variant),
    moves: row.moves,
    opponentJoined: Boolean(row.white_hash && row.black_hash),
    resigned: row.resigned ?? null,
    ended: endingOf(row),
    rated: !!row.rated,
    players: playersOf(row),
    ...(row.clock && {
      clock: { w: Math.max(0, timeLeft(row, 'w', now)), b: Math.max(0, timeLeft(row, 'b', now)), running: row.turn_at ? (row.turn ?? null) : null },
    }),
    draw: { offer: row.draw_offer ?? null, from: drawFrom(row) },
    rematch: row.rematch ?? null,
    next: row.next_id ?? null,
    version: row.version,
  };
}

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

function moveCustom(row: Row, seat: Seat, input: unknown): { error: string; status: 400 | 409 } | { moves: string[]; turn: Seat; winner: State['winner'] } {
  let state = start(row);
  for (const saved of row.moves) state = advance(state, JSON.parse(saved) as Action);
  if (state.winner) return { status: 409, error: 'Permainan sudah selesai.' };
  if (state.turn !== seat) return { status: 409, error: 'Bukan giliran Anda.' };
  const action = toAction(input);
  if (!action) return { status: 400, error: 'Langkah tidak valid.' };
  try {
    state = apply(state, action);
  } catch {
    return { status: 400, error: 'Langkah tidak sah.' };
  }
  return { moves: [...row.moves, JSON.stringify(action)], turn: state.turn, winner: state.winner };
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

/** Permainan baru dengan pemain, susunan, dan pengaturan yang sama; warnanya ditukar. */
async function openRematch(store: Store, row: Row, id: string, now: number) {
  const { mode } = row;
  const white = row.black_user ? { id: row.black_user, name: row.black_name! } : null;
  const black = row.white_user ? { id: row.white_user, name: row.white_name! } : null;
  const base = row.clock ? clockMs(row.clock).base : 0;
  await store.create({
    id,
    mode,
    variant: row.variant,
    white_hero: row.black_hero,
    black_hero: row.white_hero,
    white_lineup: row.black_lineup,
    black_lineup: row.white_lineup,
    white_hash: row.black_hash,
    black_hash: row.white_hash,
    ...(await seatPlayer(store, 'w', mode, white)),
    ...(await seatPlayer(store, 'b', mode, black)),
    rated: !!row.rated && !!white && !!black && ((await store.pairGames?.(white.id, black.id)) ?? 0) < MAX_PAIR_GAMES,
    ...(row.clock && { clock: row.clock, white_ms: base, black_ms: base, turn: 'w' as const, turn_at: now }),
  });
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const seatOf = (row: Row, hash: string): Seat | null =>
  row.white_hash === hash ? 'w' : row.black_hash === hash ? 'b' : null;

export async function handle(input: unknown, store: Store, { now, away, here = () => true, user }: Context = { now: Date.now(), away: () => false }): Promise<Result> {
  const body = (input ?? {}) as Record<string, unknown>;
  const { action, token, id } = body;
  // Token dibuat di browser, jadi permintaan yang diulang tidak mengambil kursi kedua.
  if (typeof token !== 'string' || !UUID.test(token)) return fail(400, 'Token tidak valid.');
  const hash = await hashToken(token);

  if (action === 'create') {
    const color: Seat = body.color === 'b' ? 'b' : 'w';
    const mode: Mode = body.mode === 'custom' ? 'custom' : 'normal';
    const mine = seatSetup(body, mode, color);
    const clock = clockFrom(body.clock);
    const variant = mode === 'custom' ? variantFrom(body.variant) : 'free';
    const row = await store.create({
      mode,
      variant,
      ...(await seatPlayer(store, color, mode, user)),
      // Bidak anime dengan aturan catur biasa bukan ukuran kemampuan mode Anime.
      rated: body.rated === true && !!user && !!clock && variant !== 'basic',
      white_hero: color === 'w' ? mine.hero : null,
      black_hero: color === 'b' ? mine.hero : null,
      white_lineup: color === 'w' ? mine.lineup : null,
      black_lineup: color === 'b' ? mine.lineup : null,
      white_hash: color === 'w' ? hash : null,
      black_hash: color === 'b' ? hash : null,
      ...(clock && { clock, white_ms: clockMs(clock).base, black_ms: clockMs(clock).base }),
    });
    return ok(row, color, false, now);
  }

  if (typeof id !== 'string' || !UUID.test(id)) return fail(404, 'Ruangan tidak ditemukan.');
  let row = await store.get(id);
  if (!row) return fail(404, 'Ruangan tidak ditemukan.');
  const seat = seatOf(row, hash);

  if (action === 'join') {
    if (seat) return ok(row, seat, false, now);
    const empty: Seat | null = !row.white_hash ? 'w' : !row.black_hash ? 'b' : null;
    if (!empty) return fail(403, 'Ruangan sudah penuh.');
    const { hero, lineup } = seatSetup(body, row.mode, empty);
    const patch = empty === 'w' ? { white_hash: hash, white_hero: hero, white_lineup: lineup } : { black_hash: hash, black_hero: hero, black_lineup: lineup };
    const host = row.white_user ?? row.black_user;
    const rated = !!row.rated && !!host && !!user && host !== user.id && ((await store.pairGames?.(host, user.id)) ?? 0) < MAX_PAIR_GAMES;
    const joined = await save(store, row, { ...patch, ...(await seatPlayer(store, empty, row.mode, user)), rated, ...(row.clock && { turn: 'w' as const, turn_at: now }) });
    return joined ? ok(joined, empty, true, now) : fail(409, 'Ruangan baru saja berubah, coba lagi.');
  }

  if (!seat) return fail(403, 'Anda bukan pemain di ruangan ini.');

  // Waktu habis dicatat oleh permintaan pertama yang datang sesudahnya; browser kedua pemain bertanya saat jamnya nol.
  const timeout = timeoutOf(row, now);
  if (timeout) {
    row = (await save(store, row, finish(row, timeout, now))) ?? (await store.get(id));
    if (!row) return fail(404, 'Ruangan tidak ditemukan.');
  }
  if (action === 'get') return ok(row, seat, !!timeout, now);

  if (action === 'resign' || action === 'claim') {
    if (!row.white_hash || !row.black_hash) return fail(409, 'Menunggu teman bergabung.');
    if (endingOf(row) || isOver(row)) return fail(409, 'Permainan sudah selesai.');
    if (action === 'claim' && !away(id, other(seat))) return fail(409, 'Lawan masih tersambung.');
    const patch = action === 'claim'
      ? finish(row, { winner: seat, by: 'left' }, now)
      : { resigned: seat, ...finish(row, { winner: other(seat), by: 'resign' }, now) };
    const stored = await save(store, row, patch);
    return stored ? ok(stored, seat, true, now) : fail(409, 'Ruangan baru saja berubah, coba lagi.');
  }

  if (action === 'draw' || action === 'decline') {
    if (!row.white_hash || !row.black_hash) return fail(409, 'Menunggu teman bergabung.');
    if (endingOf(row) || isOver(row)) return fail(409, 'Permainan sudah selesai.');
    const offered = row.draw_offer === other(seat);
    if (row.draw_offer === seat || (action === 'decline' && !offered)) return ok(row, seat, false, now);
    if (!offered && row.moves.length < drawFrom(row)) return fail(409, 'Belum bisa menawarkan seri.');
    const stored = await save(store, row, action === 'decline' ? { draw_offer: null }
      : offered ? { draw_offer: null, ...finish(row, { winner: 'draw', by: 'draw' }, now) }
      : { draw_offer: seat, draw_ply: row.moves.length });
    return stored ? ok(stored, seat, true, now) : fail(409, 'Ruangan baru saja berubah, coba lagi.');
  }

  if (action === 'rematch') {
    if (!row.white_hash || !row.black_hash || !(endingOf(row) || isOver(row))) return fail(409, 'Permainan belum selesai.');
    if (row.next_id || row.rematch === seat) return ok(row, seat, false, now);
    if (!here(id, other(seat))) return fail(409, 'Lawan sudah pergi.');
    // Nomornya dicatat lebih dulu, supaya dua persetujuan bersamaan tidak membuat dua permainan.
    const next = row.rematch ? crypto.randomUUID() : null;
    const stored = await save(store, row, next ? { next_id: next } : { rematch: seat });
    if (!stored) return fail(409, 'Ruangan baru saja berubah, coba lagi.');
    if (next) await openRematch(store, stored, next, now);
    return ok(stored, seat, true, now);
  }

  if (action === 'move') {
    // Melangkah berarti menolak tawaran seri lawan.
    const answer = row.draw_offer === other(seat) ? { draw_offer: null } : {};
    if (!row.white_hash || !row.black_hash) return fail(409, 'Menunggu teman bergabung.');
    if (endingOf(row)) return fail(409, 'Permainan sudah selesai.');
    if (row.mode === 'custom') {
      const result = moveCustom(row, seat, body.move);
      if ('error' in result) return fail(result.status, result.error);
      const stored = await save(store, row, {
        moves: result.moves,
        ...answer,
        ...(result.winner ? finish(row, { winner: result.winner, by: result.winner === 'draw' ? 'draw' : 'mate' }, now) : pressClock(row, seat, result.turn, now)),
      });
      return stored ? ok(stored, seat, true, now) : fail(409, 'Langkah keduluan, coba lagi.');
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
    const saved = await save(store, row, {
      moves: game.history(),
      ...answer,
      ...(game.isGameOver() ? finish(row, game.isCheckmate() ? { winner: seat, by: 'mate' } : { winner: 'draw', by: 'draw' }, now) : pressClock(row, seat, other(seat), now)),
    });
    return saved ? ok(saved, seat, true, now) : fail(409, 'Langkah keduluan, coba lagi.');
  }

  return fail(400, 'Perintah tidak dikenal.');
}
