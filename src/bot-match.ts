// Permainan lawan bot yang didapat dari Cari lawan: level dari nilai pemain, warna acak, dengan jam, tanpa Undo.
import { clockFrom, clockMs, QUEUE_CLOCKS, type ClockId } from './clocks';
import { tr } from './i18n';
import { loadPrefs, type Mode, type Prefs } from './prefs';

type Seat = 'w' | 'b';
export interface BotMatch { level: number; color: Seat; clock: ClockId }

export const botMatchUrl = (mode: Mode, { level, color, clock }: BotMatch) => `/${mode}.html?${new URLSearchParams({ bot: String(level), color, clock })}`;

/** null kalau halaman ini bukan hasil Cari lawan. */
export function botMatchFrom(search: string): BotMatch | null {
  const query = new URLSearchParams(search);
  const level = Number(query.get('bot'));
  if (![1, 2, 3, 4, 5].includes(level)) return null;
  return { level, color: query.get('color') === 'b' ? 'b' : 'w', clock: QUEUE_CLOCKS.find((c) => c === clockFrom(query.get('clock'))) ?? '10+5' };
}

export const botMatch = botMatchFrom(globalThis.location?.search ?? '');

/** Pilihan untuk halaman permainan. Lewat Cari lawan tidak ada varian dan larangan, dan pilihan di menu tidak ikut berubah. */
export function gamePrefs(): Prefs {
  return botMatch ? { ...loadPrefs([]), opponent: 'bot', level: botMatch.level, color: botMatch.color, variant: 'free', banOn: false } : loadPrefs();
}

export const foundBotText = () => tr('No opponent was found in 2 minutes, so you are playing a bot. Your rating does not change.', 'Lawan tidak ditemukan dalam 2 menit, jadi Anda melawan bot. Nilai peringkat tidak berubah.');

/** Jam di layar sendiri, dengan aturan yang sama seperti di server: tambahan diberikan saat giliran berpindah. */
export function localClock(id: ClockId, now: () => number = Date.now) {
  const { base, step } = clockMs(id);
  let ms = { w: base, b: base };
  let running: Seat | null = null;
  let since = 0;
  const left = (seat: Seat) => ms[seat] - (running === seat ? now() - since : 0);
  return {
    left,
    get running() { return running; },
    /** Mencocokkan jam dengan giliran di papan; null kalau permainan berhenti. */
    sync(turn: Seat | null) {
      if (turn === running) return;
      if (running) ms[running] = Math.max(0, left(running)) + (turn ? step : 0);
      running = turn;
      since = now();
    },
    /** `saved`: sisa waktu sebelum halaman dimuat ulang. */
    reset(saved?: Record<Seat, number>) {
      ms = saved ? { ...saved } : { w: base, b: base };
      running = null;
    },
    save: () => ({ w: left('w'), b: left('b') }),
  };
}
