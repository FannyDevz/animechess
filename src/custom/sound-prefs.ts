// Pengaturan suara, tersimpan di perangkat. Keduanya menyala kecuali dimatikan.
export type SoundKind = 'music' | 'sound';

export const soundOn = (kind: SoundKind) => localStorage.getItem(kind) !== 'off';
export const setSound = (kind: SoundKind, on: boolean) => localStorage.setItem(kind, on ? 'on' : 'off');
