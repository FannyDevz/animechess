// Hasil di akhir permainan sebagai modal (di HP bottom sheet): kedua pemain berhadapan, lalu main lagi atau pulang.
import { tr } from './i18n';

type Side = 'w' | 'b';

/** Permainan di layar ini sudah selesai: permainan baru tidak perlu ditanyakan lagi. */
export const isEnded = () => document.body.classList.contains('ended');

/** Langkah terakhir dan pita akhirnya terlihat dulu sebelum tertutup hasil. */
const SHOW_MS = 1800;
let timer = 0;

/** `me` kosong untuk dua pemain di satu layar. Nama dan wajah diambil dari bilah pemain. */
export function showResult(winner: Side | 'draw' | null, me: Side | null, online = false) {
  const box = document.getElementById('result') as HTMLDialogElement;
  const status = document.getElementById('status')!;
  const reason = status.textContent;
  const before = isEnded();
  document.body.classList.toggle('ended', !!winner);
  if (!winner) {
    clearTimeout(timer);
    return box.close();
  }
  status.classList.add('turn-only'); // sudah ditulis di jendela hasil; kotaknya cukup untuk pembaca layar
  // Dipanggil di setiap gambar ulang: sheet yang sudah ditutup pemain tidak dibuka lagi.
  if (before) {
    box.querySelector('p')!.textContent = reason; // perubahan rating bisa datang belakangan
    return;
  }
  const title = document.createElement('h2');
  title.id = 'result-title';
  box.setAttribute('aria-labelledby', title.id);
  title.textContent = winner === 'draw' ? tr('Draw', 'Seri')
    : me ? (winner === me ? tr('You win!', 'Anda menang!') : tr('You lost', 'Anda kalah'))
    : winner === 'w' ? tr('White wins!', 'Putih menang!') : tr('Black wins!', 'Hitam menang!');
  const seat = (side: Side) => {
    const bar = document.getElementById(`bar-${side}`)!;
    const el = document.createElement('div');
    const name = document.createElement('span');
    name.textContent = side === me ? tr('You', 'Anda') : bar.querySelector('strong')!.textContent;
    el.className = `seat-${side}${side === winner ? ' won' : ''}`;
    el.append(bar.querySelector('.player-dot')!.cloneNode(true), name);
    return el;
  };
  const versus = document.createElement('div');
  versus.className = 'versus';
  const vs = document.createElement('b');
  vs.textContent = 'VS';
  const left = me ?? 'w';
  versus.append(seat(left), vs, seat(left === 'w' ? 'b' : 'w'));
  const again = document.createElement('button');
  again.type = 'button';
  again.className = online ? 'button' : 'button primary big';
  again.textContent = online ? tr('New opponent', 'Lawan lain') : tr('Play again', 'Main lagi');
  again.addEventListener('click', () => document.getElementById('new-game')!.click());
  const home = document.createElement('a');
  home.className = 'button cancel';
  home.href = '/#';
  home.textContent = tr('Back to home', 'Ke beranda');
  const why = document.createElement('p');
  why.textContent = reason;
  const look = document.createElement('button');
  look.type = 'button';
  look.textContent = tr('View the board', 'Lihat papan');
  look.addEventListener('click', () => box.close());
  // Pakai kurung kurawal: onclick yang mengembalikan false membatalkan klik, termasuk link Ke beranda.
  box.onclick = (event) => {
    if (event.target === box) box.close();
  };
  const more = document.createElement('div');
  more.className = 'result-more';
  more.append(look, home);
  // Teks dan keadaan tombolnya diisi match.ts; kliknya diteruskan ke tombol yang sama di samping papan.
  const rematch = Object.assign(document.createElement('button'), { type: 'button', className: 'button primary big rematch' });
  rematch.addEventListener('click', () => document.querySelector<HTMLButtonElement>('aside .rematch')!.click());
  const note = Object.assign(document.createElement('p'), { id: 'rematch-note', role: 'status' });
  box.replaceChildren(title, why, versus, ...(online ? [note, rematch] : []), again, more);
  // Pita akhir dan efek jurus diputar sampai habis; paling lama 8 detik.
  const latest = performance.now() + 8000;
  const open = () => {
    if (document.querySelector('.cutin, .fx') && performance.now() < latest) timer = window.setTimeout(open, 200);
    else box.showModal();
  };
  timer = window.setTimeout(open, SHOW_MS);
}
