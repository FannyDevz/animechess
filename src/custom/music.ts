// Musik latar halaman permainan: satu lagu per mode, diputar berulang dengan fade masuk/keluar.
import { tr } from '../i18n';
import battle from '../assets/music/battle-a.mp3';
import piano from '../assets/music/piano.mp3';
import { setSound, soundOn } from './sound-prefs';

// Lagu piano direkam jauh lebih pelan daripada lagu pertarungan, jadi volumenya disamakan di sini.
const TRACKS = { normal: { src: piano, volume: 0.7 }, custom: { src: battle, volume: 0.16 } };
const FADE = 1.2; // detik

const enabled = () => soundOn('music');

let track: (typeof TRACKS)[keyof typeof TRACKS];
let audio: AudioContext | undefined;
let gain: GainNode;
let loading = false;

/** Lagu di-loop dari buffer, tanpa jeda hening bawaan MP3 di awal dan akhirnya. */
async function load(a: AudioContext) {
  loading = true;
  const buffer = await a.decodeAudioData(await (await fetch(track.src)).arrayBuffer());
  const data = buffer.getChannelData(0);
  let first = 0;
  let last = data.length - 1;
  while (first < last && Math.abs(data[first]) < 0.005) first++;
  while (last > first && Math.abs(data[last]) < 0.005) last--;
  const source = a.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = first / buffer.sampleRate;
  source.loopEnd = (last + 1) / buffer.sampleRate;
  source.connect(gain);
  source.start(0, source.loopStart);
}

function ramp(to: number) {
  const now = audio!.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(to, now + FADE);
}

function start() {
  if (!enabled() || document.hidden) return;
  if (!audio) {
    audio = new AudioContext();
    gain = audio.createGain();
    gain.gain.value = 0;
    gain.connect(audio.destination);
  }
  void audio.resume().then(() => ramp(track.volume));
  if (!loading) void load(audio).catch(() => (loading = false));
}

function stop() {
  if (!audio) return;
  ramp(0);
  setTimeout(() => (!enabled() || document.hidden) && void audio!.suspend(), FADE * 1000);
}

/** Dipanggil sekali oleh halaman permainan, setelah topbar terpasang. */
export function mountMusic(mode: keyof typeof TRACKS) {
  track = TRACKS[mode];
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'lang';
  button.setAttribute('aria-label', tr('Music', 'Musik'));
  const draw = () => {
    button.textContent = enabled() ? '♫' : '♪̸';
    button.setAttribute('aria-pressed', String(enabled()));
  };
  draw();
  document.querySelector('.topbar .lang')!.before(button);
  button.addEventListener('click', () => {
    setSound('music', !enabled());
    draw();
    enabled() ? start() : stop();
  });
  // Browser baru mengizinkan suara setelah ada sentuhan.
  window.addEventListener('pointerdown', (event) => event.target !== button && start(), { once: true, capture: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : audio && start()));
}
