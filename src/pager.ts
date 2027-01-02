// Daftar panjang dibagi per halaman.
import { tr } from './i18n';

const open: Record<string, number> = {};

/** Nomor halaman yang benar-benar ada: daftar bisa memendek selagi dibuka. */
export const clampPage = (page: number, count: number, size: number) => Math.max(0, Math.min(page, Math.ceil(count / size) - 1));

/** Isi halaman yang sedang dibuka, nomor urut pertamanya, dan tombol pindahnya (kosong kalau cukup satu halaman). */
export function paged<T>(key: string, list: readonly T[], size: number) {
  const pages = Math.ceil(list.length / size);
  const page = (open[key] = clampPage(open[key] ?? 0, list.length, size));
  const button = (to: number, label: string, text: string) => `<button type="button" data-turn="${key}:${to}" aria-label="${label}" ${to < 0 || to >= pages ? 'disabled' : ''}>${text}</button>`;
  return {
    first: page * size,
    items: list.slice(page * size, (page + 1) * size),
    nav: pages < 2 ? '' : `<div class="pager" role="group" aria-label="${tr('Pages', 'Halaman')}">${button(page - 1, tr('Previous page', 'Halaman sebelumnya'), '‹')}<span aria-live="polite">${tr(`Page ${page + 1} of ${pages}`, `Halaman ${page + 1} dari ${pages}`)}</span>${button(page + 1, tr('Next page', 'Halaman berikutnya'), '›')}</div>`,
  };
}

/** Membuka halaman dari nilai data-turn sebuah tombol. */
export function turnPage(turn: string) {
  const [key, page] = turn.split(':');
  open[key] = Number(page);
}
