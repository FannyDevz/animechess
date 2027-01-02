// Tutorial mode Anime: enam papan kecil, masing-masing satu aturan, dimainkan langsung di papan sungguhan.
import { tr } from '../i18n';
import type { PieceType } from './characters';
import { newGame, type Action, type Color, type State } from './engine';

type Setup = [Color, PieceType, string, string?][];

export interface Lesson {
  title: string;
  /** Apa yang harus dilakukan. */
  text: string;
  /** Petak yang menyala. */
  focus: string[];
  pieces: Setup;
  energy?: number;
  /** Giliran keberapa (ply); Kemampuan Raja baru siap setelah beberapa giliran. */
  ply?: number;
  ok(action: Action, before: State, after: State): boolean;
  /** Ditampilkan kalau aksinya sah tetapi bukan yang diminta. */
  hint: string;
  /** Balasan musuh setelah aksi yang benar. */
  reply?: Action;
  done: string;
}

const KINGS: Setup = [['w', 'k', 'g1'], ['b', 'k', 'g8']];
const enemies = (s: State) => s.pieces.filter((p) => p.color === 'b').length;

export const LESSONS: Lesson[] = [
  {
    title: tr('Move', 'Bergerak'),
    text: tr('Every piece moves like normal chess. Naruto is a Pawn: tap him, then tap a square he can go to.', 'Semua bidak bergerak seperti catur biasa. Naruto adalah Pion: ketuk dia, lalu ketuk petak tujuannya.'),
    focus: ['e2'],
    pieces: [...KINGS, ['w', 'p', 'e2', 'naruto']],
    ok: (a) => a.kind === 'move' && a.from === 'e2',
    hint: tr('Move Naruto this time.', 'Kali ini jalankan Naruto.'),
    done: tr('The small badge on each portrait shows which chess piece it is.', 'Lambang kecil di tiap potret menunjukkan jenis bidaknya.'),
  },
  {
    title: tr('Skill 1: free', 'Jurus 1: gratis'),
    text: tr('Skill 1 triggers by itself on every capture. Levi is a Knight: capture the enemy Pawn on e6.', 'Jurus 1 keluar sendiri tiap kali menangkap. Levi adalah Kuda: tangkap Pion musuh di e6.'),
    focus: ['d4', 'e6'],
    pieces: [...KINGS, ['w', 'n', 'd4', 'levi'], ['b', 'p', 'e6', 'tanjiro'], ['b', 'p', 'a7', 'zenitsu']],
    ok: (_, before, after) => enemies(after) < enemies(before),
    hint: tr('Nothing was captured. Tap Levi, then the Pawn on e6.', 'Belum ada yang tertangkap. Ketuk Levi, lalu Pion di e6.'),
    done: tr('No button and no energy needed.', 'Tanpa tombol dan tanpa energi.'),
  },
  {
    title: tr('Energy and Skills 2 and 3', 'Energi serta Jurus 2 dan 3'),
    text: tr('You gain 1 energy each turn. Skills 2 and 3 spend it. Tap Gojo, pick Skill 2 or 3 under the board, then tap a marked target.', 'Energi bertambah 1 tiap giliran. Jurus 2 dan 3 memakainya. Ketuk Gojo, pilih Jurus 2 atau 3 di bawah papan, lalu ketuk sasaran yang ditandai.'),
    focus: ['c3'],
    pieces: [...KINGS, ['w', 'b', 'c3', 'gojo'], ['b', 'p', 'e5', 'tanjiro'], ['b', 'n', 'f6', 'zoro']],
    energy: 12,
    ok: (a) => a.kind === 'attack' && (a.tier ?? 0) > 0,
    hint: tr('That was a normal move. Pick a skill button first, then the target.', 'Itu langkah biasa. Pilih tombol jurusnya dulu, baru sasarannya.'),
    done: tr('Gojo hit his target without moving. Each skill button says what it does and what it costs.', 'Gojo mengenai sasaran tanpa berpindah. Tiap tombol jurus menjelaskan kegunaan dan biayanya.'),
  },
  {
    title: tr('Passives', 'Pasif'),
    text: tr('Passives work by themselves. Goku is about to capture Gojo. Leave Gojo there, move Naruto, and watch.', 'Pasif bekerja sendiri. Goku akan menangkap Gojo. Biarkan Gojo, jalankan Naruto, dan lihat yang terjadi.'),
    focus: ['a2'],
    pieces: [...KINGS, ['w', 'b', 'd4', 'gojo'], ['w', 'p', 'a2', 'naruto'], ['b', 'r', 'd8', 'goku']],
    ok: (a) => a.from === 'a2',
    hint: tr('Move Naruto, so Goku can try to capture Gojo.', 'Jalankan Naruto, supaya Goku mencoba menangkap Gojo.'),
    reply: { kind: 'move', from: 'd8', to: 'd4' },
    done: tr('Gojo survived: his passive, Infinity, cancels the first capture. Every hero has a different passive. Tap a piece, then Details, to read it.', 'Gojo selamat: pasifnya, Infinity, membatalkan tangkapan pertama. Tiap karakter punya pasif berbeda. Ketuk bidak, lalu Detail, untuk membacanya.'),
  },
  {
    title: tr('King Ability', 'Kemampuan Raja'),
    text: tr('Each King has one big ability. It costs no energy, but it takes turns to get ready. Johan is ready: tap the bar with his ability, then an enemy.', 'Tiap Raja punya satu kemampuan besar. Tanpa energi, tetapi harus menunggu beberapa giliran. Johan sudah siap: ketuk bar kemampuannya, lalu satu musuh.'),
    focus: ['g1'],
    pieces: [['w', 'k', 'g1', 'johan'], ['b', 'k', 'g8'], ['b', 'q', 'b6', 'luffy'], ['b', 'n', 'e7', 'zoro'], ['w', 'p', 'g2', 'naruto'], ['w', 'p', 'f2', 'sakura']],
    ply: 26,
    ok: (a) => a.kind === 'skill',
    hint: tr('Tap the bar with the King Ability first.', 'Ketuk bar Kemampuan Raja dulu.'),
    done: tr('Using it takes your turn, and then the wait starts again.', 'Memakainya menghabiskan giliran, lalu waktu tunggunya mulai lagi.'),
  },
  {
    title: tr('Win', 'Menang'),
    text: tr('You win by checkmate, as in chess, or when the enemy King is captured. Saitama is a Rook: checkmate in one move.', 'Anda menang lewat skakmat seperti catur biasa, atau saat Raja lawan termakan. Saitama adalah Benteng: skakmat dalam satu langkah.'),
    focus: ['a1'],
    pieces: [['w', 'k', 'g1'], ['w', 'r', 'a1', 'saitama'], ['b', 'k', 'g8'], ['b', 'p', 'f7'], ['b', 'p', 'g7'], ['b', 'p', 'h7']],
    ok: (_, __, after) => after.winner === 'w',
    hint: tr('The King can still escape. Look for the move to the last rank.', 'Raja masih bisa lolos. Cari langkah ke baris paling ujung.'),
    done: tr('That is everything you need. Try it against an easy computer first.', 'Itu saja yang perlu Anda tahu. Coba dulu lawan komputer yang mudah.'),
  },
];

export function boardOf({ pieces, energy = 0, ply = 0 }: Lesson): State {
  const state = newGame();
  state.pieces = pieces.map(([color, type, square, hero], id) => ({ id, color, type, square, home: square, moved: true, ...(hero && { hero }), shielded: false, frozen: false, revived: false }));
  return { ...state, ply, energy: { w: energy, b: 0 } };
}

/** Panel pelajaran di samping papan. `start` menyusun papan, `reply` menjalankan balasan musuh. */
export function mountTutorial(on: { start(state: State): void; reply(action: Action): void }) {
  let at = 0;
  let timer = 0;
  const box = Object.assign(document.createElement('section'), { className: 'lesson' });
  box.setAttribute('aria-labelledby', 'lesson-title');
  const step = document.createElement('small');
  const title = Object.assign(document.createElement('h2'), { id: 'lesson-title' });
  const text = Object.assign(document.createElement('p'), { role: 'status' });
  const exit = Object.assign(document.createElement('a'), { className: 'button', href: '/#vs/custom', textContent: tr('Leave', 'Keluar') });
  const next = Object.assign(document.createElement('button'), { type: 'button', className: 'button primary' });
  next.addEventListener('click', () => (at === LESSONS.length - 1 ? location.assign('/#level/custom') : open(at + 1)));
  const row = document.createElement('div');
  row.append(step, exit);
  box.append(row, title, text, next);
  document.getElementById('status')!.before(box);

  function open(i: number) {
    clearTimeout(timer);
    at = i;
    step.textContent = tr(`Lesson ${i + 1} of ${LESSONS.length}`, `Pelajaran ${i + 1} dari ${LESSONS.length}`);
    title.textContent = LESSONS[i].title;
    text.textContent = LESSONS[i].text;
    next.hidden = true;
    next.textContent = i === LESSONS.length - 1 ? tr('Play the computer', 'Lawan komputer') : tr('Next lesson', 'Lanjut');
    box.classList.remove('passed');
    on.start(boardOf(LESSONS[i]));
  }

  function pass() {
    text.textContent = LESSONS[at].done;
    box.classList.add('passed');
    next.hidden = false;
    next.focus({ preventScroll: true });
  }

  return {
    begin: () => open(0),
    /** Petak yang perlu disorot. */
    focus: (square: string) => LESSONS[at].focus.includes(square),
    /** Dipanggil setelah pemain melakukan sebuah aksi. */
    acted(action: Action, before: State, after: State) {
      const lesson = LESSONS[at];
      if (!lesson.ok(action, before, after)) {
        text.textContent = lesson.hint;
        timer = window.setTimeout(() => open(at), 2200);
      } else if (lesson.reply) {
        timer = window.setTimeout(() => {
          on.reply(lesson.reply!);
          timer = window.setTimeout(pass, 1200);
        }, 900);
      } else pass();
    },
  };
}
