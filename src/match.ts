// Permainan online di kedua mode: jam, lawan terputus, tawaran seri, emote, dan tanding ulang.
import { confirmDialog } from './confirm';
import { soundOn } from './custom/sound-prefs';
import { playerMenu } from './friends';
import { tr } from './i18n';
import { online, type Away, type RoomState } from './online';
import { toast } from './toast';

const SEATS = ['w', 'b'] as const;
type Seat = (typeof SEATS)[number];
const NOTICE_MS = 3000; // muat ulang halaman sebentar tidak perlu diumumkan
const BUBBLE_MS = 3500;

/** Yang dikirim hanya nomor urutnya, jadi tambahkan emote baru di akhir. */
const EMOTES: [face: string, text: string][] = [
  ['👋', tr('Hello', 'Halo')], ['👍', tr('Nice move', 'Langkah bagus')], ['😅', tr('Oops', 'Ups')],
  ['🤔', tr('Hmm', 'Hmm')], ['😮', tr('Wow', 'Wah')], ['🤝', tr('Good game', 'Permainan bagus')],
];

/** 4:59, atau 0:09.4 di sepuluh detik terakhir. */
export function clockText(ms: number): string {
  const left = Math.max(0, ms);
  if (left < 10_000) return `0:0${(Math.floor(left / 100) / 10).toFixed(1)}`;
  const seconds = Math.ceil(left / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const endedText = (ended: NonNullable<RoomState['ended']>, me: Seat): string => {
  const won = ended.winner === me;
  if (ended.by === 'draw') return tr('Draw: both players agreed.', 'Seri: kedua pemain setuju.');
  if (ended.by === 'time') {
    return ended.winner === 'draw' ? tr('Draw: time ran out, but only a King is left to win.', 'Seri: waktu habis, tetapi lawannya tinggal Raja.')
      : won ? tr("Your opponent's time ran out. You win!", 'Waktu lawan habis. Anda menang!') : tr('Your time ran out. Your opponent wins.', 'Waktu Anda habis. Lawan menang.');
  }
  return won ? tr('Your opponent left the game. You win!', 'Lawan meninggalkan permainan. Anda menang!') : tr('You were disconnected for too long. Your opponent wins.', 'Anda terlalu lama terputus. Lawan menang.');
};

/** Admin memutar ulang permainan orang lain, jadi tidak ada "Anda" atau "lawan". */
export const asAdmin = new URLSearchParams(location.search).has('admin');
export function watchedEnd(room: RoomState): string {
  const { winner, by } = room.ended!;
  const how = { mate: tr('by checkmate', 'dengan skakmat'), draw: '', resign: tr('by resignation', 'karena lawannya menyerah'), time: tr('on time', 'karena waktu lawannya habis'), left: tr('because the other player left', 'karena lawannya pergi') }[by];
  return winner === 'draw' ? tr('The game ended in a draw.', 'Permainan berakhir seri.') : tr(`${room.players?.[winner]?.name ?? 'Guest'} won ${how}.`, `${room.players?.[winner]?.name ?? 'Tamu'} menang ${how}.`);
}

/** Nama akun menggantikan "Putih" dan "Hitam" di bilah pemain. */
export function nameSeats(room: RoomState | null) {
  for (const seat of SEATS) {
    const name = room?.players?.[seat]?.name;
    const label = document.querySelector(`#bar-${seat} strong`)!;
    if (name && label.textContent !== name) label.textContent = name;
  }
}

/** Keterangan di samping nama: (Anda) 1200 +12. */
export function seatNote(room: RoomState | null, seat: Seat, who: string): string {
  const player = room?.players?.[seat];
  if (!player) return asAdmin ? '' : who;
  return `${asAdmin ? '' : `${who} `}${player.rating}${player.delta === null ? '' : ` ${player.delta < 0 ? '\u2212' : '+'}${Math.abs(player.delta)}`}`;
}

/** Perubahan nilai pemain di layar ini, untuk kalimat akhir permainan. */
export function ratingNote(room: RoomState | null): string {
  const me = room?.players?.[room.color];
  if (asAdmin || !room?.ended || !room.rated || !me || me.delta === null) return '';
  return tr(` Rating: ${me.rating + me.delta}.`, ` Nilai peringkat: ${me.rating + me.delta}.`);
}

function button(label: string, run: () => void, className = '') {
  const el = Object.assign(document.createElement('button'), { type: 'button', textContent: label, className });
  el.addEventListener('click', run);
  return el;
}

/** Kotak kabar di samping papan; `say` hanya mengganti teks yang berubah supaya tidak dibacakan berulang. */
function notice(className: string, ...buttons: HTMLElement[]) {
  const box = Object.assign(document.createElement('div'), { className, hidden: true });
  const text = Object.assign(document.createElement('p'), { role: 'status' });
  box.append(text, ...buttons);
  return { box, say: (message: string) => void (text.textContent !== message && (text.textContent = message)) };
}

/** Menggambar jam satu pemain di bilahnya. */
export function paintClock(seat: Seat, left: number, running: boolean) {
  const el = document.getElementById(`clock-${seat}`)!;
  el.hidden = false;
  el.textContent = clockText(left);
  el.classList.toggle('running', running);
  el.classList.toggle('low', running && left < 20_000);
}

/** `flag`: waktu di layar habis, tanyakan hasilnya ke server. `settle`: kirim perintah, lalu papan mengikuti jawabannya. */
export function createMatch(on: { flag(): void; settle(request: (id: string) => Promise<RoomState>): void; emote(id: number): void }) {
  let room: RoomState | null = null;
  let synced = 0;
  let asked = 0;
  let away: (Away & { at: number }) | null = null;
  let muted = false; // lawan baru saja diblokir
  let asking = false;
  let refused = ''; // alasan tanding ulang gagal

  const claim = button(tr('Claim the win', 'Ambil kemenangan'), () => on.settle(online!.claim));
  const gone = notice('away', claim);
  const accept = button(tr('Accept the draw', 'Terima seri'), () => on.settle(online!.draw), 'button primary');
  const decline = button(tr('Decline', 'Tolak'), () => on.settle(online!.decline), 'button');
  const offer = notice('away offer', accept, decline);

  const draw = button(tr('Offer a draw', 'Tawarkan seri'), () => void offerDraw());
  const emote = button('Emote', () => {});
  const more = button(tr('Opponent', 'Lawan'), () => void openMenu());
  more.setAttribute('aria-haspopup', 'dialog');
  const tools = Object.assign(document.createElement('div'), { className: 'match-tools', hidden: true });
  tools.append(draw, emote, more);

  const faces = Object.assign(document.createElement('div'), { className: 'emotes', id: 'emotes', popover: 'auto', role: 'group', ariaLabel: 'Emote' });
  faces.append(...EMOTES.map(([face, text], id) => {
    const el = button('', () => {
      faces.hidePopover();
      on.emote(id);
      bubble(room!.color, id);
    });
    el.append(Object.assign(document.createElement('span'), { textContent: face, ariaHidden: 'true' }), text);
    return el;
  }));
  emote.popoverTargetElement = faces;

  const rematch = button('', () => void askRematch(), 'button primary rematch');
  const again = notice('away offer', rematch);
  document.getElementById('status')!.after(gone.box, offer.box, again.box, tools);
  document.body.append(faces);

  async function offerDraw() {
    if (!room) return;
    const wait = (room.draw?.from ?? 0) - room.moves.length;
    if (wait > 0) return toast(tr(`You can offer a draw after ${wait} more moves.`, `Seri bisa ditawarkan setelah ${wait} langkah lagi.`));
    const yes = await confirmDialog({
      title: tr('Offer a draw?', 'Tawarkan seri?'),
      text: tr('Your opponent can accept or decline. The clock keeps running.', 'Lawan bisa menerima atau menolak. Jam tetap berjalan.'),
      confirm: tr('Offer a draw', 'Tawarkan seri'),
      icon: '½',
    });
    if (yes && !room?.ended) on.settle(online!.draw);
  }

  async function openMenu() {
    const name = room?.players?.[rival()]?.name;
    const done = name && (await playerMenu(name, room!.id));
    if (!done) return;
    muted ||= done.blocked;
    toast(done.text);
  }

  async function askRematch() {
    if (!room || asking) return;
    asking = true;
    refused = '';
    try {
      sync(await online!.rematch(room.id));
    } catch (e) {
      refused = (e as Error).message;
    }
    asking = false;
    tick();
  }

  function bubble(seat: Seat, id: number) {
    const found = EMOTES[id];
    if (!found) return;
    const bar = document.getElementById(`bar-${seat}`)!;
    bar.querySelector('.emote-bubble')?.remove();
    const el = Object.assign(document.createElement('span'), { className: 'emote-bubble', role: 'status', textContent: `${found[0]} ${found[1]}` });
    bar.append(el);
    setTimeout(() => el.remove(), BUBBLE_MS);
  }

  const rival = (): Seat => (room?.color === 'w' ? 'b' : 'w');

  function tick() {
    const now = Date.now();
    nameSeats(room);
    for (const seat of SEATS) {
      if (!room?.clock) {
        document.getElementById(`clock-${seat}`)!.hidden = true;
        continue;
      }
      const running = room.clock.running === seat;
      const left = room.clock[seat] - (running ? now - synced : 0);
      paintClock(seat, left, running);
      if (running && left <= 0 && now - asked > 2000) {
        asked = now;
        on.flag();
      }
    }
    const joined = !!room?.opponentJoined;
    const over = !!room?.ended;
    const since = away && away[rival()] !== null ? away[rival()]! + now - away.at : 0;
    gone.box.hidden = !joined || over || since < NOTICE_MS;
    if (!gone.box.hidden) {
      const wait = Math.ceil((away!.limit - since) / 1000);
      claim.hidden = wait > 0;
      // Hitungan mundur tidak dibacakan tiap detik oleh pembaca layar: teksnya hanya diganti tiap 10 detik.
      gone.say(wait > 0
        ? tr(`Your opponent is disconnected. You can claim the win in about ${Math.ceil(wait / 10) * 10} seconds.`, `Lawan terputus. Anda bisa mengambil kemenangan sekitar ${Math.ceil(wait / 10) * 10} detik lagi.`)
        : tr('Your opponent has been gone for too long.', 'Lawan sudah terlalu lama pergi.'));
    }

    const offered = !over && room?.draw?.offer;
    offer.box.hidden = !offered;
    accept.hidden = decline.hidden = offered === room?.color;
    if (offered) offer.say(offered === room!.color ? tr('Draw offered. Waiting for an answer.', 'Seri ditawarkan. Menunggu jawaban.') : tr('Your opponent offers a draw. Making a move declines it.', 'Lawan menawarkan seri. Melangkah berarti menolak.'));

    tools.hidden = !joined;
    draw.hidden = over;
    draw.disabled = !!offered;
    // Laporan dan blokir butuh akun di kedua pihak.
    more.hidden = !room?.players?.w || !room.players.b;

    const left = since >= NOTICE_MS;
    const waiting = room?.rematch === room?.color;
    again.box.hidden = !joined || !over;
    const message = refused || (left ? tr('Your opponent has left.', 'Lawan sudah pergi.')
      : waiting ? tr('Waiting for your opponent to accept a rematch.', 'Menunggu lawan menerima tanding ulang.')
      : room?.rematch ? tr('Your opponent wants a rematch.', 'Lawan mengajak tanding ulang.') : tr('Play the same opponent again, with colors swapped.', 'Main lagi dengan lawan yang sama, warnanya ditukar.'));
    again.say(message);
    // Tombol yang sama juga ada di jendela hasil (lihat result.ts).
    for (const el of document.querySelectorAll<HTMLButtonElement>('button.rematch')) {
      const label = room?.rematch && !waiting ? tr('Accept the rematch', 'Terima tanding ulang') : tr('Rematch', 'Tanding ulang');
      if (el.textContent !== label) el.textContent = label;
      el.disabled = asking || left || waiting;
    }
    const why = document.getElementById('rematch-note');
    if (why && why.textContent !== message) why.textContent = message;
  }
  setInterval(tick, 200);

  /** Dipanggil pada setiap jawaban server, juga kalau papannya tidak berubah. */
  function sync(next: RoomState | null) {
    if (next?.next) {
      online!.follow(next.id, next.next);
      return location.replace(`${location.pathname}?room=${next.next}`);
    }
    if (room && next && !next.ended && room.draw?.offer === room.color && !next.draw?.offer) toast(tr('Your opponent declined the draw.', 'Lawan menolak seri.'));
    room = next;
    synced = Date.now();
    tick();
  }

  return {
    sync,
    away(msg: Away) {
      away = { ...msg, at: Date.now() };
      tick();
    },
    emote(seat: Seat, id: number) {
      if (!muted && soundOn('emote')) bubble(seat, id);
    },

  };
}
