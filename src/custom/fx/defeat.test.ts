import { describe, expect, it, vi } from 'vitest';
import { ROSTER } from '../characters';

describe('efek kalah', () => {
  it('setiap karakter roster punya efek kalah dengan tema butiran', async () => {
    vi.stubGlobal('location', { search: '' }); // canvas.ts membaca ?fxslow saat dimuat
    const { DEATHS, defeatOf } = await import('./defeat');
    const ids = Object.values(ROSTER).flatMap((list) => (list as readonly { id: string }[]).map((h) => h.id));
    expect(ids.filter((id) => !defeatOf(id))).toEqual([]);
    expect(Object.keys(DEATHS).filter((id) => !ids.includes(id))).toEqual([]);
    expect(defeatOf('wall')).toBeUndefined();
    vi.unstubAllGlobals();
  });
});
