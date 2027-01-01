import { legalActions, pieceAt, type State } from './engine';

/** Satu cara memakai satu bidak: gerak biasa, pasif, jurus bawaan/Raja, atau serangan tingkat 1–2. */
export interface Choice { from: string; use: 'move' | 'passive' | 'skill' | number; to: string[] }

/** Semua yang masih bisa dilakukan pemain yang jalan, dikelompokkan per bidak dan cara. */
export function choicesOf(state: State): Choice[] {
  const found = new Map<string, Choice>();
  for (const action of legalActions(state)) {
    if (action.kind === 'pass') continue;
    const tier = 'tier' in action ? action.tier : 0;
    // Gerak ke petak sendiri atau sekutu adalah kemampuan pasif.
    const use = tier || (action.kind !== 'move' ? 'skill' : pieceAt(state, action.to)?.color === state.turn ? 'passive' : 'move');
    const key = `${action.from}:${use}`;
    const choice = found.get(key) ?? { from: action.from, use, to: [] };
    if (action.kind === 'move') choice.to.push(action.to);
    found.set(key, choice);
  }
  return [...found.values()];
}
