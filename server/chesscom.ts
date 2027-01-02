// Nilai awal mode Normal dari chess.com. Pemilik akun dibuktikan dengan kode di kolom Location profilnya.
import type { Player } from '../supabase/functions/game/logic.ts';
import type { Ladder } from './ladder.ts';

/** Nilai impor tertinggi, supaya papan peringkat tidak langsung dikuasai nilai dari luar. */
export const MAX_IMPORT = 2000;
const MIN_IMPORT = 100;
/** Nilai dari beberapa permainan saja belum berarti apa-apa. */
export const MIN_GAMES = 10;
const USERNAME = /^[a-z0-9_-]{2,25}$/;

/** `code` dibaca halaman game untuk memilih pesannya. */
export interface ImportReply { status: number; body: { code: string } | { username: string; proof: string; rating: number; done: boolean } }
const fail = (status: number, code: string): ImportReply => ({ status, body: { code } });

interface Profile { player_id: number; username: string; status: string; location?: string }
interface Stats { chess_rapid?: { last?: { rating: number }; record?: { win: number; loss: number; draw: number } } }

/** Tanpa `confirm` hanya menunjukkan nilai dan kodenya; dengan `confirm` kodenya diperiksa lalu nilainya disimpan. */
export async function importRating(input: unknown, player: Player, ladder: Ladder, sign: (text: string) => string, get: typeof fetch): Promise<ImportReply> {
  const { username, confirm } = (input ?? {}) as Record<string, unknown>;
  const name = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!USERNAME.test(name)) return fail(400, 'CHESSCOM_NOT_FOUND');
  // Baris peringkat ada = sudah mengimpor atau sudah bermain peringkat.
  if ((await ladder.standings('normal', player.id)).me) return fail(409, 'CHESSCOM_LATE');

  const ask = async <T>(path: string): Promise<T | null> => {
    const res = await get(`https://api.chess.com/pub/player/${name}${path}`, { headers: { 'User-Agent': 'chess-rating-import' }, signal: AbortSignal.timeout(8000) });
    if (res.status === 404 || res.status === 410) return null;
    if (!res.ok) throw new Error(`chess.com menjawab ${res.status}`);
    return (await res.json()) as T;
  };
  let profile: Profile | null;
  let stats: Stats | null;
  try {
    // Berurutan: chess.com membatasi permintaan yang bersamaan.
    profile = await ask<Profile>('');
    stats = profile && (await ask<Stats>('/stats'));
  } catch (e) {
    console.error(e);
    return fail(502, 'CHESSCOM_DOWN');
  }
  if (!profile || !Number.isSafeInteger(profile.player_id) || String(profile.status).startsWith('closed')) return fail(404, 'CHESSCOM_NOT_FOUND');
  const { last, record } = stats?.chess_rapid ?? {};
  if (!last || !Number.isFinite(last.rating) || !record || record.win + record.loss + record.draw < MIN_GAMES) return fail(422, 'CHESSCOM_FEW_GAMES');
  const rating = Math.round(Math.min(MAX_IMPORT, Math.max(MIN_IMPORT, last.rating)));
  // Terikat ke akun di sini dan akun chess.com-nya, jadi tetap sama kalau pemain kembali besok.
  const proof = `ANI-${sign(`chesscom:${player.id}:${profile.player_id}`).slice(0, 8).toUpperCase()}`;

  if (confirm === true) {
    if (!String(profile.location ?? '').toUpperCase().includes(proof)) return fail(403, 'CHESSCOM_NO_CODE');
    const saved = await ladder.startFrom(player, profile.player_id, rating);
    if (saved !== 'ok') return fail(409, saved === 'late' ? 'CHESSCOM_LATE' : 'CHESSCOM_TAKEN');
  }
  return { status: 200, body: { username: name, proof, rating, done: confirm === true } };
}
