// Beranda, profil, dan papan pajangan yang menemani menu di layar lebar.
import { accountsOn, signedIn, userName } from './account';
import { portrait, poster } from './custom/art';
import { DEFAULT_LINEUPS, heroOf, ROSTER, shownAs, type Lineup, type PieceType } from './custom/characters';
import { tr } from './i18n';
import { myGames, myRatings } from './ladder';
import { loadPrefs, MODE_NAME, type Mode } from './prefs';

const BACK_ROW: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
const GLYPH: Record<PieceType, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

/** Papan posisi awal memakai susunan pemain; hanya pajangan, tidak dibaca pembaca layar. */
export function showBoard(mode: Mode): string {
  const teams = { w: loadPrefs([]).lineups.w, b: DEFAULT_LINEUPS.b };
  const idAt = (lineup: Lineup, type: PieceType, col: number) => (type === 'q' || type === 'k' ? lineup[type] : lineup[type][type === 'p' ? col : col < 4 ? 0 : 1]);
  const cells = Array.from({ length: 64 }, (_, i) => {
    const [row, col] = [i >> 3, i % 8];
    const shade = (row + col) % 2 ? 'dark' : 'light';
    const color = row < 2 ? 'b' : row > 5 ? 'w' : null;
    if (!color) return `<span class="square ${shade}"></span>`;
    const type = row === 0 || row === 7 ? BACK_ROW[col] : 'p';
    const glyph = `${GLYPH[type]}\uFE0E`;
    const piece = mode === 'normal'
      ? `<span class="piece ${color === 'w' ? 'white' : 'black'}">${glyph}</span>`
      : `<span class="portrait ${color === 'w' ? 'white-team' : 'black-team'}">${portrait(shownAs(type, heroOf(teams[color].q), idAt(teams[color], type, col)).image, color)}<span class="badge">${glyph}</span></span>`;
    return `<span class="square ${shade}">${piece}</span>`;
  });
  return `<div class="show-board" aria-hidden="true">${cells.join('')}</div>`;
}

const heroCount = Object.values(ROSTER).reduce((sum, list) => sum + list.length, 0);
const LOGO = '<img src="/logo.png" alt="" width="128" height="128" />';

export function home(): string {
  const mode = (id: Mode, art: string, note: string) => `<button type="button" class="feature" data-go="${id}">${art}<span><strong>${tr(`${MODE_NAME[id]} Mode`, `Mode ${MODE_NAME[id]}`)}</strong><small>${note}</small></span></button>`;
  return `
    <h1 class="only-read">${tr('Anime Chess', 'Catur Anime')}</h1>
    <div class="features">
      ${mode('custom', poster('sasuke'), tr('Every piece is a fighter with a skill', 'Tiap bidak petarung berjurus'))}
      ${mode('normal', LOGO, tr('The chess you already know', 'Catur yang sudah Anda kenal'))}
      <a class="feature wide" href="/katalog.html">${['luffy', 'frieren', 'naruto', 'makima'].map((id) => poster(id)).join('')}<span><strong>${tr('Heroes', 'Karakter')}</strong><small>${tr(`Try the skills of ${heroCount} heroes`, `Coba jurus ${heroCount} karakter`)}</small></span></a>
    </div>
    <h3>${tr('Ratings', 'Nilai')}</h3>${myRatings()}
    <h3>${tr('Recent games', 'Riwayat')}</h3>${myGames(3)}
    <div class="sticky"><a class="button primary big" href="#main">${tr('Play', 'Main')}</a></div>`;
}

export function profile(): string {
  const { lineups } = loadPrefs([]);
  const pieces = [...Array<PieceType>(6).fill('p'), 'r', 'q', 'k', 'b', 'n', 'r'] as PieceType[];
  const king = shownAs('k', heroOf(lineups.w.q), lineups.w.k);
  return `
    <div class="banner-board" aria-hidden="true">${pieces.map((type, i) => `<span class="square ${(i + (i > 5 ? 1 : 0)) % 2 ? 'dark' : 'light'}"><span class="piece white">${GLYPH[type]}\uFE0E</span></span>`).join('')}</div>
    <div class="me">${poster(king.image)}<h2>${signedIn() ? userName() : tr('Guest', 'Tamu')}</h2></div>
    ${signedIn()
      ? `<div class="me-actions"><button type="button" class="button" data-account="1">${tr('Edit name and account', 'Ubah nama dan akun')}</button><button type="button" class="button cancel" data-sign-out="1">${tr('Sign out', 'Keluar')}</button></div>`
      : accountsOn() ? `<button type="button" class="button primary" data-account="1">${tr('Sign in', 'Masuk')}</button>` : ''}
    <h3>${tr('Ratings', 'Nilai')}</h3>${myRatings()}
    <h3>${tr('Recent games', 'Riwayat')}</h3>${myGames(10)}`;
}
