// Landing page: dinding petarung, jurus petarung terpilih, perbandingan mode, dan seluruh roster.
import { HERO_COLOR, lookKey, poster } from './custom/art';
import { ROSTER, type Hero, type PieceType, type RosterHero, type RosterKing } from './custom/characters';
import { MAX_ENERGY } from './custom/engine';
import { kingSheetOf, passiveName, sheetOf } from './custom/rules/describe';
import { tr } from './i18n';
import { LEVELS } from './levels';

/** Karakter yang dipamerkan: jenis bidak, jurus Ratu yang dipakai, id roster. */
const SHOWCASE: [PieceType, Hero, string][] = [
  ['q', 'penyihir', 'sasuke'], ['q', 'bangkit', 'luffy'], ['q', 'waktu', 'subaru'], ['k', 'penyihir', 'lelouch'],
  ['r', 'penyihir', 'saitama'], ['b', 'penyihir', 'gojo'], ['n', 'penyihir', 'levi'], ['p', 'penyihir', 'naruto'],
];

const PIECE_NAME: Record<PieceType, string> = {
  q: tr('Queen', 'Ratu'), k: tr('King', 'Raja'), r: tr('Rook', 'Benteng'), b: tr('Bishop', 'Gajah'), n: tr('Knight', 'Kuda'), p: tr('Pawn', 'Pion'),
};

const heroes = (type: PieceType) => ROSTER[type] as readonly (RosterHero | RosterKing)[];
const TYPES = Object.keys(PIECE_NAME) as PieceType[];
const heroCount = TYPES.reduce((sum, type) => sum + heroes(type).length, 0);

/** Biaya energi sebagai 15 ruas (biaya jurus tertinggi). */
const pips = (cost: number) =>
  `<span class="pips" aria-hidden="true">${Array.from({ length: 15 }, (_, i) => `<i${i < cost ? ' class="on"' : ''}></i>`).join('')}</span>`;

const sentence = (text: string) => text.replace(/\.*$/, '.');

/** Jurus petarung yang sedang dibuka di dinding. */
export function stage(index: number) {
  const [type, , id] = SHOWCASE[index];
  const sheet = type === 'k' ? kingSheetOf(id)! : sheetOf(id, false)!;
  const skill = (name: string, cost: string, bar: string, text: string) =>
    `<li><h3>${name}</h3><p class="move-cost">${cost}</p>${bar}<p>${sentence(text)}</p></li>`;
  const moves = 'ability' in sheet
    ? skill(sheet.ability.name, tr('No energy', 'Tanpa energi'), '', `${sheet.ability.text}. ${sheet.ability.when}`)
    : sheet.attacks.map((a) => skill(a.name, a.cost ? `${a.cost} ${tr('energy', 'energi')}` : tr('Free on every capture', 'Gratis tiap menangkap'), pips(a.cost), a.text)).join('');
  const passives = sheet.passives.map((p) => skill(passiveName(id, false), tr('Passive', 'Pasif'), '', p)).join('');
  return `<ul class="moves">${moves}${passives}</ul>`;
}

/** Delapan petarung berjajar; yang dipilih melebar. */
function wall() {
  return SHOWCASE.map(([type, look, id], i) => {
    const who = heroes(type).find((c) => c.id === id)!;
    return `<button type="button" class="fighter" data-pick="${i}" aria-pressed="${i === 0}" aria-label="${who.name}, ${PIECE_NAME[type]}" style="--hero: ${HERO_COLOR[lookKey(type, look)]}">
      ${poster(id).replace('loading="lazy"', 'loading="eager"')}
      <span class="fighter-name"><strong>${who.name}</strong><span>${PIECE_NAME[type]} · ${who.anime}</span></span>
    </button>`;
  }).join('');
}

function modes() {
  const bot = tr(`Bot, ${LEVELS.length} levels`, `Bot, ${LEVELS.length} level`);
  const rows: [string, string, string][] = [
    [tr('Pieces', 'Bidak'), tr('Classic set', 'Bidak klasik'), tr(`${heroCount} anime heroes`, `${heroCount} karakter anime`)],
    [tr('Your turn', 'Giliranmu'), tr('Move a piece', 'Gerakkan bidak'), tr('Move a piece or use a skill', 'Gerakkan bidak atau pakai jurus')],
    [tr('Energy', 'Energi'), tr('Not used', 'Tidak dipakai'), tr(`+1 per turn, up to ${MAX_ENERGY}`, `+1 tiap giliran, maksimal ${MAX_ENERGY}`)],
    [tr('Versus', 'Lawan'), tr(`${bot}, or a friend online`, `${bot}, atau teman online`), tr(`${bot}, a friend online, or on one screen`, `${bot}, teman online, atau satu layar`)],
  ];
  return `
    <table class="versus">
      <thead><tr><td></td><th scope="col">Normal</th><th scope="col">Custom</th></tr></thead>
      <tbody>${rows.map(([label, normal, custom]) => `<tr><th scope="row">${label}</th><td>${normal}</td><td>${custom}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td></td>
        <td><a class="button" href="#vs/normal">${tr('Play Normal', 'Main Normal')}</a></td>
        <td><a class="button primary" href="#vs/custom">${tr('Play Custom', 'Main Custom')}</a></td></tr></tfoot>
    </table>`;
}

const roster = () => TYPES.map((type) => `
  <div class="squad">
    <h3>${PIECE_NAME[type]} <span>${heroes(type).length}</span></h3>
    <ul>${heroes(type).map((c) => `<li><a href="/katalog.html#${c.id}" title="${c.name} (${c.anime})">${poster(c.id, c.name)}</a></li>`).join('')}</ul>
  </div>`).join('');

export function home() {
  return `
    <section class="arena wrap">
      <div class="arena-head">
        <h1>${tr('Anime Chess', 'Catur Anime')}</h1>
        <div class="arena-play">
          <p>${tr('Chess where every piece is a fighter with a skill. Or just classic chess.', 'Catur dengan tiap bidak sebagai petarung berjurus. Atau catur biasa saja.')}</p>
          <a class="button primary big" href="#mode">${tr('Play', 'Main')}</a>
        </div>
      </div>
      <div class="lineup" role="group" aria-label="${tr('Choose a fighter to see its skills', 'Pilih petarung untuk melihat jurusnya')}">${wall()}</div>
      <div id="stage" aria-live="polite">${stage(0)}</div>
    </section>
    <section class="home-part wrap">
      <h2>${tr('Two ways to play', 'Dua cara bermain')}</h2>
      ${modes()}
    </section>
    <section class="home-part wrap">
      <div class="title-line">
        <h2>${tr(`${heroCount} fighters to choose from`, `${heroCount} petarung untuk dipilih`)}</h2>
        <p class="subtitle">${tr('Pick a face to try its skills on the test board.', 'Pilih satu wajah untuk mencoba jurusnya di papan uji.')}</p>
      </div>
      ${roster()}
      <a class="button" href="/katalog.html">${tr('Open the effects catalog', 'Buka katalog efek')}</a>
    </section>`;
}
