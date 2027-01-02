// Pengaturan suara dan papan beranda, tersimpan di perangkat. Semuanya menyala kecuali dimatikan.
export type SoundKind = 'music' | 'sound' | 'board';

export const soundOn = (kind: SoundKind) => localStorage.getItem(kind) !== 'off';
export function setSound(kind: SoundKind, on: boolean) {
  localStorage.setItem(kind, on ? 'on' : 'off');
  dispatchEvent(new Event('sound-prefs')); // musik yang sedang diputar ikut berhenti atau mulai
}
