// Bunyi bidak diletakkan di papan, dibuat lewat Web Audio (tanpa berkas).
import { soundOn } from './sound-prefs';

let audio: AudioContext | undefined;
let hiss: AudioBuffer;

function context(): AudioContext {
  if (!audio) {
    audio = new AudioContext();
    hiss = audio.createBuffer(1, audio.sampleRate / 10, audio.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return audio;
}

/** Satu ketukan kayu: nada rendah yang cepat meluruh ditambah desis pendek. */
function knock(a: AudioContext, at: number, pitch: number, volume: number) {
  const gain = a.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
  gain.connect(a.destination);
  const tone = a.createOscillator();
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(pitch, at);
  tone.frequency.exponentialRampToValueAtTime(pitch * 0.55, at + 0.08);
  tone.connect(gain);
  tone.start(at);
  tone.stop(at + 0.1);
  const click = a.createBufferSource();
  click.buffer = hiss;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch * 6;
  click.connect(filter).connect(gain);
  click.start(at);
  click.stop(at + 0.03);
}

/** Bunyi satu langkah; `capture` = dua ketukan yang lebih keras. `delay` dalam milidetik. */
export function playMove(capture = false, delay = 0) {
  if (!soundOn('sound')) return;
  const a = context();
  void a.resume();
  const at = a.currentTime + delay / 1000;
  knock(a, at, capture ? 260 : 210, capture ? 0.7 : 0.45);
  if (capture) knock(a, at + 0.08, 170, 0.6);
}

// Browser baru mengizinkan suara setelah ada sentuhan; langkah bot atau lawan ikut bersuara sesudahnya.
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => void context().resume(), { once: true, capture: true });
