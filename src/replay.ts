// Tombol putar ulang di samping papan, dipakai kedua mode.
import { tr } from './i18n';
import { asAdmin } from './match';

const svg = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${path}"/></svg>`;
const ICON = {
  first: svg('M5 5h3v14H5zM20 5v14L9 12z'),
  back: svg('m15.500 3.500 2.500 2.500-6 6 6 6-2.500 2.500L7 12z'),
  play: svg('M7 4v16l13-8z'),
  pause: svg('M6 5h4v14H6zM14 5h4v14h-4z'),
  next: svg('M8.500 3.500 6 6l6 6-6 6 2.500 2.500L17 12z'),
  last: svg('M16 5h3v14h-3zM4 5v14l11-7z'),
};

/** Link ke putar ulang sebuah permainan. */
export const replayLink = (mode: string, id: string, rival: string) =>
  `<a class="replay-link" href="/${mode === 'custom' ? 'custom' : 'normal'}.html?replay=${id}" aria-label="${tr('Replay the game against', 'Putar ulang permainan lawan')} ${rival}" title="${tr('Replay', 'Putar ulang')}">${ICON.play}</a>`;

/** `show` menggambar papan sesudah n langkah (`step`: maju satu langkah, boleh beranimasi) dan mengembalikan jeda sebelum langkah berikutnya. */
export function mountReplay(total: number, show: (n: number, step: boolean) => number) {
  let at = 0;
  let timer = 0;
  let playing = false;
  const box = Object.assign(document.createElement('section'), { className: 'replay', ariaLabel: tr('Replay', 'Putar ulang') });
  const text = document.createElement('p');
  const row = document.createElement('div');
  const button = (icon: string, label: string, run: () => void) => {
    const el = Object.assign(document.createElement('button'), { type: 'button', innerHTML: icon, ariaLabel: label, title: label });
    el.addEventListener('click', run);
    return el;
  };
  const jump = (n: number) => {
    playing = false;
    go(n);
  };
  const first = button(ICON.first, tr('First move', 'Langkah pertama'), () => jump(0));
  const back = button(ICON.back, tr('Previous move', 'Langkah sebelumnya'), () => jump(at - 1));
  const play = button(ICON.play, '', () => {
    playing = !playing;
    if (playing) go(at === total ? 0 : at + 1);
    else go(at);
  });
  play.className = 'primary';
  const next = button(ICON.next, tr('Next move', 'Langkah berikutnya'), () => jump(at + 1));
  const last = button(ICON.last, tr('Last move', 'Langkah terakhir'), () => jump(total));
  row.append(first, back, play, next, last);
  const exit = Object.assign(document.createElement('a'), { className: 'button', href: asAdmin ? '/admin.html' : '/#profil', textContent: asAdmin ? tr('Back to admin', 'Kembali ke admin') : tr('Back to your games', 'Kembali ke riwayat') });
  box.append(text, row, exit);
  document.getElementById('status')!.after(box);

  function go(n: number) {
    clearTimeout(timer);
    const to = Math.max(0, Math.min(total, n));
    const wait = to === at && n ? 0 : show(to, to === at + 1);
    at = to;
    if (at === total) playing = false;
    if (playing) timer = window.setTimeout(() => go(at + 1), wait);
    text.textContent = total ? tr(`Move ${at} of ${total}`, `Langkah ${at} dari ${total}`) : tr('This game has no moves.', 'Permainan ini tidak berisi langkah.');
    first.disabled = back.disabled = at === 0;
    next.disabled = last.disabled = at === total;
    play.disabled = !total;
    play.innerHTML = playing ? ICON.pause : ICON.play;
    play.ariaLabel = play.title = playing ? tr('Pause', 'Jeda') : tr('Play', 'Putar');
  }
  document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]') || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    jump(at + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  go(0);
}
