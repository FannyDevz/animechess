// Klip suara jurus. Tambah karakter: taruh berkasnya di assets/sfx lalu daftarkan di CLIPS.
import { soundOn } from './sound-prefs';
import commonSfx from '../assets/sfx/skill.mp3';
import gojoSfx from '../assets/sfx/gojo.mp3';
import lelouchSfx from '../assets/sfx/lelouch.mp3';
import yumekoSfx from '../assets/sfx/yumeko.mp3';

/** Suara milik karakter; yang tidak terdaftar memakai satu suara bersama. */
const CLIPS: Partial<Record<string, string>> = {
  gojo: gojoSfx,
  lelouch: lelouchSfx,
  yumeko: yumekoSfx,
};

// Web Audio, bukan <audio>: fade-out bisa presisi, dan iOS mengabaikan `volume` pada <audio>.
let audio: AudioContext | undefined;
const buffers = new Map<string, Promise<AudioBuffer>>();
const playing = new Map<string, AudioBufferSourceNode>();

/** Fade-out paling lama (detik); klip pendek memakai 35% panjangnya. */
const FADE = 1.5;

function load(a: AudioContext, src: string): Promise<AudioBuffer> {
  let buffer = buffers.get(src);
  if (!buffer) {
    buffer = fetch(src).then((r) => r.arrayBuffer()).then((data) => a.decodeAudioData(data));
    buffer.catch(() => buffers.delete(src)); // gagal dimuat: coba lagi lain kali
    buffers.set(src, buffer);
  }
  return buffer;
}

/** Detik terakhir yang masih terdengar, supaya fade-out tidak jatuh di ekor yang sudah senyap. */
function audibleEnd(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  let i = data.length - 1;
  while (i > 0 && Math.abs(data[i]) < 0.03) i--;
  return (i + 1) / buffer.sampleRate;
}

/** Memutar klip untuk jurus dan serangan ke-3 (ultimate). Klip Lelouch dan Yumeko hanya ada di jurusnya. */
export function playSkillSfx(hero: string, kind: string, power: number) {
  if (!soundOn('sound') || !(kind === 'skill' || power === 2)) return;
  const src = CLIPS[hero] ?? commonSfx;
  const a = (audio ??= new AudioContext());
  void a.resume();
  void load(a, src).then((buffer) => {
    playing.get(src)?.stop();
    const source = a.createBufferSource();
    source.buffer = buffer;
    const gain = a.createGain();
    const end = audibleEnd(buffer);
    const now = a.currentTime;
    gain.gain.setValueAtTime(1, now + end - Math.min(FADE, end * 0.35));
    gain.gain.linearRampToValueAtTime(0, now + end);
    source.connect(gain).connect(a.destination);
    source.start(now);
    source.stop(now + end);
    playing.set(src, source);
  }).catch(() => {});
}

// Browser baru mengizinkan suara setelah ada sentuhan: buka audio dan muat klip di sentuhan pertama,
// supaya giliran bot atau lawan online juga bersuara.
window.addEventListener('pointerdown', () => {
  const a = (audio ??= new AudioContext());
  void a.resume();
  for (const src of [commonSfx, ...Object.values(CLIPS)]) if (src) void load(a, src).catch(() => {});
}, { once: true, capture: true });
