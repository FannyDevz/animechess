import { expect, it, vi } from 'vitest';
import { KING_RULES } from '../rules/kings';
import { PAWN_RULES } from '../rules/pawns';
import { PIECE_RULES } from '../rules/pieces';

/** Pasif yang punya momen terpicu; sisanya selalu aktif atau hanya membatasi pilihan langkah. */
const EVENTS = ['evade', 'expires', 'revive', 'burnAttacker', 'grief', 'firstImmune', 'avenge', 'absorbShot', 'scapegoat', 'medic', 'freeStep', 'reroll', 'absoluteZero', 'veil', 'twice', 'sage', 'swap', 'exchange', 'takeHit', 'jamKing', 'noEvolveKiller', 'rage', 'surge', 'shout'];

it('setiap pasif yang bisa terpicu punya efek khas', async () => {
  vi.stubGlobal('location', { search: '' }); // canvas.ts membaca ?fxslow saat dimuat
  const { PASSIVE_FX } = await import('./passives');
  const rules = [
    ...Object.entries(PAWN_RULES).map(([id, r]) => [id, r.evolution.passives] as const),
    ...Object.entries({ ...PIECE_RULES, ...KING_RULES }).map(([id, r]) => [id, r.passives] as const),
  ];
  const triggers = rules.filter(([, passives]) => passives?.some((p) => EVENTS.includes(p.p) || (p.p === 'immune' && p.to.some((t) => ['burn', 'freeze', 'mind', 'effects'].includes(t)))));
  expect(triggers.length).toBeGreaterThan(40);
  expect(triggers.map(([id]) => id).filter((id) => !PASSIVE_FX[id])).toEqual([]);
  vi.unstubAllGlobals();
});
