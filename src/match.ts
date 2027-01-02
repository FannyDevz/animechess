// Jam catur dan kabar lawan terputus, dipakai kedua mode saat bermain online.
import { tr } from './i18n';
import type { Away, RoomState } from './online';

const SEATS = ['w', 'b'] as const;
const NOTICE_MS = 3000; // muat ulang halaman sebentar tidak perlu diumumkan

/** 4:59, atau 0:09.4 di sepuluh detik terakhir. */
export function clockText(ms: number): string {
  const left = Math.max(0, ms);
  if (left < 10_000) return `0:0${(Math.floor(left / 100) / 10).toFixed(1)}`;
  const seconds = Math.ceil(left / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const endedText = (ended: NonNullable<RoomState['ended']>, me: 'w' | 'b'): string => {
  const won = ended.winner === me;
  if (ended.by === 'time') {
    return ended.winner === 'draw' ? tr('Draw: time ran out, but only a King is left to win.', 'Seri: waktu habis, tetapi lawannya tinggal Raja.')
      : won ? tr("Your opponent's time ran out. You win!", 'Waktu lawan habis. Anda menang!') : tr('Your time ran out. Your opponent wins.', 'Waktu Anda habis. Lawan menang.');
  }
  return won ? tr('Your opponent left the game. You win!', 'Lawan meninggalkan permainan. Anda menang!') : tr('You were disconnected for too long. Your opponent wins.', 'Anda terlalu lama terputus. Lawan menang.');
};

/** Keterangan di samping nama: (Anda) 1200 +12. */
export function seatNote(room: RoomState | null, seat: 'w' | 'b', who: string): string {
  const player = room?.players?.[seat];
  if (!player) return who;
  return `${who} ${player.rating}${player.delta === null ? '' : ` ${player.delta < 0 ? '\u2212' : '+'}${Math.abs(player.delta)}`}`;
}

/** Perubahan nilai pemain di layar ini, untuk kalimat akhir permainan. */
export function ratingNote(room: RoomState | null): string {
  const me = room?.players?.[room.color];
  if (!room?.ended || !room.rated || !me || me.delta === null) return '';
  return tr(` Rating: ${me.rating + me.delta}.`, ` Nilai peringkat: ${me.rating + me.delta}.`);
}

/** `flag`: waktu di layar habis, tanyakan hasilnya ke server. `claim`: ambil kemenangan karena lawan pergi. */
export function createMatch(on: { flag(): void; claim(): void }) {
  let room: RoomState | null = null;
  let synced = 0;
  let asked = 0;
  let away: (Away & { at: number }) | null = null;

  const notice = document.createElement('div');
  notice.className = 'away';
  notice.hidden = true;
  const text = document.createElement('p');
  text.role = 'status';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = tr('Claim the win', 'Ambil kemenangan');
  button.addEventListener('click', () => on.claim());
  notice.append(text, button);
  document.getElementById('status')!.after(notice);

  function tick() {
    const now = Date.now();
    for (const seat of SEATS) {
      const name = room?.players?.[seat]?.name;
      const label = document.querySelector(`#bar-${seat} strong`)!;
      if (name && label.textContent !== name) label.textContent = name;
      const el = document.getElementById(`clock-${seat}`)!;
      el.hidden = !room?.clock;
      if (!room?.clock) continue;
      const running = room.clock.running === seat;
      const left = room.clock[seat] - (running ? now - synced : 0);
      el.textContent = clockText(left);
      el.classList.toggle('running', running);
      el.classList.toggle('low', running && left < 20_000);
      if (running && left <= 0 && now - asked > 2000) {
        asked = now;
        on.flag();
      }
    }
    const rival = room?.color === 'w' ? 'b' : 'w';
    const gone = away && away[rival] !== null ? away[rival] + now - away.at : 0;
    notice.hidden = !room?.opponentJoined || !!room.ended || gone < NOTICE_MS;
    if (notice.hidden) return;
    const wait = Math.ceil((away!.limit - gone) / 1000);
    button.hidden = wait > 0;
    // Hitungan mundur tidak dibacakan tiap detik oleh pembaca layar: teksnya hanya diganti tiap 10 detik.
    const message = wait > 0
      ? tr(`Your opponent is disconnected. You can claim the win in about ${Math.ceil(wait / 10) * 10} seconds.`, `Lawan terputus. Anda bisa mengambil kemenangan sekitar ${Math.ceil(wait / 10) * 10} detik lagi.`)
      : tr('Your opponent has been gone for too long.', 'Lawan sudah terlalu lama pergi.');
    if (text.textContent !== message) text.textContent = message;
  }
  setInterval(tick, 200);

  return {
    /** Dipanggil pada setiap jawaban server, juga kalau papannya tidak berubah. */
    sync(next: RoomState | null) {
      room = next;
      synced = Date.now();
      tick();
    },
    away(msg: Away) {
      away = { ...msg, at: Date.now() };
      tick();
    },
  };
}
