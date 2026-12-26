// Teks kartu karakter yang dibuat dari aturan (pawns.ts), supaya yang tertulis sama dengan yang berjalan.
import { tr } from '../../i18n';
import { ROSTER, ROSTER_PAWNS, type RosterHero, type RosterKing } from '../characters';
import { PAWN_RULES } from './pawns';
import { reorder } from './order';
import { PIECE_RULES } from './pieces';
import { DEATH_NOTE_TURNS, KING_RULES, SUMMON_TURNS, WALL_TURNS, type KingAbility } from './kings';
import {
  AROUND, attackCost, BACK, BACK_DIAGONAL, DIAGONAL, FORWARD, FORWARD_DIAGONAL, KNIGHT, PAWN, SIDE, STRAIGHT, WITHIN_2,
  type Attack, type Effect, type EvolveWhen, type Hit, type Passive, type Pattern, type Status, type Step, type Who,
} from './spec';

export interface Sheet {
  move: string;
  attacks: { name: string; cost: number; text: string }[];
  passives: string[];
  /** Syarat evolusi (hanya wujud Pion). */
  evolve?: string;
}

const DIRS: [readonly Step[], () => string][] = [
  [PAWN, () => tr('forward or diagonally forward', 'ke depan atau serong depan')],
  [FORWARD, () => tr('forward', 'ke depan')],
  [FORWARD_DIAGONAL, () => tr('diagonally forward', 'serong depan')],
  [SIDE, () => tr('sideways', 'ke samping')],
  [BACK, () => tr('backward', 'mundur')],
  [BACK_DIAGONAL, () => tr('diagonally backward', 'serong belakang')],
  [STRAIGHT, () => tr('in a straight line', 'lurus')],
  [DIAGONAL, () => tr('diagonally', 'diagonal')],
  [AROUND, () => tr('in any direction', 'ke segala arah')],
  [KNIGHT, () => tr('like a Knight', 'seperti Kuda')],
  [WITHIN_2, () => tr('to any square within 2', 'ke petak mana pun dalam 2 petak')],
  [[[1, 0], [-1, 0], [0, 1]], () => tr('straight, never backward', 'lurus, tidak bisa mundur')],
];

const dirsText = (dirs: readonly Step[]) =>
  DIRS.find(([list]) => JSON.stringify(list) === JSON.stringify(dirs))?.[1]() ?? tr('nearby', 'di sekitarnya');

const squares = (n: number) => (n === 1 ? tr('1 square', '1 petak') : tr(`${n} squares`, `${n} petak`));

function rangeText(range: Pattern['range']): string {
  if (typeof range === 'number') return range === 1 ? squares(1) : tr(`up to ${range} squares`, `maks ${range} petak`);
  if ('day' in range)
    return tr(`up to ${range.day} squares on your odd turns (day), ${range.night} on even turns (night)`, `maks ${range.day} petak di giliran ganjil (siang), ${range.night} petak di giliran genap (malam)`);
  const every = range.step && range.step > 1 ? `${range.step} ` : '';
  return range.per === 'captures'
    ? tr(`${range.base} square, +1 per ${every}capture (max ${range.max})`, `${range.base} petak, +1 tiap ${every}tangkapan (maks ${range.max})`)
    : tr(`${range.base} square(s), +1 per ${every}fallen ally (max ${range.max})`, `${range.base} petak, +1 tiap ${every}sekutu gugur (maks ${range.max})`);
}

function patternText(p: Pattern): string {
  const many = typeof p.range !== 'number' || p.range > 1;
  const base =
    p.toAllies ? tr('teleport next to any ally', 'teleport ke sebelah sekutu mana pun')
    : p.dirs === WITHIN_2 ? dirsText(p.dirs)
    : JSON.stringify(p.dirs) === JSON.stringify(KNIGHT) ? dirsText(p.dirs)
    : p.leap && many ? tr(`jump ${p.range} squares ${dirsText(p.dirs)}`, `lompat ${p.range} petak ${dirsText(p.dirs)}`)
    : `${dirsText(p.dirs)} ${rangeText(p.range)}`;
  const extra = [
    p.over && (p.over >= 7 ? tr('flying over pieces', 'melayang melewati bidak') : tr(`may pass over ${p.over} piece`, `boleh melewati ${p.over} bidak`)),
    p.mode === 'move' && tr('no capture', 'tanpa menangkap'),
    p.mode === 'capture' && tr('capture only', 'hanya untuk menangkap'),
    p.once && (p.every ? tr(`once every ${p.every} turns`, `1× tiap ${p.every} giliran`) : tr('once per match', '1× per pertandingan')),
  ].filter(Boolean);
  return extra.length ? `${base} (${extra.join(', ')})` : base;
}

const STATUS: Record<Status, () => string> = {
  freeze: () => tr('Freeze', 'Beku'),
  burn: () => tr('Burn', 'Bakar'),
  push: () => tr('Push', 'Dorong'),
  pull: () => tr('Pull', 'Tarik'),
  mind: () => tr('Mind Control', 'Kontrol Pikiran'),
  illusion: () => tr('Illusion', 'Ilusi'),
  effects: () => tr('all enemy effects', 'semua efek musuh'),
};

/** [kata benda EN tunggal, jamak, tempat EN, kata benda ID, tempat ID] */
const WHO: Record<Who, [string, string, string, string, string]> = {
  target: ['the target', 'the target', '', 'target', ''],
  nearTarget: ['enemy', 'enemies', 'next to the target', 'musuh', 'di sebelah target'],
  behind: ['the enemy', 'the enemy', 'right behind the target', 'musuh', 'tepat di belakang target'],
  nearSelf: ['enemy', 'enemies', 'next to it', 'musuh', 'di sebelahnya'],
  area3Target: ['enemy', 'enemies', 'in the 3×3 around the target', 'musuh', 'di 3×3 sekitar target'],
  area3Self: ['enemy', 'enemies', 'in the 3×3 around it', 'musuh', 'di 3×3 sekitarnya'],
  area5Self: ['enemy', 'enemies', 'in the 5×5 around it', 'musuh', 'di 5×5 sekitarnya'],
  path: ['enemy', 'enemies', 'on the line', 'musuh', 'di garis itu'],
};

/** "1 enemy next to the target", "up to 2 enemies …", "all enemies …", "the target". */
function whoText(who: Who, n?: number): string {
  const [one, many, place, noun, where] = WHO[who];
  if (who === 'target' || who === 'behind') return tr(`${one}${place ? ` ${place}` : ''}`, `${noun}${where ? ` ${where}` : ''}`);
  const en = n === 1 ? `1 ${one}` : n ? `up to ${n} ${many}` : `all ${many}`;
  const id = n === 1 ? `1 ${noun}` : n ? `maks ${n} ${noun}` : `semua ${noun}`;
  return tr(`${en} ${place}`, `${id} ${where}`);
}

const turns = (n: number) => (n === 1 ? tr('1 turn', '1 giliran') : tr(`${n} turns`, `${n} giliran`));

/** Nama karakter roster mana pun, untuk pasif yang menyebut sekutu. */
function nameOf(id: string): string {
  const all = Object.values(ROSTER).flat() as (RosterHero | RosterKing)[];
  return all.find((c) => c.id === id)?.name.split(' (')[0] ?? id;
}

function hitText(hit: Hit): string {
  switch (hit.kind) {
    case 'capture':
      return tr('Capture by moving', 'Tangkap lewat gerak');
    case 'dash':
      return tr(`Dash ${dirsText(hit.dirs)} up to ${hit.range} squares and capture an enemy`, `Melesat ${dirsText(hit.dirs)} maks ${hit.range} petak dan tangkap musuh`) +
        (hit.over ? tr(', passing over pieces', ', melewati bidak') : '');
    case 'leap':
      return tr(`Leap ${hit.range === 1 ? '' : `${hit.range} squares `}${dirsText(hit.dirs)} onto an enemy and capture it`, `Lompat ${hit.range === 1 ? '' : `${hit.range} petak `}${dirsText(hit.dirs)} ke musuh dan tangkap`);
    case 'shoot': {
      if (hit.dirs === KNIGHT)
        return hit.kill === false
          ? tr("Hit an enemy a Knight's jump away (not killed)", 'Kenai musuh sejauh lompatan Kuda (tidak mati)')
          : tr("Shoot an enemy a Knight's jump away without moving", 'Tembak musuh sejauh lompatan Kuda tanpa pindah');
      const reach = `${dirsText(hit.dirs)} ${rangeText(hit.range)}`;
      const base = hit.kill === false
        ? tr(`Hit the first enemy ${reach} (not killed)`, `Kenai musuh pertama ${reach} (tidak mati)`)
        : tr(`Shoot the first enemy ${reach} without moving`, `Tembak musuh pertama ${reach} tanpa pindah`);
      return base +
        (hit.pierce ? (hit.pierce >= 7 ? tr(', piercing every enemy on the line', ', tembus semua musuh di garis itu') : tr(`, piercing ${hit.pierce} more`, `, tembus ${hit.pierce} musuh lagi`)) : '') +
        (hit.over ? tr(`, over ${hit.over} piece`, `, melewati ${hit.over} bidak`) : '') +
        (hit.orStrip ? tr(", or remove that enemy's passive for good instead", ', atau hapus Pasif musuh itu selamanya') : '');
    }
    case 'pull':
      return hit.kill === false
        ? tr(`Pull an enemy within ${hit.range} squares next to it`, `Tarik musuh dalam ${hit.range} petak ke sebelahnya`)
        : tr(`Pull an enemy within ${hit.range} squares next to it, then capture it`, `Tarik musuh dalam ${hit.range} petak ke sebelahnya, lalu tangkap`);
    case 'near': {
      const where = hit.dirs ? ` (${dirsText(hit.dirs)})` : '';
      if (hit.kill === false) return tr(`Target an adjacent enemy${where}`, `Pilih musuh di sebelahnya${where}`);
      return hit.count > 1
        ? tr(`Strike up to ${hit.count} adjacent enemies${where} without moving`, `Serang maks ${hit.count} musuh di sebelahnya${where} tanpa pindah`)
        : tr(`Strike an adjacent enemy${where} without moving`, `Serang musuh di sebelahnya${where} tanpa pindah`);
    }
    case 'self':
      return tr('No target (tap the piece itself)', 'Tanpa target (ketuk bidak ini)');
    case 'copy':
      return tr('Pick any enemy Bishop', 'Pilih Gajah musuh mana pun');
    case 'zone':
      return tr(`Pick any square ${dirsText(hit.dirs)} within ${hit.range} squares as the center`, `Pilih petak mana pun ${dirsText(hit.dirs)} dalam ${hit.range} petak sebagai pusat`);
  }
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

function effectText(e: Effect): string {
  switch (e.e) {
    case 'kill':
      if (e.who === 'behind' && e.depth)
        return tr(`every enemy on the ${e.depth} squares behind the target also dies (not the King)`, `semua musuh di ${e.depth} petak di belakang target ikut mati (bukan Raja)`);
      return whoText(e.who, e.n) + (e.allies ? tr(', allies included,', ', termasuk sekutu,') : '') +
        (e.n === 1 || e.who === 'behind' ? tr(' also dies (not the King)', ' ikut mati (bukan Raja)') : tr(' also die (not the King)', ' ikut mati (bukan Raja)'));
    case 'push':
      if (e.inward) return tr(`Pull ${whoText(e.who, e.n)} ${squares(e.dist)} toward itself`, `Tarik ${whoText(e.who, e.n)} ${squares(e.dist)} ke arahnya`);
      return tr(`Push ${whoText(e.who, e.n)} ${squares(e.dist)}`, `Dorong ${whoText(e.who, e.n)} ${squares(e.dist)}`);
    case 'pull':
      return tr(`Pull the most valuable enemy within ${e.range} squares next to it`, `Tarik musuh paling berharga dalam ${e.range} petak ke sebelahnya`);
    case 'freeze':
      return tr(`Freeze ${whoText(e.who, e.n)} for ${turns(e.turns)}`, `${capital(whoText(e.who, e.n))} Beku ${turns(e.turns)}`) +
        (e.illusion ? tr(' (illusion)', ' (ilusi)') : '');
    case 'confuse':
      return tr(`Confuse ${whoText(e.who)} for ${turns(e.turns)}: their moves go astray`, `${capital(whoText(e.who))} Bingung ${turns(e.turns)}: geraknya nyasar`);
    case 'burn':
      if (e.poison) return tr(`Poison ${whoText(e.who, e.n)}`, `${capital(whoText(e.who, e.n))} terkena Racun`);
      return tr(`Burn ${whoText(e.who, e.n)}`, `${capital(whoText(e.who, e.n))} terkena Bakar`);
    case 'copy':
      return tr('Copy its skills, to be used once', 'Salin jurusnya, bisa dipakai 1×');
    case 'escape':
      return tr(`For ${turns(e.turns)}, when attacked it flees to a random diagonal square`, `Selama ${turns(e.turns)}, kalau diserang ia kabur ke petak diagonal acak`);
    case 'counter':
      return tr(`Reflect every attack back at the attacker for ${turns(e.turns)}`, `Pantulkan setiap serangan ke penyerangnya selama ${turns(e.turns)}`);
    case 'shield':
      return e.who === 'self' ? tr(`Shield itself for ${turns(e.turns)}`, `Perisai untuk diri sendiri ${turns(e.turns)}`)
        : e.who === 'ally' ? tr(`Shield 1 adjacent ally for ${turns(e.turns)}`, `Perisai untuk 1 sekutu di sebelahnya ${turns(e.turns)}`)
        : tr(`Shield all adjacent allies for ${turns(e.turns)}`, `Perisai untuk semua sekutu di sebelahnya ${turns(e.turns)}`);
    case 'cleanse':
      return e.who === 'nearTarget'
        ? tr('Remove Shield, Freeze and Burn from pieces next to the target', 'Hapus Perisai, Beku, dan Bakar dari bidak di sebelah target')
        : tr('Remove Shield, Freeze and Burn in the 3×3 around the target', 'Hapus Perisai, Beku, dan Bakar di 3×3 sekitar target');
    case 'convert':
      return tr(`${capital(whoText(e.who))} joins your side for good (not Queen/King)`, `${capital(whoText(e.who))} pindah ke pihakmu selamanya (bukan Ratu/Raja)`);
    case 'disarm':
      if (e.who === 'self') return tr('It is crippled: it can still move but never attack again', 'Dirinya cacat: masih bisa bergerak, tapi tidak bisa menyerang lagi');
      return tr('The target can never capture again (it can still move)', 'Target tidak bisa menangkap lagi selamanya (masih bisa bergerak)');
    case 'seal':
      return tr('The target can no longer use skills and loses its passive for good', 'Target tidak bisa memakai jurus dan pasifnya hilang selamanya');
    case 'strip':
      return tr(`Remove the passive of ${whoText(e.who)} for good`, `Hapus pasif ${whoText(e.who)} selamanya`);
    case 'again':
      return e.as
        ? tr(`May move once more ${patternText({ ...e.as, mode: 'move' })}`, `Boleh gerak sekali lagi ${patternText({ ...e.as, mode: 'move' })}`)
        : tr('May move once more (no capture)', 'Boleh gerak sekali lagi (tanpa menangkap)');
    case 'allyStep':
      return tr('An adjacent ally may move once (no capture)', '1 sekutu di sebelahnya boleh gerak sekali (tanpa menangkap)');
    case 'return':
      return tr('Returns to its starting square', 'Kembali ke petak asal');
    case 'stepBack':
      return tr('Steps back 1 square', 'Mundur 1 petak');
    case 'selfFreeze':
      return tr(`It is Frozen for ${turns(e.turns)}`, `Dirinya Beku ${turns(e.turns)}`);
    case 'selfImmune':
      return tr(`Immune to all enemy effects for ${turns(e.turns)}`, `Kebal semua efek musuh ${turns(e.turns)}`);
    case 'noRevive':
      return tr('The victim can never be revived', 'Korban tidak bisa dihidupkan kembali');
    case 'revive':
      return e.what === 'pawn'
        ? tr('Revive 1 fallen allied Pawn next to it', 'Hidupkan 1 Pion sekutu yang gugur di sebelahnya')
        : tr('Revive 1 fallen ally (not Queen/King) near its home square', 'Hidupkan 1 sekutu yang gugur (bukan Ratu/Raja) di dekat petak awalnya');
    case 'through':
      return tr('Lands 1 square beyond the target, if it is empty', 'Mendarat 1 petak di belakang target, kalau kosong');
    case 'die':
      return tr('It dies too', 'Dirinya ikut mati');
    case 'clone':
      return tr(`A clone appears next to it for ${turns(e.turns)}; the first attack on either one hits the clone`, `Klon muncul di sebelahnya selama ${turns(e.turns)}; serangan pertama ke salah satunya mengenai klon`);
  }
}

/** Efek yang sama persis ditulis sekali dengan "(2×)" (dua tarikan Tatsumaki). */
function attackText(a: Attack): string {
  const texts = [hitText(a.hit), ...(a.effects ?? []).map((e) => capital(effectText(e)))];
  return [...new Set(texts)].map((t) => { const n = texts.filter((x) => x === t).length; return n > 1 ? `${t} (${n}×)` : t; }).join('. ') + '.';
}

const e_spare = (label: 'pawns' | 'women') =>
  label === 'pawns' ? tr('Will not capture Pawns', 'Tidak mau menangkap Pion') : tr('Will not attack women', 'Tidak mau menyerang karakter wanita');

function passiveText(p: Passive): string {
  switch (p.p) {
    case 'immune':
      return tr(`Immune to ${p.to.map((s) => STATUS[s]()).join(' and ')}`, `Kebal ${p.to.map((s) => STATUS[s]()).join(' dan ')}`);
    case 'evade':
      if (p.every) return tr(`Survives a killing blow once every ${p.every} turns`, `Bertahan dari serangan mematikan sekali tiap ${p.every} giliran`);
      if (p.afterCaptures) return tr(`Survives 1 killing blow for every ${p.afterCaptures} captures`, `Bertahan dari 1 serangan mematikan tiap ${p.afterCaptures} tangkapan`);
      if (p.n === Infinity) return tr('Survives every killing blow', 'Selalu bertahan dari serangan mematikan');
      return tr(`Evade ${p.n}× per match${p.stepBack ? ', stepping back 1 square' : ''}`, `Mengelak ${p.n}× per pertandingan${p.stepBack ? ' sambil mundur 1 petak' : ''}`);
    case 'pawnProof':
      return p.diagonal ? tr('Pawns cannot attack it diagonally', 'Tidak bisa diserang Pion dari serong') : tr('Pawns cannot attack it', 'Tidak bisa diserang Pion');
    case 'revive':
      return (p.backRank ? tr('When killed, comes back on your back rank (once)', 'Saat mati, bangkit di baris belakang (1×)')
        : tr('When killed, comes back near its home square (once)', 'Saat mati, bangkit di dekat petak awalnya (1×)')) +
        (p.needPawn ? tr(', only if an enemy Pawn has fallen', ', hanya kalau sudah ada Pion lawan yang gugur') : '') +
        (p.after ? tr(`, after ${p.after} turns`, `, sesudah ${p.after} giliran`) : '');
    case 'shout':
      return tr('Tap it again (once): enemy Pawns cannot move for 1 turn', 'Ketuk lagi (1×): Pion musuh tidak bisa bergerak 1 giliran');
    case 'veil':
      return tr(`Tap it again (once): cannot be targeted for ${p.turns} turns`, `Ketuk lagi (1×): tidak bisa diincar ${p.turns} giliran`);
    case 'swap':
      return p.with === 'king' ? tr('Once: swap places with the adjacent allied King', '1×: tukar posisi dengan Raja sekutu di sebelahnya')
        : tr('Once: swap places with any ally', '1×: tukar posisi dengan sekutu mana pun');
    case 'exchange':
      return tr('Once: sacrifice an allied Pawn to revive a fallen non-Pawn', '1×: korbankan Pion sekutu untuk menghidupkan sekutu non-Pion');
    case 'twice':
      return tr('Tap it again (once): the next ally to move may move once more', 'Ketuk lagi (1×): sekutu yang bergerak berikutnya boleh gerak sekali lagi');
    case 'sage':
      return tr('Tap it again (once): your next move can be undone', 'Ketuk lagi (1×): langkah berikutnya bisa dibatalkan');
    case 'momentum':
      return tr('Each capture adds +1 square to its forward move (max 3)', 'Tiap tangkapan menambah +1 petak gerak maju (maks 3)');
    case 'surge':
      return tr('After 2 allies fall in a row, may move 2 squares forward once', 'Sesudah 2 sekutu gugur beruntun, boleh maju 2 petak 1×');
    case 'teacher':
      return tr(`Allied ${nameOf(p.ally)} within ${p.range} squares gets +1 forward square`, `${nameOf(p.ally)} sekutu dalam ${p.range} petak mendapat +1 petak maju`);
    case 'marks':
      return tr(`Once per match, may teleport to one of the last ${p.max} squares it left`, `1× per pertandingan, bisa teleport ke salah satu dari ${p.max} petak terakhir yang ditinggalkannya`);
    case 'firstImmune':
      return tr(`Immune to the first ${p.to.map((s) => STATUS[s]()).join(' and ')}`, `Kebal ${p.to.map((s) => STATUS[s]()).join(' dan ')} pertama`);
    case 'absorbShot':
      return tr('Absorbs 1 shot per match', 'Menyerap 1 Tembakan per pertandingan');
    case 'sharingan':
      return tr('An attacker that failed to kill it can never hit it again', 'Penyerang yang gagal membunuhnya tidak bisa mengenainya lagi');
    case 'rewind':
      return tr(`Once every ${p.every} turns, enemy actions that would kill it are taken back for that whole turn; the enemy must choose another`, `1× tiap ${p.every} giliran, aksi lawan yang membunuhnya dibatalkan sepanjang giliran itu; lawan harus memilih aksi lain`);
    case 'absoluteZero':
      return tr('An adjacent enemy Frozen for 2 turns dies', 'Musuh di sebelahnya yang Beku 2 giliran mati');
    case 'rain':
      return tr('Its Burn fails half the time against water users', 'Bakar-nya gagal separuh waktu melawan pengguna air');
    case 'sunWeak':
      return tr('If Burned, cannot move for 2 turns', 'Kalau Terbakar, tidak bisa bergerak 2 giliran');
    case 'eyepatch':
      return tr('Attack 2 is locked until it survives an attack', 'Serangan 2 terkunci sampai selamat dari serangan');
    case 'disguise':
      return tr('The enemy sees an ordinary Pawn until its first capture', 'Lawan melihatnya sebagai Pion biasa sampai tangkapan pertama');
    case 'secret':
      return tr('The enemy is not shown which piece was written', 'Lawan tidak diperlihatkan bidak mana yang ditulis');
    case 'poker':
      return tr('The enemy cannot see the ability cooldown', 'Lawan tidak melihat hitung mundur kemampuannya');
    case 'sense':
      return tr(`Sees what the enemy hides within ${p.range} squares`, `Melihat yang disembunyikan lawan dalam ${p.range} petak`);
    case 'burnAttacker':
      if (p.poison) return tr('Whoever kills it is Poisoned', 'Yang membunuhnya terkena Racun');
      return tr('Whoever kills it is Burned', 'Yang membunuhnya terkena Bakar');
    case 'noEvolveKiller':
      return tr('A Pawn that kills it can never evolve', 'Pion yang membunuhnya tidak bisa berevolusi');
    case 'sleepFighter':
      return tr('Can only capture if it did not act on its previous turn', 'Hanya bisa menangkap kalau tidak bertindak di giliran sebelumnya');
    case 'rage':
      return tr('If an adjacent ally falls, its next Attack 3 is free', 'Kalau sekutu di sebelahnya gugur, Serangan 3 berikutnya tanpa energi');
    case 'guard':
      return tr(`Allied ${nameOf(p.ally)} next to it cannot be attacked by Pawns`, `${nameOf(p.ally)} sekutu di sebelahnya tidak bisa diserang Pion`);
    case 'takeHit':
      return tr(`If allied ${nameOf(p.ally)} next to it would die, it dies instead`, `Kalau ${nameOf(p.ally)} sekutu di sebelahnya akan mati, dirinya yang mati`);
    case 'shieldNear':
      return tr(`Shielded while allied ${nameOf(p.ally)} is within ${p.range} squares`, `Mendapat Perisai selama ${nameOf(p.ally)} sekutu ada dalam ${p.range} petak`);
    case 'freeStep':
      return p.on === 'capture'
        ? tr(`Gets a free move when allied ${nameOf(p.ally)} captures`, `Dapat 1 langkah gratis saat ${nameOf(p.ally)} sekutu menangkap`)
        : tr(`Gets a free move when allied ${nameOf(p.ally)} evolves`, `Dapat 1 langkah gratis saat ${nameOf(p.ally)} sekutu berevolusi`);
    case 'aura':
      return tr(`Adjacent allies are immune to ${STATUS[p.to]()}`, `Sekutu di sebelahnya kebal ${STATUS[p.to]()}`);
    case 'medic':
      return tr(`Every ${p.every} turns, shields 1 adjacent ally${p.self ? ' or itself' : ''}`, `Tiap ${p.every} giliran, beri Perisai ke 1 sekutu di sebelahnya${p.self ? ' atau dirinya' : ''}`);
    case 'loner':
      return tr('Cannot receive effects from allies', 'Tidak bisa menerima efek dari sekutu');
    case 'hidden':
      return tr(`Cannot be shot from more than ${p.range} squares away`, `Tidak bisa ditembak dari lebih dari ${p.range} petak`);
    case 'overShot':
      return tr('Shots may pass over 1 piece', 'Tembakan boleh melewati 1 bidak');
    case 'jamKing':
      return tr('After it captures, the enemy cannot use King abilities next turn', 'Setelah menangkap, lawan tidak bisa memakai Kemampuan Raja giliran berikutnya');
    case 'spare':
      return e_spare(p.label);
    case 'scapegoat':
      return p.near
        ? tr('Once per match, a capture on it is redirected to an adjacent ally (that ally dies)', '1× per pertandingan, tangkapan ke bidak ini dialihkan ke sekutu di sebelahnya (sekutu itu yang mati)')
        : tr('The first capture on it kills an allied Pawn instead', 'Tangkapan pertama ke bidak ini membunuh 1 Pion sekutu sebagai gantinya');
    case 'hush':
      return tr('Adjacent enemies cannot use Attack 3', 'Musuh di sebelahnya tidak bisa memakai Serangan 3');
    case 'reroll':
      return tr('A die showing 6 is rolled again (once)', 'Dadu 6 dilempar sekali lagi (maks 1×)');
    case 'pawnAura':
      return tr('Enemy Pawns cannot step next to it', 'Pion musuh tidak bisa masuk ke petak di sebelahnya');
    case 'shotProof':
      return tr('Immune to ranged attacks (shots and pulls)', 'Kebal serangan jarak jauh (Tembak dan Tarik)');
    case 'avenge':
      return tr(`If an ally a Knight's jump away is killed, it kills the attacker at once (once every ${p.every} turns)`, `Kalau sekutu sejauh lompatan Kuda dibunuh, langsung membunuh penyerangnya (1× tiap ${p.every} giliran)`);
    case 'grief':
      return p.any ? tr(`Whenever an ally falls, it gets a Shield for ${turns(p.turns)}`, `Tiap sekutu gugur, dapat Perisai ${p.turns} giliran`)
        : tr(`If an adjacent ally falls, it gets a Shield for ${turns(p.turns)}`, `Kalau sekutu di sebelahnya gugur, dapat Perisai ${p.turns} giliran`);
    case 'cooldown':
      return tr(`Its attacks can only be used once every ${p.turns} turns`, `Serangannya hanya bisa dipakai 1× tiap ${p.turns} giliran`);
    case 'expires':
      return p.then === 'die'
        ? tr(`Dies ${p.turns} turns after evolving`, `Mati ${p.turns} giliran setelah berevolusi`)
        : tr(`Turns back into a Pawn ${p.turns} turns after evolving`, `Kembali menjadi Pion ${p.turns} giliran setelah berevolusi`);
  }
}

function evolveText(when: EvolveWhen[] = []): string {
  const extra = when.map((w) =>
    'captures' in w ? tr(`after ${w.captures} captures`, `setelah ${w.captures}× menangkap`)
    : 'allyFalls' in w ? tr(`when allied ${nameOf(w.allyFalls)} falls`, `saat ${nameOf(w.allyFalls)} sekutu gugur`)
    : 'revived' in w ? tr('after it revives', 'setelah bangkit')
    : 'alliesLost' in w ? tr(`once ${w.alliesLost} allies have fallen`, `setelah ${w.alliesLost} sekutu gugur`)
    : tr('when it is your last piece besides the King', 'saat menjadi bidak terakhir selain Raja'),
  );
  return [tr('Reach the last rank', 'Mencapai baris terakhir'), ...extra].join(tr(', or ', ', atau '));
}

/** Nama jurus dari teks roster ("Rasengan — tangkap target." → "Rasengan"). "Sama seperti 1" memakai nama jurus 1. */
function attackNames(texts: readonly string[]): string[] {
  const names = texts.map((t) => t.split(' — ')[0].replace(/^\d\)\s*/, ''));
  return names.map((n, i) => (n.includes(' ') && /^(Same as|Sama seperti)/.test(texts[i]) ? names[0] : n));
}

const ROLE_MOVE: Record<string, () => string> = {
  p: () => tr('like a Pawn (forward 1, or 2 from its start square; captures diagonally)', 'seperti Pion (maju 1, atau 2 dari petak awal; menangkap serong)'),
  n: () => tr('like a Knight', 'seperti Kuda'),
  b: () => tr('like a Bishop (diagonal, any distance)', 'seperti Gajah (diagonal sejauh mungkin)'),
  r: () => tr('like a Rook (straight, any distance)', 'seperti Benteng (lurus sejauh mungkin)'),
  q: () => tr('like a Queen (any direction, any distance)', 'seperti Ratu (segala arah sejauh mungkin)'),
};

/** Gerak standar sesuai peran. */
function moveText(hero: string, evolved: boolean): string {
  const role = evolved ? 'q' : (['n', 'b', 'r', 'q', 'p'] as const).find((t) => (ROSTER[t] as readonly { id: string }[]).some((c) => c.id === hero)) ?? 'p';
  return ROLE_MOVE[role]();
}

/** Semua pasif, termasuk yang berupa gerak berbatas; gerak itu tidak ikut disalin, jadi dilewati untuk `copied`. */
const passiveTexts = (form: { move: Pattern[]; passives: Passive[] }, copied: boolean) => [
  ...(copied ? [] : form.move.filter((p) => p.once || p.toAllies).map((p) => capital(patternText(p)))),
  ...form.passives.map(passiveText),
];

/** Kartu aturan Pion roster, atau null kalau karakter ini belum punya aturan. */
export function sheetOf(hero: string, evolved: boolean, copied = false): Sheet | null {
  // Bidak panggilan Ainz: bukan karakter roster, hanya punya tangkapan biasa.
  if (hero === 'deathknight') return { move: tr('1 square in any direction', '1 petak segala arah'), attacks: [{ name: tr('Sword', 'Pedang'), cost: 0, text: tr('Capture by moving.', 'Tangkap dengan bergerak.') }], passives: [] };
  const piece = PIECE_RULES[hero];
  const other = (Object.values(ROSTER).flat() as (RosterHero | RosterKing)[]).find((c): c is RosterHero => c.id === hero && 'attacks' in c);
  if (piece) {
    const names = other ? reorder(hero, false, attackNames(other.attacks)) : [1, 2, 3].map((n) => `${tr('Attack', 'Serangan')} ${n}`);
    return {
      move: moveText(hero, false),
      attacks: piece.attacks.map((a, i) => ({ name: names[i], cost: attackCost(a, i, piece.passives.some((p) => p.p === 'cooldown')), text: attackText(a) })),
      passives: passiveTexts(piece, copied),
    };
  }
  const rule = PAWN_RULES[hero];
  const roster = ROSTER_PAWNS.find((p) => p.id === hero);
  if (!rule || !roster) return null;
  const form = evolved ? rule.evolution : rule;
  const names = reorder(hero, evolved, attackNames((evolved ? roster.evolution : roster).attacks));
  return {
    move: moveText(hero, evolved),
    attacks: form.attacks.map((a, i) => ({ name: names[i], cost: attackCost(a, i, form.passives.some((p) => p.p === 'cooldown')), text: attackText(a) })),
    passives: passiveTexts(form, copied),
    ...(evolved ? {} : { evolve: evolveText(rule.evolveWhen) }),
  };
}

/** Nama pasif dari teks roster ("Pantang Menyerah: ..." → "Pantang Menyerah"). */
export function passiveName(hero: string, evolved: boolean): string {
  const roster = ROSTER_PAWNS.find((p) => p.id === hero);
  const other = (Object.values(ROSTER).flat() as (RosterHero | RosterKing)[]).find((c) => c.id === hero);
  const text = roster ? (evolved ? roster.evolution.passive : roster.passive) : (other?.passive ?? '');
  return text.split(':')[0];
}

const ABILITY_TEXT: Record<KingAbility, () => string> = {
  geass: () => tr(
    'Pick any 1 enemy (not the King) anywhere on the board and move it 1 step by its own rules; it may capture its own side. Each piece only once; fails on Mind Control immunity',
    'Pilih 1 musuh mana pun (bukan Raja) di seluruh papan, lalu gerakkan 1 langkah dengan aturannya sendiri; boleh menangkap kawannya. Tiap bidak hanya 1×; gagal pada yang kebal Kontrol Pikiran'),
  wall: () => tr(`Turn an empty square within 3 into a Wall for ${WALL_TURNS} turns (cannot be entered or passed, only jumped). It may not fully trap the enemy King`,
    `Ubah petak kosong dalam 3 petak menjadi Tembok selama ${WALL_TURNS} giliran (tidak bisa ditempati atau dilewati, hanya dilompati). Tidak boleh mengurung Raja lawan sepenuhnya`),
  dice: () => tr('Pick a fallen allied Pawn and an empty Pawn home square, then roll a die: 4–6 revives it there, 2–3 nothing, 1 you lose your next turn',
    'Pilih Pion sekutu yang gugur dan petak asal Pion yang kosong, lalu lempar dadu: 4–6 menghidupkannya di sana, 2–3 tidak terjadi apa-apa, 1 kehilangan giliran berikutnya'),
  whisper: () => tr('Remove 1 enemy (not the King, not evolved) from the board. Not while Johan is threatened; fails on Mind Control immunity',
    'Singkirkan 1 musuh (bukan Raja, bukan hasil evolusi) dari papan. Tidak bisa saat Johan terancam; gagal pada yang kebal Kontrol Pikiran'),
  deathNote: () => tr(`Write 1 enemy (not the King): it dies after ${DEATH_NOTE_TURNS} of its turns`, `Tulis 1 musuh (bukan Raja): ia mati setelah ${DEATH_NOTE_TURNS} gilirannya`),
  swap: () => tr('Swap the places of 2 enemies (not the King) anywhere. Fails on Illusion immunity', 'Tukar posisi 2 musuh (bukan Raja) mana pun. Gagal pada yang kebal Ilusi'),
  theWorld: () => tr('Stop time: this does not use your turn, and the enemy skips their next turn, so you play 2 turns in a row', 'Hentikan waktu: tidak memakai giliran, dan lawan kehilangan giliran berikutnya, jadi kamu main 2 giliran berturut-turut'),
  summon: () => tr(`Summon a Death Knight next to your King (moves 1 square any way, can capture) for ${SUMMON_TURNS} turns. Max 1 at a time`,
    `Panggil Death Knight di sebelah Raja (gerak 1 petak segala arah, bisa menangkap) selama ${SUMMON_TURNS} giliran. Maks 1 di papan`),
  predator: () => tr('Pick 1 fallen enemy and 1 ally (not the King): the ally copies its Attacks 1–3 and passive for good (1 copy per piece)', 'Pilih 1 musuh gugur dan 1 sekutu (bukan Raja): sekutu menyalin Serangan 1–3 dan pasifnya secara permanen (1 salinan per bidak)'),
  relocate: () => tr('Move 1 ally (not the King) to any empty square within 3 of it', 'Pindahkan 1 sekutu (bukan Raja) ke petak kosong mana pun dalam 3 petak darinya'),
};

export interface KingSheet {
  move: string;
  ability: { name: string; text: string; when: string };
  passives: string[];
}

/** Kartu Raja roster dari aturannya. */
export function kingSheetOf(hero: string): KingSheet | null {
  const rule = KING_RULES[hero];
  const roster = ROSTER.k.find((k) => k.id === hero);
  if (!rule || !roster) return null;
  return {
    move: tr('1 square in any direction', '1 petak segala arah'),
    ability: {
      name: roster.ability.name,
      text: ABILITY_TEXT[rule.ability](),
      when: tr(`From your turn ${rule.start}, then every ${rule.every} turns; no energy needed`, `Mulai giliran ke-${rule.start}, lalu tiap ${rule.every} giliran; tanpa energi`),
    },
    passives: rule.passives.map(passiveText),
  };
}
