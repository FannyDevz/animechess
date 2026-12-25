// Halaman utama: layar pilih karakter, memamerkan beberapa karakter anime.
import { HERO_COLOR, lookKey, poster } from './custom/art';
import { characterOf, ROSTER, type Hero, type PieceType, type RosterHero, type RosterKing } from './custom/characters';
import { kingSheetOf, sheetOf } from './custom/rules/describe';
import { tr } from './i18n';

/** Karakter yang dipamerkan: jenis bidak, jurus Ratu yang dipakai, id roster. */
const SHOWCASE: [PieceType, Hero, string][] = [
  ['q', 'penyihir', 'sasuke'], ['q', 'bangkit', 'luffy'], ['q', 'waktu', 'subaru'], ['k', 'penyihir', 'lelouch'],
  ['r', 'penyihir', 'saitama'], ['b', 'penyihir', 'gojo'], ['n', 'penyihir', 'levi'], ['p', 'penyihir', 'naruto'],
];

const pieceName = (type: PieceType) =>
  ({ k: tr('King', 'Raja'), q: tr('Queen', 'Ratu'), r: tr('Rook', 'Benteng'), b: tr('Bishop', 'Gajah'), n: tr('Knight', 'Kuda'), p: tr('Pawn', 'Pion') })[type];

const rosterOf = (type: PieceType, id: string) => (ROSTER[type] as readonly (RosterHero | RosterKing)[]).find((c) => c.id === id)!;

/** Biaya energi sebagai 15 belah ketupat (biaya jurus tertinggi). */
export const pips = (cost: number) =>
  `<span class="pips" role="img" aria-label="${cost} ${tr('energy', 'energi')}">${Array.from({ length: 15 }, (_, i) => `<i${i < cost ? ' class="on"' : ''}></i>`).join('')}</span>`;

export function stage(index: number) {
  const [type, hero, id] = SHOWCASE[index];
  const who = rosterOf(type, id);
  const sheet = type === 'k' ? null : sheetOf(id, false);
  const king = type === 'k' ? kingSheetOf(id) : null;
  const c = characterOf(type, hero);
  const skill = king
    ? `<h3>${king.ability.name}</h3>
      <p>${king.ability.text}.</p>
      <p class="passive">${king.ability.when}.</p>`
    : sheet
    ? `<h3>${sheet.attacks[2].name}</h3>
      ${pips(sheet.attacks[2].cost)}
      <p>${sheet.attacks[2].text.replace(/\.*$/, ".")}</p>
      <p class="passive">${sheet.attacks.slice(0, 2).map((a) => a.name).join(' → ')} → ${sheet.attacks[2].name}${sheet.evolve ? ` · ${tr('Evolves', 'Evolusi')}: ${sheet.evolve}` : ''}</p>`
    : `<h3>${c.skillName}</h3>
      ${pips(c.cost)}
      <p>${c.description}</p>
      ${c.passive ? `<p class="passive">${c.passive}</p>` : ''}`;
  return `
    <div class="figure" style="--hero: ${HERO_COLOR[lookKey(type, hero)]}">${poster(id)}<span class="figure-tag">${pieceName(type)}</span></div>
    <div class="stage-info">
      <h2>${who.name}</h2>
      <p class="role">${who.anime}, ${pieceName(type)}</p>
      ${skill}
    </div>`;
}

export function home() {
  const roster = SHOWCASE.map(([type, hero, id], i) => {
    const name = rosterOf(type, id).name;
    return `<button type="button" data-pick="${i}" aria-pressed="${i === 0}" aria-label="${name}" style="--hero: ${HERO_COLOR[lookKey(type, hero)]}">${poster(id)}<span>${name.split(' ')[0]}</span></button>`;
  }).join('');
  return `
    <section class="select wrap">
      <div class="intro">
        <h1>${tr('Anime Chess', 'Catur Anime')}</h1>
        <p>${tr('Chess where every piece is a fighter with a skill. Or just classic chess.', 'Catur dengan tiap bidak sebagai petarung berjurus. Atau catur biasa saja.')}</p>
        <div class="actions">
          <a class="button primary big" href="#mode">${tr('Play', 'Main')}</a>
          <a class="button catalog-link" href="/katalog.html">${tr('Effects catalog', 'Katalog efek')}</a>
        </div>
      </div>
      <div class="stage" id="stage" aria-live="polite">${stage(0)}</div>
      <div class="roster-strip" role="group" aria-label="${tr('Choose a hero to preview', 'Pilih karakter untuk dilihat')}">${roster}</div>
    </section>`;
}
