// Kode room yang bisa dibacakan: huruf pertama menandai modenya, sisanya acak tanpa huruf yang mirip angka.
import type { Mode } from './prefs';

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

export function makeCode(mode: Mode): string {
  const random = crypto.getRandomValues(new Uint32Array(6));
  return (mode === 'custom' ? 'a' : 'n') + [...random].map((n) => LETTERS[n % LETTERS.length]).join('');
}

/** Alamat lobi dari kode yang diketik atau link undangan yang ditempel; null kalau bukan keduanya. */
export function joinRoute(typed: string): string | null {
  const link = /[?&]lobby=([a-z0-9]{6,12})(?:&mode=(normal|custom))?/i.exec(typed);
  if (link) return `join/${link[1].toLowerCase()}/${link[2]?.toLowerCase() ?? 'normal'}`;
  const code = typed.toLowerCase().replace(/[\s-]/g, '');
  return /^[an][a-z0-9]{6}$/.test(code) ? `join/${code}/${code[0] === 'a' ? 'custom' : 'normal'}` : null;
}
