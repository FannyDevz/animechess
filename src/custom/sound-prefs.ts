// Pengaturan suara, papan beranda, dan emote, tersimpan di perangkat. Semuanya menyala kecuali dimatikan.
export type SoundKind = 'music' | 'sound' | 'board' | 'emote';

export const soundOn = (kind: SoundKind) => localStorage.getItem(kind) !== 'off';
export function setSound(kind: SoundKind, on: boolean) {
  localStorage.setItem(kind, on ? 'on' : 'off');
  dispatchEvent(new Event('sound-prefs')); // musik yang sedang diputar ikut berhenti atau mulai
}
