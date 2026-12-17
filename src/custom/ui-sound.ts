// Bunyi antarmuka ala game (tombol, pilih karakter, mulai bermain), dibuat lewat Web Audio.
import { soundOn } from './sound-prefs';

export type UiSound = 'tap' | 'back' | 'select' | 'start';

// Tiap bunyi = deret nada [frekuensi Hz, mulai detik, lama detik].
const NOTES: Record<UiSound, { wave: OscillatorType; volume: number; notes: [number, number, number][] }> = {
  tap: { wave: 'square', volume: 0.09, notes: [[660, 0, 0.05], [990, 0.035, 0.06]] },
  back: { wave: 'square', volume: 0.09, notes: [[660, 0, 0.05], [440, 0.045, 0.08]] },
  select: { wave: 'triangle', volume: 0.28, notes: [[784, 0, 0.09], [1047, 0.055, 0.09], [1568, 0.11, 0.18]] },
  start: { wave: 'square', volume: 0.11, notes: [[523, 0, 0.1], [659, 0.08, 0.1], [784, 0.16, 0.1], [1047, 0.24, 0.35]] },
};

let audio: AudioContext | undefined;

export function playUi(kind: UiSound) {
  if (!soundOn('sound')) return;
  const a = (audio ??= new AudioContext());
  void a.resume();
  const { wave, volume, notes } = NOTES[kind];
  for (const [frequency, start, length] of notes) {
    const at = a.currentTime + start;
    const tone = a.createOscillator();
    tone.type = wave;
    tone.frequency.value = frequency;
    const gain = a.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    tone.connect(gain).connect(a.destination);
    tone.start(at);
    tone.stop(at + length);
  }
}

/** Pilihan karakter, bidak, level, atau warna: bunyinya berbeda dari tombol biasa. */
const SELECT = '[data-choose], [data-pick], [data-slot], [data-team], [data-level], [data-color], .catalog-heroes button';
const START = '[data-play], [data-start], [data-opponent], .button.primary, #new-game';

/** Satu pendengar untuk seluruh halaman, supaya tombol baru otomatis ikut bersuara. */
export function mountUiSounds() {
  document.addEventListener('click', (event) => {
    const el = (event.target as Element).closest<HTMLElement>('button, a, summary, .pick-card');
    if (!el) return;
    // Petak papan sengaja senyap: memilih bidak tidak berbunyi, dan langkah punya bunyinya sendiri.
    if (el.matches('.square')) return;
    playUi(el.matches(SELECT) ? 'select' : el.matches(START) ? 'start' : el.matches('.back') ? 'back' : 'tap');
  });
}
