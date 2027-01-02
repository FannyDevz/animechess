// Halaman peringkat: papan 50 besar, angka sendiri, dan riwayat permainan online.
import type { Standings } from '../server/ladder';
import { accountsAsked, accountsOn, escape, signedIn } from './account';
import { lang, tr } from './i18n';
import { MODE_NAME, type Mode } from './prefs';
import { paged } from './pager';
import { replayLink } from './replay';
import { server } from './server-url';

const PAGE = 10;
let mode: Mode = 'normal';
let shown: Standings | null | false = null; // isi halaman peringkat yang terakhir
export const pickLadder = (next: string) => void (mode = next === 'custom' ? 'custom' : 'normal');

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0');

const ENDED: Record<string, string> = {
  mate: tr('checkmate', 'skakmat'), draw: tr('draw', 'seri'), resign: tr('resigned', 'menyerah'), time: tr('time ran out', 'waktu habis'), left: tr('left the game', 'pergi'),
};
const RESULT = { win: tr('Win', 'Menang'), loss: tr('Loss', 'Kalah'), draw: tr('Draw', 'Seri') };

export function ladderView() {
  const tab = (id: typeof mode, label: string) => `<button type="button" data-ladder="${id}" aria-pressed="${id === mode}">${label}</button>`;
  return `
    <div class="ladder-head"><h2>${tr('Ranking', 'Peringkat')}</h2>
    <div class="segmented" role="group" aria-label="Mode">${tab('normal', MODE_NAME.normal)}${tab('custom', MODE_NAME.custom)}</div></div>
    <div id="ladder"><p role="status">${tr('Loading…', 'Memuat…')}</p></div>`;
}

/** Nilai, urutan, dan rekor sendiri. */
function mine({ me }: Standings): string {
  if (!signedIn()) return `<p class="subtitle">${tr('Sign in to get your own rating. Ranked games need an account on both sides.', 'Masuk untuk mendapat peringkat sendiri. Permainan peringkat butuh akun di kedua pihak.')}</p>`;
  return me && !me.games
    ? `<p class="subtitle">${tr(`Your starting rating is ${me.rating}, from chess.com. Play a ranked game to enter the list.`, `Nilai awal Anda ${me.rating}, dari chess.com. Mainkan satu permainan peringkat untuk masuk daftar.`)}</p>`
    : me
    ? `<dl class="my-rank">
        <div><dt>${tr('Rating', 'Nilai')}</dt><dd>${me.rating}</dd></div>
        <div><dt>${tr('Place', 'Urutan')}</dt><dd>${me.rank}</dd></div>
        <div><dt>${tr('Won, drawn, lost', 'Menang, seri, kalah')}</dt><dd>${me.wins} · ${me.games - me.wins - me.losses} · ${me.losses}</dd></div>
      </dl>`
    : `<p class="subtitle">${tr('You have no ranked games in this mode yet. You start at 1200.', 'Anda belum punya permainan peringkat di mode ini. Nilai awalnya 1200.')}${mode === 'normal' ? ` ${tr('Your account window can set it from chess.com.', 'Lewat jendela akun, nilainya bisa diambil dari chess.com.')}` : ''}</p>`;
}

function past({ recent }: Standings): string {
  if (!signedIn() || !recent.length) return '';
  const date = new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short' });
  const { items, nav } = paged(`recent-${mode}`, recent, PAGE);
  const games = items.map((g) => `<tr>
      <td><b class="${g.result}">${RESULT[g.result]}</b><small>${g.result === 'draw' && g.by === 'draw' ? '' : ENDED[g.by] ?? ''}</small></td>
      <td class="who">${g.rival ? escape(g.rival) : tr('Guest', 'Tamu')}</td>
      <td class="num">${g.delta === null ? tr('casual', 'santai') : signed(g.delta)}</td>
      <td class="num">${date.format(g.at)}</td>
      <td>${replayLink(mode, g.id, g.rival ? escape(g.rival) : tr('Guest', 'Tamu'))}</td></tr>`).join('');
  return `<h3>${tr('Your last games', 'Permainan terakhir Anda')}</h3>
    <table class="ranks"><thead><tr><th scope="col">${tr('Result', 'Hasil')}</th><th scope="col">${tr('Opponent', 'Lawan')}</th><th scope="col" class="num">${tr('Rating', 'Nilai')}</th><th scope="col" class="num">${tr('Date', 'Tanggal')}</th><th scope="col"><span class="only-read">${tr('Replay', 'Putar ulang')}</span></th></tr></thead><tbody>${games}</tbody></table>${nav}`;
}

function best({ top, me }: Standings): string {
  const mineToo = (p: Standings['top'][number]) => signedIn() && me?.name === p.name && me.rating === p.rating && me.games === p.games;
  const { first, items, nav } = paged(`top-${mode}`, top, PAGE);
  const rows = items.map((p, i) => `<tr${mineToo(p) ? ' class="own"' : ''}><td><span class="place${first + i < 3 ? ' podium' : ''}">${first + i + 1}</span></td><th scope="row" class="who">${escape(p.name)}${mineToo(p) ? ` <small>${tr('(you)', '(Anda)')}</small>` : ''}</th><td class="num">${p.rating}</td><td class="num">${p.games}</td></tr>`).join('');
  return `<h3>${tr('Top players', 'Pemain teratas')}</h3>${rows
    ? `<table class="ranks"><thead><tr><th scope="col">#</th><th scope="col">${tr('Player', 'Pemain')}</th><th scope="col" class="num">${tr('Rating', 'Nilai')}</th><th scope="col" class="num">${tr('Games', 'Main')}</th></tr></thead><tbody>${rows}</tbody></table>${nav}`
    : `<p class="subtitle">${tr('Nobody has finished a ranked game in this mode yet.', 'Belum ada yang menyelesaikan permainan peringkat di mode ini.')}</p>`}`;
}

const standings = (of: Mode) => fetch(`${server}/ladder/${of}`, { credentials: 'include' }).then((r) => (r.ok ? (r.json() as Promise<Standings>) : null)).catch(() => null);

/** Mengisi halaman setelah digambar; jawaban untuk tab yang sudah ditinggalkan dibuang. */
export async function loadLadder() {
  const box = document.getElementById('ladder');
  if (!box || !accountsAsked()) return; // dipanggil lagi lewat kejadian 'account'
  const data = accountsOn() && await standings(mode);
  if (!box.isConnected) return;
  shown = data;
  paintLadder(box);
}

/** Menggambar ulang dari jawaban terakhir, misalnya saat pindah halaman daftar. */
export function paintLadder(box = document.getElementById('ladder')) {
  if (!box) return;
  const data = shown;
  // Nama pemain lain sudah lewat escape(); selebihnya angka dan teks bawaan.
  box.innerHTML = data
    ? `${mine(data)}<div class="ladder-lists">${[best(data), past(data)].filter(Boolean).map((html) => `<section>${html}</section>`).join('')}</div>`
    : `<p role="alert">${tr('Cannot reach the server.', 'Tidak bisa menghubungi server.')}</p><button type="button" data-ladder="${mode}">${tr('Try again', 'Coba lagi')}</button>`;
}

// ----- Nilai dan riwayat pemain sendiri, untuk beranda dan profil -----

const MODES: Mode[] = ['custom', 'normal'];
/** Jawaban terakhir server; undefined = belum ada, null = gagal. */
let own: Record<Mode, Standings> | null | undefined;
addEventListener('account', () => (own = undefined));

const ratingsHtml = () => MODES.map((m) => {
  const me = signedIn() ? own?.[m].me : undefined;
  return `<div class="tile"><b>${me?.rating ?? '–'}</b>${MODE_NAME[m]}<small>${me ? tr(`${me.games} ranked games`, `${me.games} permainan peringkat`) : tr('Not ranked yet', 'Belum ada nilai')}</small></div>`;
}).join('');

function gamesHtml(limit: number): string {
  if (!signedIn()) return `<p class="subtitle">${tr('Sign in and your online games will be kept here.', 'Masuk akun supaya permainan online Anda tersimpan di sini.')}</p>`;
  if (own === null) return `<p role="alert">${tr('Cannot reach the server.', 'Tidak bisa menghubungi server.')}</p>`;
  if (!own) return `<p role="status">${tr('Loading…', 'Memuat…')}</p>`;
  const games = MODES.flatMap((m) => own![m].recent.map((g) => ({ ...g, m }))).sort((a, b) => b.at - a.at);
  // Beranda hanya cuplikan; profil berhalaman.
  const { items, nav } = limit < PAGE ? { items: games.slice(0, limit), nav: '' } : paged('games', games, limit);
  if (!games.length) return `<p class="subtitle">${tr('No online games yet.', 'Belum ada permainan online.')}</p>`;
  return `<ol class="past">${items.map((g) => `<li><span>${g.rival ? escape(g.rival) : tr('Guest', 'Tamu')}<small>${MODE_NAME[g.m]}, ${g.delta === null ? tr('casual', 'santai') : tr(`rating ${signed(g.delta)}`, `nilai ${signed(g.delta)}`)}</small></span><b class="${g.result}">${RESULT[g.result]}</b>${replayLink(g.m, g.id, g.rival ? escape(g.rival) : tr('Guest', 'Tamu'))}</li>`).join('')}</ol>${nav}`;
}

export const myRatings = () => `<div class="tiles" data-own="ratings">${ratingsHtml()}</div>`;
export const myGames = (limit: number) => `<div data-own="games" data-limit="${limit}">${gamesHtml(limit)}</div>`;

export async function loadOwn() {
  if (!signedIn()) return;
  const [custom, normal] = await Promise.all(MODES.map(standings));
  own = custom && normal ? { custom, normal } : null;
  paintOwn();
}

export function paintOwn() {
  // Nama lawan sudah lewat escape(); selebihnya angka dan teks bawaan.
  for (const box of document.querySelectorAll<HTMLElement>('[data-own]')) box.innerHTML = box.dataset.own === 'games' ? gamesHtml(Number(box.dataset.limit)) : ratingsHtml();
}
