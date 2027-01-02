/** Pilihan jam catur: menit awal + detik tambahan tiap giliran. Kosong = tanpa jam. Dipakai game dan server. */
export const CLOCKS = ['', '3+2', '5+3', '10+5', '15+10'] as const;
export type ClockId = (typeof CLOCKS)[number];

/** Pilihan jam saat mencari lawan; sengaja sedikit supaya pemain tidak terpencar. */
export const QUEUE_CLOCKS = ['5+3', '10+5'] as const satisfies readonly ClockId[];

/** Selama ini mencari tanpa hasil, lawannya diganti bot. */
export const BOT_AFTER_MS = 120_000;

export const clockFrom = (input: unknown, fallback: ClockId = ''): ClockId => CLOCKS.find((c) => c === input) ?? fallback;

export function clockMs(id: ClockId): { base: number; step: number } {
  const [minutes, seconds] = id.split('+').map(Number);
  return { base: minutes * 60_000, step: seconds * 1000 };
}
