// Daftar musuh gugur untuk Predator Rimuru, dipakai halaman permainan dan katalog.
import { chooseDialog } from '../confirm';
import { portrait } from './art';
import { shownAs, type Hero } from './characters';
import { actionsFor, type Color, type Piece, type State } from './engine';

/** Musuh atau Pion gugur yang bisa dipilih menurut aksi jurus yang sah ('dead:id'), terbaru dulu. */
export function deadChoices(state: State, from: string, tier = 0): Piece[] {
  // Jurus roster dibatasi ke jurus yang sedang dipilih, supaya jurus lain (mis. Kebangkitan) tidak ikut memunculkan dialog.
  const ids = new Set(actionsFor(state, from).flatMap((a) =>
    ((a.kind === 'skill' || (a.kind === 'attack' && (a.tier ?? 0) === tier)) && a.targets[0].startsWith('dead:') ? [a.targets[0]] : [])));
  return [...state.fallen].reverse().filter((p) => ids.has(`dead:${p.id}`));
}

/** Modal pemilihan yang gugur; mengembalikan 'dead:id', atau null kalau dibatalkan. */
export function chooseDead(donors: Piece[], heroes: Record<Color, Hero>, question: string, hint: string): Promise<string | null> {
  return chooseDialog(question, hint, donors.map((dead) => {
    const shown = shownAs(dead.type, heroes[dead.color], dead.hero ?? '', !!dead.evolved);
    return { value: `dead:${dead.id}`, label: shown.name, detail: shown.anime, icon: portrait(shown.image, dead.color) };
  }));
}
