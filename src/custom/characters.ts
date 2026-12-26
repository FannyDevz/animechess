import { tr } from '../i18n.ts';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Hero = 'penyihir' | 'bangkit' | 'waktu'; // karakter yang bisa dipilih untuk Ratu
export type SkillId = 'pusaran' | 'kilat' | 'panah' | 'perisai' | 'hampa' | 'tinju' | 'loncat' | 'panggil';

export interface Character {
  name: string;
  movement: string;
  skill: SkillId;
  skillName: string;
  cost: number;
  description: string;
  passive?: string;
}

const BASE: Record<Exclude<PieceType, 'q'>, Character> = {
  p: { name: tr('Raka, young ninja', 'Raka, ninja muda'), movement: tr('1 square forward or diagonally forward. Becomes a Rook at the far end.', '1 petak ke depan atau serong depan. Sampai ujung jadi Benteng.'), skill: 'pusaran', skillName: tr('Vortex Orb', 'Bola Pusaran'), cost: 3, description: tr('Destroy the enemy directly in front without moving.', 'Hancurkan musuh tepat di depan tanpa berpindah.') },
  n: { name: tr('Bayu, wind fighter', 'Bayu, pendekar angin'), movement: tr('L-shape.', 'Huruf L.'), skill: 'kilat', skillName: tr('Flash Leap', 'Lompat Kilat'), cost: 4, description: tr('Move twice in one turn.', 'Bergerak dua kali dalam satu giliran.') },
  b: { name: tr('Sinta, spirit archer', 'Sinta, pemanah roh'), movement: tr('Diagonal, or 1 square straight.', 'Diagonal, atau 1 petak lurus.'), skill: 'panah', skillName: tr('Piercing Arrow', 'Panah Tembus'), cost: 5, description: tr('Hit the first enemy on a diagonal, passing through allies.', 'Kena musuh pertama di satu garis diagonal, menembus sekutu.') },
  r: { name: tr('Gana, stone guard', 'Gana, penjaga batu'), movement: tr('Straight, up to 4 squares.', 'Lurus, maksimal 4 petak.'), skill: 'perisai', skillName: tr('Shield', 'Perisai'), cost: 3, description: tr("1 ally is immune during the opponent's next turn.", '1 sekutu kebal selama 1 giliran lawan.') },
  k: { name: tr('Commander Arya', 'Panglima Arya'), movement: tr('1 square in any direction.', '1 petak ke segala arah.'), skill: 'panggil', skillName: tr('Summon', 'Panggil'), cost: 7, description: tr('Revive 1 fallen Pawn next to the King.', 'Hidupkan 1 pion yang gugur di petak sebelah Raja.') },
};

const QUEEN_MOVEMENT = tr('Any direction, up to 3 squares.', 'Segala arah, maksimal 3 petak.');

export const HEROES: Record<Hero, Character> = {
  penyihir: { name: tr('Arkana, boundless sorceress', 'Arkana, penyihir tanpa batas'), movement: QUEEN_MOVEMENT, skill: 'hampa', skillName: tr('Void Field', 'Ruang Hampa'), cost: 8, description: tr('Enemies in any 3×3 area are frozen for 1 turn.', 'Musuh di area 3×3 mana pun membeku 1 giliran.') },
  bangkit: { name: tr('Jagat, reborn brawler', 'Jagat, petarung bangkit'), movement: QUEEN_MOVEMENT, skill: 'tinju', skillName: tr('Burst Fist', 'Tinju Ledak'), cost: 5, description: tr('Destroy 1 adjacent enemy. After reviving: every adjacent enemy.', 'Hancurkan 1 musuh di sebelahnya. Setelah bangkit: semua musuh di sebelahnya.'), passive: tr('Once per match, comes back at the starting square.', 'Sekali per pertandingan hidup lagi di petak awal.') },
  waktu: { name: tr('Nara, time looper', 'Nara, pengulang waktu'), movement: QUEEN_MOVEMENT, skill: 'loncat', skillName: tr('Time Skip', 'Loncat Waktu'), cost: 5, description: tr('Jump to any empty square on your half of the board.', 'Pindah ke petak kosong mana pun di paruh papan sendiri.'), passive: tr('Cannot die: returns to the starting square. The attacker gains 3 energy.', 'Tidak bisa mati, kembali ke petak awal. Penyerang mendapat 3 energi.') },
};

export const characterOf = (type: PieceType, hero: Hero): Character => (type === 'q' ? HEROES[hero] : BASE[type]);

// ----- Roster anime -----
// Data karakter dari roster (docs/anime_custom_chess_roster_lengkap.xlsx). Baru data:
// engine, bot, menu, dan server belum memakainya. `id` sama dengan nama file gambar di
// src/assets/characters/; wujud evolusi Pion memakai `${id}_evo`.
// Serangan dipakai bergiliran: serangan ke-1, ke-2, ke-3, lalu kembali ke ke-1.

export type RosterRole = 'attacker' | 'defender' | 'controller' | 'assassin' | 'shooter' | 'support' | 'commander';

export const ROLE_NAME: Record<RosterRole, string> = {
  attacker: tr('Attacker', 'Penyerang'),
  defender: tr('Defender', 'Pelindung'),
  controller: tr('Controller', 'Pengendali'),
  assassin: tr('Assassin', 'Penyergap'),
  shooter: tr('Shooter', 'Penembak'),
  support: tr('Support', 'Pendukung'),
  commander: tr('Commander', 'Komandan'),
};

type Attacks = readonly [string, string, string];

export interface RosterHero {
  id: string;
  piece: 'p' | 'n' | 'b' | 'r' | 'q';
  name: string;
  anime: string;
  role: RosterRole;
  /** Tambahan atau pengganti gerak dasar bidaknya. */
  movement: string;
  attacks: Attacks;
  passive: string;
}

export interface Evolution {
  id: string;
  name: string;
  condition: string;
  movement: string;
  attacks: Attacks;
  passive: string;
}

export interface RosterPawn extends RosterHero {
  piece: 'p';
  evolution: Evolution;
}

/** Raja tidak bisa menangkap; ia punya satu Kemampuan Raja. */
export interface RosterKing {
  id: string;
  piece: 'k';
  name: string;
  anime: string;
  role: 'commander';
  movement: string;
  ability: { name: string; effect: string; trigger: string; limit: string };
  passive: string;
}

export const ROSTER_PAWNS: RosterPawn[] = [
  {
    id: 'naruto', piece: 'p', name: 'Naruto Uzumaki', anime: 'Naruto', role: 'attacker',
    movement: tr('Once per match may advance 2 squares.', '1× per pertandingan boleh maju 2 petak.'),
    attacks: [
      tr('Rasengan — capture the target.', 'Rasengan — tangkap target.'),
      tr('Kage Bunshin — a clone appears next to Naruto for 2 turns. The first attack on either one hits the clone.', 'Kage Bunshin — klon muncul di sebelah Naruto selama 2 giliran. Serangan pertama ke salah satunya mengenai klon.'),
      tr('Rasenshuriken — capture the target + enemies next to it are knocked back 1 square.', 'Rasenshuriken — tangkap target + musuh di sekitarnya terpental 1 petak.'),
    ],
    passive: tr('Never Give Up: if he is your only piece besides the King, he evolves at once.', 'Pantang Menyerah: jika menjadi satu-satunya bidak sekutu selain Raja, langsung berevolusi.'),
    evolution: {
      id: 'naruto_evo', name: tr('Naruto Tailed Beast Mode (Kurama)', 'Naruto Mode Bijū (Kurama)'),
      condition: tr('Reach the last rank. OR 3 captures.', 'Mencapai baris terakhir. ATAU sudah 3× menangkap.'),
      movement: tr('Like a Queen.', 'Seperti Ratu.'),
      attacks: [
        tr('Big Ball Rasengan — capture the target.', 'Ōdama Rasengan — tangkap target.'),
        tr('Tailed Beast Rasenshuriken — capture the target + enemies next to it are knocked back 1 square.', 'Rasenshuriken Bijū — tangkap target + musuh di sekitarnya terpental 1 petak.'),
        tr('Tailed Beast Bomb — Fire at an enemy + up to 3 more behind it die.', 'Bijūdama — Tembak musuh + maks 3 musuh di belakangnya ikut mati.'),
      ],
      passive: tr("Kurama's Chakra: immune to Freeze and Mind Control.", 'Chakra Kurama: kebal Beku dan Kontrol Pikiran.'),
    },
  },
  {
    id: 'tanjiro', piece: 'p', name: 'Tanjiro Kamado', anime: 'Demon Slayer', role: 'attacker',
    movement: tr('May also capture sideways (left/right).', 'Boleh menangkap ke samping kiri/kanan (selain serong depan).'),
    attacks: [
      tr('Water Surface — capture the target.', 'Water Surface — tangkap target.'),
      tr('Water Wheel — roll through: capture the target and land 1 square beyond it, if empty.', 'Roda Air — berguling menembus: tangkap target lalu mendarat 1 petak di belakangnya, kalau kosong.'),
      tr('Dance of the Fire God — capture the target + the next enemy on the same line (max 1).', 'Tarian Dewa Api — tangkap target + musuh berikutnya di garis yang sama (maks 1).'),
    ],
    passive: tr('Keen Nose: immune to Illusion.', 'Penciuman Tajam: kebal Ilusi.'),
    evolution: {
      id: 'tanjiro_evo', name: tr('Tanjiro Slayer Mark (Hinokami)', 'Tanjiro Tanda Pemburu (Hinokami)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Sun Dance — capture, then move 1 more square.', 'Tarian Matahari — tangkap lalu boleh gerak 1 petak lagi.'),
        tr('Crimson Blade — the victim can never be revived.', 'Pedang Merah — korban tidak bisa dihidupkan kembali oleh efek apa pun.'),
        tr('Thirteenth Form — capture 2 enemies on one straight line at once.', 'Tarian ke-13 — tangkap 2 musuh di satu garis lurus sekaligus.'),
      ],
      passive: tr('Transparent World: Evade once per match.', 'Dunia Transparan: Mengelak 1× per pertandingan.'),
    },
  },
  {
    id: 'deku', piece: 'p', name: 'Izuku Midoriya', anime: 'My Hero Academia', role: 'attacker',
    movement: tr('Full Cowl: may advance 2 squares when not capturing.', 'Full Cowl: boleh maju 2 petak jika tidak menangkap.'),
    attacks: [
      tr('Full Cowl — capture the target.', 'Full Cowl — tangkap target.'),
      tr('Delaware Smash — Shoot straight 3 squares + Push up to 2 enemies next to the target 1 square.', 'Delaware Smash — Tembak lurus 3 petak + Dorong maks 2 musuh di sebelah target 1 petak.'),
      tr('Detroit Smash — capture the target + the enemy behind it dies; Deku is Frozen 1 turn (injured).', 'Detroit Smash — tangkap target + musuh di belakangnya ikut mati; Deku Beku 1 giliran (tubuh cedera).'),
    ],
    passive: tr('Hero\'s Heart: once per match, swaps places with the adjacent allied King (tap Deku, then the King).', 'Hati Pahlawan: 1× per pertandingan, tukar posisi dengan Raja sekutu di sebelahnya (ketuk Deku, lalu Rajanya).'),
    evolution: {
      id: 'deku_evo', name: 'Deku One For All 100%',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares; may jump over 1 piece (Blackwhip).', 'Seperti Ratu, maks 3 petak; boleh melompati 1 bidak (Blackwhip).'),
      attacks: [
        tr('Full Cowl 100% — capture the target.', 'Full Cowl 100% — tangkap target.'),
        tr('Blackwhip — Pull 1 enemy within 3 squares next to Deku.', 'Blackwhip — Tarik 1 musuh dalam 3 petak ke sebelah Deku.'),
        tr('United States of Smash — capture the target + up to 2 enemies in 3×3; Deku is Frozen 1 turn.', 'United States of Smash — tangkap target + maks 2 musuh di 3×3; Deku Beku 1 giliran.'),
      ],
      passive: tr('Danger Sense: Evade once per match.', 'Danger Sense: Mengelak 1× per pertandingan.'),
    },
  },
  {
    id: 'anya', piece: 'p', name: 'Anya Forger', anime: 'Spy x Family', role: 'support',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Little Kick — capture the target.', 'Tendangan Kecil — tangkap target.'),
      tr('Heh! — capture the target; every enemy next to it is Frozen 1 turn.', 'Heh! — tangkap target; semua musuh di sebelahnya Beku 1 giliran.'),
      tr('Waku Waku! — capture the target; 1 ally next to Anya gets a free step at once.', 'Waku Waku! — tangkap target; 1 sekutu di sebelah Anya langsung dapat 1 langkah gratis.'),
    ],
    passive: tr('Telepathy: immune to Illusion; adjacent enemies cannot use surprise effects (Death Note, Kyōka Suigetsu) on her.', 'Telepati: kebal Ilusi; musuh di sebelah Anya tidak bisa memakai efek kejutan (Death Note, Kyōka Suigetsu) padanya.'),
    evolution: {
      id: 'anya_evo', name: tr('Anya & Bond (Precognition)', 'Anya & Bond (Prekognisi)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('1 square in any direction, or jump 2 squares straight.', '1 petak segala arah, atau lompat 2 petak lurus.'),
      attacks: [
        tr('Bond Woof — capture the target.', 'Borf Bond — tangkap target.'),
        tr('Stella Star — capture the target + give 1 ally a Shield.', 'Stella Star — tangkap target + beri Perisai ke 1 sekutu.'),
        tr('Bond Prophecy — capture the target; every enemy in 3×3 around it is Frozen 2 turns.', 'Ramalan Bond — tangkap target; semua musuh di 3×3 sekitarnya Beku 2 giliran.'),
      ],
      passive: tr('Precognition: Evade twice per match.', 'Prekognisi: Mengelak 2× per pertandingan.'),
    },
  },
  {
    id: 'gon', piece: 'p', name: 'Gon Freecss', anime: 'Hunter x Hunter', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Fishing Rod — capture the target.', 'Fishing Rod — tangkap target.'),
      tr('Jajanken: Scissors — dash up to 3 squares straight ahead and capture the target + the enemy right behind it.', 'Jajanken: Gunting (Chi) — melesat sampai 3 petak lurus ke depan, tangkap target + musuh tepat di belakangnya.'),
      tr('Jajanken: Rock — capture the target + Push every adjacent enemy 1 square.', 'Jajanken: Batu (Gu) — tangkap target + Dorong semua musuh di sebelahnya 1 petak.'),
    ],
    passive: tr('Wild Instinct: enemy Pawns cannot capture him diagonally (only from the front).', 'Insting Liar: tidak bisa ditangkap Pion musuh dari serong (hanya dari depan).'),
    evolution: {
      id: 'gon_evo', name: tr('Adult Gon (Nen Vow)', 'Gon Dewasa (Sumpah Nen)'),
      condition: tr('Reach the last rank. OR allied Killua dies.', 'Mencapai baris terakhir. ATAU Killua sekutu mati.'),
      movement: tr('Like a Rook with no range limit + 1 square diagonally.', 'Seperti Benteng tanpa batas jarak + 1 petak diagonal.'),
      attacks: [
        tr('Nen Strike — capture the target.', 'Nen Strike — tangkap target.'),
        tr('Jajanken: Paper — Shoot straight 5 squares + Push every enemy next to the target 2 squares.', 'Jajanken: Kertas (Pa) — Tembak lurus 5 petak + Dorong semua musuh di sebelah target 2 petak.'),
        tr('Giant Rock — capture the target; every enemy (not the King) in 3×3 dies.', 'Gu Raksasa — tangkap target + semua musuh (bukan Raja) di 3×3 mati.'),
      ],
      passive: tr('Price of the Vow: 3 turns after evolving, Adult Gon dies (cannot be prevented).', 'Harga Sumpah: setelah 3 giliran sejak evolusi, Gon Dewasa mati (tidak bisa dicegah).'),
    },
  },
  {
    id: 'yuji', piece: 'p', name: 'Yuji Itadori', anime: 'Jujutsu Kaisen', role: 'attacker',
    movement: tr('Standard Pawn; may also move 1 square sideways.', 'Standar Pion; boleh bergerak 1 petak ke samping.'),
    attacks: [
      tr('Divergent Fist — capture the target.', 'Divergent Fist — tangkap target.'),
      tr('Black Flash — capture the target; next turn Yuji may move twice.', 'Black Flash — tangkap target; giliran berikutnya Yuji boleh gerak 2 kali.'),
      tr('Manji Kick — capture the target + Push up to 2 adjacent enemies 2 squares.', 'Manji Kick — tangkap target + Dorong maks 2 musuh di sebelahnya 2 petak.'),
    ],
    passive: tr("Sukuna's Vessel: immune to poison/Burn.", 'Wadah Sukuna: kebal racun/Bakar.'),
    evolution: {
      id: 'yuji_evo', name: tr('Yuji Black Flash Awakening', 'Yuji Kebangkitan Black Flash'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Cursed Fist — capture the target.', 'Cursed Fist — tangkap target.'),
        tr('Shrine — Shoot up to 4 squares in any direction + 1 enemy next to the target dies.', 'Shrine — Tembak maks 4 petak ke segala arah + 1 musuh di sebelah target ikut mati.'),
        tr('Domain Expansion — every enemy in 5×5 around Yuji is Frozen 2 turns.', 'Domain Expansion — semua musuh di 5×5 sekitar Yuji Beku 2 giliran.'),
      ],
      passive: tr('Tough Soul: survives 1 capture and steps back 1 square (once).', 'Jiwa Tahan Banting: jika ditangkap, bertahan 1× dan mundur 1 petak (sekali).'),
    },
  },
  {
    id: 'ichigo', piece: 'p', name: 'Ichigo Kurosaki', anime: 'Bleach', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Zangetsu — capture the target.', 'Zangetsu — tangkap target.'),
      tr('Getsuga Tenshō — Fire straight ahead 3 squares, piercing up to 2 enemies.', 'Getsuga Tenshō — Tembak lurus ke depan 3 petak, menembus sampai 2 musuh.'),
      tr('Bankai Tensa Zangetsu — flash up to 4 squares to a target, cutting every enemy on the way.', 'Bankai Tensa Zangetsu — melesat sampai 4 petak ke target, menebas semua musuh di jalurnya.'),
    ],
    passive: tr('Inner Hollow: if 2 allies die in a row, his next forward move may be 2 squares (no capture).', 'Hollow Batin: kalau 2 sekutu gugur beruntun, gerak maju berikutnya boleh 2 petak (tanpa menangkap).'),
    evolution: {
      id: 'ichigo_evo', name: tr('Ichigo Hollow Form (Vasto Lorde)', 'Ichigo Mode Hollow (Vasto Lorde)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 4 squares.', 'Seperti Ratu, maks 4 petak.'),
      attacks: [
        tr('Hollow Zangetsu — capture the target.', 'Hollow Zangetsu — tangkap target.'),
        tr('Cero — Fire straight 5 squares, piercing up to 3 enemies.', 'Cero — Tembak lurus 5 petak, menembus sampai 3 musuh.'),
        tr('Black Getsuga — fire straight 4 squares; the blast also kills every enemy (not the King) around the target.', 'Getsuga Hitam — tembak lurus 4 petak; ledakannya juga membunuh semua musuh (bukan Raja) di sekitar target.'),
      ],
      passive: tr('Wild Hollow: cannot receive Shields or ally effects.', 'Hollow Liar: tidak bisa diberi Perisai/efek sekutu.'),
    },
  },
  {
    id: 'asta', piece: 'p', name: 'Asta', anime: 'Black Clover', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Demon-Slayer Sword — capture the target.', 'Demon-Slayer Sword — tangkap target.'),
      tr('Anti-Magic — capture the target + remove every effect (Shield/Freeze) in 3×3.', 'Anti-Sihir — tangkap target + hapus semua efek (Perisai/Beku) di 3×3.'),
      tr('Black Divider — Shoot straight 4 squares, piercing 2 pieces.', 'Black Divider — Tembak lurus 4 petak, tembus 2 bidak.'),
    ],
    passive: tr('No Magic: immune to Freeze and Mind Control.', 'Tanpa Sihir: kebal Beku dan Kontrol Pikiran.'),
    evolution: {
      id: 'asta_evo', name: tr('Black Asta (Devil Union)', 'Asta Union Iblis (Black Asta)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or 2 squares in any direction.', 'Seperti Kuda atau 2 petak ke segala arah.'),
      attacks: [
        tr('Devil Union — capture the target.', 'Devil Union — tangkap target.'),
        tr('Black Meteorite — leap up to 3 squares onto the target + 1 adjacent enemy dies.', 'Black Meteorite — lompat maks 3 petak ke target + 1 musuh di sebelahnya ikut mati.'),
        tr('Black Divider: Origin — Shoot straight in any direction with no limit, piercing 2 pieces.', 'Black Divider: Origin — Tembak lurus segala arah tanpa batas, tembus 2 bidak.'),
      ],
      passive: tr('Total Anti-Magic: immune to every enemy effect (only dies by capture).', 'Anti-Sihir Total: kebal semua efek musuh (hanya bisa mati lewat tangkapan).'),
    },
  },
  {
    id: 'denji', piece: 'p', name: 'Denji', anime: 'Chainsaw Man', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Rev Rev — capture the target.', 'Rev Rev — tangkap target.'),
      tr('Chain Reel — Pull an enemy within 3 squares, then capture it.', 'Gulungan Rantai — Tarik musuh dalam 3 petak lalu tangkap.'),
      tr('Feral Mode — capture the target + up to 2 enemies next to it.', 'Mode Liar — tangkap target + maks 2 musuh di sebelahnya.'),
    ],
    passive: tr('Back to Life: once per match, if captured while an enemy Pawn has fallen, Denji returns on his home square.', 'Hidup Kembali: 1× per pertandingan, jika ditangkap dan ada Pion musuh mati, Denji bangkit di petak awalnya.'),
    evolution: {
      id: 'denji_evo', name: 'Chainsaw Man (Pochita)',
      condition: tr('Reach the last rank. OR Denji has already revived.', 'Mencapai baris terakhir. ATAU Denji pernah bangkit.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Chainsaw Man — capture the target.', 'Chainsaw Man — tangkap target.'),
        tr('Hell Chain — Pull an enemy within 4 squares, then capture it; it cannot be revived.', 'Rantai Neraka — Tarik musuh dalam 4 petak lalu tangkap; tidak bisa dihidupkan.'),
        tr('Rampage — capture the target + every enemy (not the King) next to it.', 'Amukan — tangkap target + semua musuh (bukan Raja) yang bersebelahan dengannya.'),
      ],
      passive: tr('Hero of Hell: if captured, returns on your back rank (once).', 'Hero of Hell: jika ditangkap, bangkit di baris belakang sekutu (1×).'),
    },
  },
  {
    id: 'natsu', piece: 'p', name: 'Natsu Dragneel', anime: 'Fairy Tail', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Fire Dragon\'s Fist — capture the target.', 'Tinju Naga Api — tangkap target.'),
      tr('Fire Dragon\'s Roar — Shoot straight 3 squares, Burn the target.', 'Raungan Naga Api — Tembak lurus 3 petak, target Bakar.'),
      tr('Crimson Lotus: Exploding Flame Blade — capture the target + every adjacent enemy is Burned.', 'Teknik Rahasia: Pedang Api Teratai — tangkap target + semua musuh di sebelahnya Bakar.'),
    ],
    passive: tr('Fire Eater: immune to Burn.', 'Pemakan Api: kebal Bakar.'),
    evolution: {
      id: 'natsu_evo', name: 'Natsu Dragon Force',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Dragon Force Fist — capture the target.', 'Tinju Dragon Force — tangkap target.'),
        tr('Dragon\'s Roar — Shoot straight 5 squares + Burn up to 2 enemies next to the target.', 'Raungan Naga — Tembak lurus 5 petak + Bakar maks 2 musuh di sebelah target.'),
        tr('Dragon Slayer — capture the target; every enemy in 3×3 is Burned.', 'Dragon Slayer — tangkap target; semua musuh di 3×3 Bakar.'),
      ],
      passive: tr('Dragon Fire: any enemy that captures Natsu is Burned too.', 'Api Naga: setiap musuh yang menangkap Natsu ikut Bakar.'),
    },
  },
  {
    id: 'armin', piece: 'p', name: 'Armin Arlert', anime: 'Attack on Titan', role: 'controller',
    movement: tr('May step back 1 square (without capturing).', 'Boleh mundur 1 petak (bukan menangkap).'),
    attacks: [
      tr('ODM Gear — capture the target.', 'ODM Gear — tangkap target.'),
      tr('Signal Flare — capture the target; 1 enemy is Pulled toward Armin (within 3 squares).', 'Suar Umpan — tangkap target; 1 musuh terTarik ke arah Armin (dalam 3 petak).'),
      tr('Crazy Plan — capture the target; up to 2 enemies next to it are Frozen 1 turn.', 'Rencana Gila — tangkap target; maks 2 musuh di sebelahnya Beku 1 giliran.'),
    ],
    passive: tr('Strategist: the opponent cannot use a King Ability on the turn after Armin captures.', 'Ahli Strategi: lawan tidak bisa memakai Kemampuan Raja di giliran setelah Armin menangkap.'),
    evolution: {
      id: 'armin_evo', name: tr('Colossal Titan Armin', 'Titan Kolosal Armin'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('1 square in any direction (slow).', '1 petak segala arah (lambat).'),
      attacks: [
        tr('Colossal Stomp — capture the target.', 'Injakan Kolosal — tangkap target.'),
        tr('Scalding Steam — every enemy in 3×3 is Frozen 1 turn.', 'Uap Panas — semua musuh di 3×3 Beku 1 giliran.'),
        tr('Transformation Blast — Armin dies, and every piece (enemy & ally, not Kings) in 5×5 dies with him.', 'Ledakan Transformasi — Armin mati, semua bidak (musuh & sekutu, bukan Raja) di 5×5 ikut mati.'),
      ],
      passive: tr('Giant: cannot be captured by Pawns.', 'Raksasa: tidak bisa ditangkap Pion.'),
    },
  },
  {
    id: 'zenitsu', piece: 'p', name: 'Zenitsu Agatsuma', anime: 'Demon Slayer', role: 'assassin',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Nichirin Blade — capture the target.', 'Pedang Nichirin — tangkap target.'),
      tr('Thunderclap and Flash — capture a target up to 3 squares straight ahead (dash).', 'Kilat Petir (Hekireki Issen) — tangkap target 3 petak lurus di depan (melesat).'),
      tr('Sixfold — dash up to 4 squares straight ahead; every enemy on the path is captured.', 'Six-Fold — melesat 4 petak lurus ke depan; semua musuh di jalurnya tertangkap.'),
    ],
    passive: tr('Sleep Fighting: may only capture if he did not move the previous turn.', 'Tidur Tempur: hanya bisa menangkap jika tidak bergerak di giliran sebelumnya.'),
    evolution: {
      id: 'zenitsu_evo', name: tr('Zenitsu Flaming Thunder God (Honoikazuchi)', 'Zenitsu Dewa Api Petir (Honoikazuchi)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Bishop with no limit + 1 square straight.', 'Seperti Gajah tanpa batas + 1 petak lurus.'),
      attacks: [
        tr('Honoikazuchi — capture the target.', 'Honoikazuchi — tangkap target.'),
        tr('Godspeed — capture the target, then act once more.', 'Godspeed — tangkap target, lalu boleh bertindak sekali lagi.'),
        tr('Flaming Thunder God — dash in any direction, no range limit; every enemy on the path is captured.', 'Dewa Api Petir — melesat ke segala arah tanpa batas; semua musuh di jalurnya tertangkap.'),
      ],
      passive: tr('Godlike Speed: Evade once per match.', 'Kecepatan Dewa: Mengelak 1× per pertandingan.'),
    },
  },
  {
    id: 'lee', piece: 'p', name: 'Rock Lee', anime: 'Naruto', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Konoha Senpu — capture the target.', 'Konoha Senpū — tangkap target.'),
      tr('Primary Lotus — capture the target + Push the enemy behind it 2 squares.', 'Lotus Utama — tangkap target + Dorong musuh di belakangnya 2 petak.'),
      tr('Reverse Lotus — capture 2 enemies in a row; Lee is Frozen 1 turn.', 'Lotus Belakang — tangkap 2 musuh berturut-turut; Lee Beku 1 giliran.'),
    ],
    passive: tr('Hard Work: each capture adds +1 square to his next forward move (max 3).', 'Kerja Keras: tiap kali menangkap, gerak maju berikutnya +1 petak (maks 3).'),
    evolution: {
      id: 'lee_evo', name: tr('Rock Lee Seventh Gate (Eight Gates)', 'Rock Lee Gerbang Ketujuh (Delapan Gerbang)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 4 squares.', 'Seperti Ratu, maks 4 petak.'),
      attacks: [
        tr('Gate Punch — capture the target.', 'Tinju Gerbang — tangkap target.'),
        tr('Morning Peacock — capture the target + 1 adjacent enemy, then move again.', 'Morning Peacock — tangkap target + 1 musuh di sebelahnya, lalu gerak lagi.'),
        tr('Hirudora — capture every enemy (not the King) on a straight line of 3 squares; Lee is Frozen 2 turns.', 'Hirudora — tangkap semua musuh (bukan Raja) dalam garis lurus 3 petak; Lee Beku 2 giliran.'),
      ],
      passive: tr('Body Limit: 5 turns after evolving, he turns back into a Pawn.', 'Batas Tubuh: setelah 5 giliran sejak evolusi, kembali ke wujud Pion.'),
    },
  },
  {
    id: 'gohan', piece: 'p', name: 'Son Gohan', anime: 'Dragon Ball', role: 'shooter',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Ki Punch — capture the target.', 'Ki Punch — tangkap target.'),
      tr('Masenko — Shoot straight 3 squares + Push 1 enemy behind the target.', 'Masenko — Tembak lurus 3 petak + Dorong 1 musuh di belakang target.'),
      tr('Father-Son Kamehameha — Shoot straight 5 squares, piercing 2 pieces.', 'Kamehameha Ayah-Anak — Tembak lurus 5 petak, tembus 2 bidak.'),
    ],
    passive: tr('Hidden Rage: if an adjacent ally is captured, Gohan\'s next Attack 3 costs no energy.', 'Amarah Terpendam: kalau sekutu di sebelahnya ditangkap, Serangan 3 Gohan berikutnya tanpa energi.'),
    evolution: {
      id: 'gohan_evo', name: 'Gohan Beast',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 4 squares.', 'Seperti Ratu, maks 4 petak.'),
      attacks: [
        tr('Beast Strike — capture the target.', 'Beast Strike — tangkap target.'),
        tr('Makankosappo — Shoot straight with no limit, piercing 2 pieces.', 'Makankosappo — Tembak lurus tanpa batas, tembus 2 bidak.'),
        tr('Beast Cannon — Shoot straight 5 squares; the blast captures every enemy (not the King) in 3×3 around the target.', 'Beast Cannon — Tembak lurus 5 petak; ledakannya menangkap semua musuh (bukan Raja) di 3×3 sekitar target.'),
      ],
      passive: tr('Unlimited Potential: immune to Freeze.', 'Potensi Tak Terbatas: kebal Beku.'),
    },
  },
  {
    id: 'kirito', piece: 'p', name: 'Kirito', anime: 'Sword Art Online', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Vorpal Strike — capture the target.', 'Vorpal Strike — tangkap target.'),
      tr('Horizontal Square — capture the target, then Kirito may move once more.', 'Horizontal Square — tangkap target, lalu Kirito boleh bergerak sekali lagi.'),
      tr('Starburst Stream — capture the target + up to 2 enemies next to it.', 'Starburst Stream — tangkap target + maks 2 musuh di sebelahnya.'),
    ],
    passive: tr('Beater: an enemy Pawn that captures Kirito can never evolve.', 'Beater: Pion musuh yang menangkap Kirito tidak bisa berevolusi.'),
    evolution: {
      id: 'kirito_evo', name: 'Kirito Dual Blades (Black Swordsman)',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or like a Bishop up to 2 squares.', 'Seperti Kuda atau Gajah maks 2 petak.'),
      attacks: [
        tr('Double Circular — capture the target.', 'Double Circular — tangkap target.'),
        tr('Starburst Stream — capture the target + up to 2 enemies next to it.', 'Starburst Stream — tangkap target + maks 2 musuh di sebelahnya.'),
        tr('The Eclipse — capture the target + every enemy around it; Kirito is Frozen 1 turn.', 'The Eclipse — tangkap target + semua musuh di sekitarnya; Kirito Beku 1 giliran.'),
      ],
      passive: tr('Player Respawn: once per match, returns to the home square after 3 turns.', 'Respawn Pemain: 1× per pertandingan, bangkit di petak awal setelah 3 giliran.'),
    },
  },
  {
    id: 'nezuko', piece: 'p', name: 'Nezuko Kamado', anime: 'Demon Slayer', role: 'support',
    movement: tr('Small-Big: may move 1 square in any direction (without capturing).', 'Kecil-Besar: boleh bergerak 1 petak segala arah (tanpa menangkap).'),
    attacks: [
      tr('Demon Kick — capture the target.', 'Tendangan Iblis — tangkap target.'),
      tr('Blood Demon Art — capture the target; the fire spreads and Burns 1 enemy next to it.', 'Blood Demon Art — tangkap target; apinya menjalar, Bakar 1 musuh di sebelahnya.'),
      tr('Exploding Blood — capture the target; allies next to Nezuko get a Shield for 1 turn.', 'Darah Peledak — tangkap target; sekutu di sebelah Nezuko dapat Perisai 1 giliran.'),
    ],
    passive: tr("Brother's Guard: while next to allied Tanjiro, Tanjiro cannot be captured by Pawns.", 'Penjaga Kakak: jika Tanjiro sekutu ada di sebelahnya, Tanjiro kebal tangkapan Pion.'),
    evolution: {
      id: 'nezuko_evo', name: tr('Nezuko Awakened Demon', 'Nezuko Iblis Bangkit'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a King + jump 2 squares.', 'Seperti Raja + lompat 2 petak.'),
      attacks: [
        tr('Demon Claw — capture the target.', 'Cakar Iblis — tangkap target.'),
        tr('Crimson Blood Fire — every enemy in 3×3 is Burned.', 'Darah Api Merah — semua musuh di 3×3 Bakar.'),
        tr('Sun Conquest — immune to every effect for 3 turns.', 'Penaklukan Matahari — kebal semua efek 3 giliran.'),
      ],
      passive: tr('Demon Regeneration: survives 1 capture and steps back 1 square.', 'Regenerasi Iblis: bertahan dari 1 tangkapan, pindah 1 petak mundur.'),
    },
  },
  {
    id: 'sakura', piece: 'p', name: 'Sakura Haruno', anime: 'Naruto', role: 'support',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Shannaro! — capture the target.', 'Shannaro! — tangkap target.'),
      tr('Ground Smash — capture the target + every enemy next to it is Frozen 1 turn.', 'Tinju Pemecah Tanah — tangkap target + semua musuh di sebelahnya Beku 1 giliran.'),
      tr('Medical Ninjutsu — capture the target, then revive 1 dead allied Pawn next to Sakura.', 'Ninjutsu Medis — tangkap target, lalu hidupkan 1 Pion sekutu yang mati di sebelah Sakura.'),
    ],
    passive: tr('Medic: allies next to Sakura are immune to Burn.', 'Medis: sekutu di sebelah Sakura kebal Bakar.'),
    evolution: {
      id: 'sakura_evo', name: tr('Sakura Hundred Seal (Byakugō)', 'Sakura Segel Byakugō'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 2 squares.', 'Seperti Ratu, maks 2 petak.'),
      attacks: [
        tr('Byakugo Punch — capture the target.', 'Pukulan Byakugō — tangkap target.'),
        tr('Creation Rebirth — revive 1 allied piece (not the Queen) on its start square.', 'Regenerasi Ciptaan — hidupkan 1 bidak sekutu (bukan Ratu) di petak awal.'),
        tr('Hundred Strike — capture the target + 1 enemy next to it.', 'Hantaman Seratus Tanda — tangkap target + 1 musuh di sebelahnya.'),
      ],
      passive: tr('Byakugō: survives 1 capture.', 'Byakugō: bertahan dari 1 tangkapan.'),
    },
  },
  {
    id: 'rem', piece: 'p', name: 'Rem', anime: 'Re:Zero', role: 'defender',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Morning Star — capture the target.', 'Morning Star — tangkap target.'),
      tr('El Huma — Shoot 2 squares + the target is Frozen.', 'El Huma — Tembak 2 petak + target Beku.'),
      tr('Oni Swing — capture the target + Push every enemy next to it.', 'Ayunan Oni — tangkap target + Dorong semua musuh di sebelahnya.'),
    ],
    passive: tr('For Subaru: if allied Subaru next to her is about to be captured, Rem may take his place (Rem dies).', 'Untuk Subaru: jika Subaru sekutu di sebelahnya akan ditangkap, Rem boleh menggantikan (Rem yang mati).'),
    evolution: {
      id: 'rem_evo', name: tr('Rem Oni Mode (Horn)', 'Rem Mode Oni (Tanduk)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Oni Rampage — capture the target.', 'Amukan Oni — tangkap target.'),
        tr('Al Huma — every enemy on a straight line of 3 squares is Frozen 2 turns.', 'Al Huma — semua musuh di garis lurus 3 petak Beku 2 giliran.'),
        tr('Chain Mace — Pull an enemy within 4 squares, capture it + 1 enemy next to it.', 'Rantai Gada — Tarik musuh dalam 4 petak, tangkap + 1 musuh di sebelahnya.'),
      ],
      passive: tr('Oni Awakening: whenever an ally falls, Rem gets a Shield for 1 turn.', 'Kebangkitan Oni: tiap sekutu gugur, Rem dapat Perisai 1 giliran.'),
    },
  },
  {
    id: 'yor', piece: 'p', name: 'Yor Forger', anime: 'Spy x Family', role: 'assassin',
    movement: tr('May also capture diagonally backward.', 'Boleh menangkap diagonal mundur juga.'),
    attacks: [
      tr('Stiletto Stab — capture the target.', 'Tusukan Stiletto — tangkap target.'),
      tr('Thorn Kick — capture the target + Push 1 enemy.', 'Tendangan Duri — tangkap target + Dorong 1 musuh.'),
      tr('Silent Assassination — capture the target without moving (stay on your square).', 'Pembunuhan Senyap — tangkap target tanpa berpindah (tetap di petak).'),
    ],
    passive: tr('Disguise: cannot be targeted by Shoot effects from more than 2 squares away.', 'Penyamaran: tidak bisa ditarget efek jarak jauh (Tembak) dari lebih dari 2 petak.'),
    evolution: {
      id: 'yor_evo', name: 'Yor Thorn Princess',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or 1 square in any direction.', 'Seperti Kuda atau 1 petak segala arah.'),
      attacks: [
        tr('Night Thorn — capture the target.', 'Duri Malam — tangkap target.'),
        tr('Dagger Dance — capture 2 adjacent enemies; they cannot be revived.', 'Tarian Belati — tangkap 2 musuh di sebelahnya; korban tidak bisa dihidupkan.'),
        tr('Perfect Assassination — capture a target a Knight move away, then move once more.', 'Pembunuhan Sempurna — tangkap target dari jarak Kuda, lalu boleh bergerak sekali lagi.'),
      ],
      passive: tr('Shadow: Evade once per match.', 'Bayangan: Mengelak 1× per pertandingan.'),
    },
  },
  {
    id: 'hinata', piece: 'p', name: 'Hinata Hyūga', anime: 'Naruto', role: 'controller',
    movement: tr('Byakugan: may capture up to 2 squares straight ahead (sees through).', 'Byakugan: boleh menangkap ke depan sejauh 2 petak (melihat tembus).'),
    attacks: [
      tr('Juken — capture the target.', 'Jūken — tangkap target.'),
      tr('Eight Trigrams Sixty-Four Palms — capture the target; adjacent enemies are Frozen 1 turn.', 'Delapan Trigram 64 Telapak — tangkap target; musuh di sebelahnya Beku 1 giliran.'),
      tr('Twin Lion Fists — capture 2 enemies front-left & front-right at once.', 'Tinju Singa Kembar — tangkap 2 musuh di depan kiri & kanan sekaligus.'),
    ],
    passive: tr('Byakugan: immune to Illusion; sees everything the enemy hides.', 'Byakugan: kebal Ilusi; melihat semua yang disembunyikan lawan.'),
    evolution: {
      id: 'hinata_evo', name: tr('Hinata Twin Lions (Full Byakugan)', 'Hinata Singa Kembar (Mode Byakugan Penuh)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 2 squares.', 'Seperti Ratu, maks 2 petak.'),
      attacks: [
        tr('Gentle Step — capture the target.', 'Langkah Lembut — tangkap target.'),
        tr('Air Palm — Shoot 3 squares; Hinata gets a Shield for 1 turn.', 'Telapak Udara — Tembak 3 petak; Hinata dapat Perisai 1 giliran.'),
        tr('Full Twin Lions — capture 2 adjacent enemies.', 'Singa Kembar Penuh — tangkap 2 musuh di sebelahnya.'),
      ],
      passive: tr("Naruto's Guardian: gets a Shield while allied Naruto is within 2 squares.", 'Pelindung Naruto: jika Naruto sekutu ada dalam 2 petak, Hinata dapat Perisai.'),
    },
  },
  {
    id: 'megumi', piece: 'p', name: 'Megumi Fushiguro', anime: 'Jujutsu Kaisen', role: 'controller',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Divine Dogs — capture the target.', 'Divine Dogs — tangkap target.'),
      tr('Nue — Shoot diagonally 2 squares.', 'Nue — Tembak diagonal 2 petak.'),
      tr('Max Elephant — capture the target + Push every enemy next to it.', 'Max Elephant — tangkap target + Dorong semua musuh di sebelahnya.'),
    ],
    passive: tr("Shadows: once per match, hides in an ally's shadow (moves next to any ally).", 'Bayangan: 1× per pertandingan, sembunyi di bayangan sekutu (pindah ke sebelah sekutu mana pun).'),
    evolution: {
      id: 'megumi_evo', name: 'Megumi Domain: Chimera Shadow Garden',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr("Like a Queen, up to 2 squares; every 3 turns may teleport next to an ally's shadow.", 'Seperti Ratu maks 2 petak; boleh teleport ke sebelah bayangan (sekutu) 1× per 3 giliran.'),
      attacks: [
        tr('Shadow Fang — capture the target.', 'Taring Bayangan — tangkap target.'),
        tr('Shadow Spikes — Shoot 2 squares; 1 enemy next to the target is Frozen 1 turn.', 'Duri Bayangan — Tembak 2 petak; 1 musuh di sebelah target Beku 1 giliran.'),
        tr('Summon Mahoraga — every piece in 3×3 (allies too, not Kings) dies; Megumi dies too.', 'Panggil Mahoraga — semua bidak di 3×3 (termasuk sekutu, bukan Raja) mati; Megumi juga mati.'),
      ],
      passive: tr('Shikigami Master: immune to Pull.', 'Ahli Shikigami: kebal Tarik.'),
    },
  },
  {
    id: 'usopp', piece: 'p', name: 'Usopp', anime: 'One Piece', role: 'shooter',
    movement: tr('May step back 1 square (run away).', 'Boleh mundur 1 petak (kabur).'),
    attacks: [
      tr('Usopp Hammer — capture the target.', 'Usopp Hammer — tangkap target.'),
      tr('Green Star — Shoot diagonally 3 squares.', 'Midori Boshi — Tembak diagonal 3 petak.'),
      tr('Firebird Star — Shoot straight 5 squares + Burn 1 enemy next to the target.', 'Firebird Star — Tembak lurus 5 petak + Bakar 1 musuh di sebelah target.'),
    ],
    passive: tr('Liar: once per match, tap Usopp again to announce “I have 8,000 followers!” — enemy Pawns cannot move for 1 turn.', 'Pembohong: 1× per pertandingan, ketuk Usopp lagi untuk berteriak “Aku punya 8.000 pengikut!” — Pion musuh tidak bisa bergerak 1 giliran.'),
    evolution: {
      id: 'usopp_evo', name: 'God Usopp (Sogeking)',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a King; cannot capture by moving.', 'Seperti Raja; tidak bisa menangkap lewat gerak.'),
      attacks: [
        tr('Sogeking Hammer — capture the target.', 'Palu Sogeking — tangkap target.'),
        tr('Pop Green — Shoot 6 squares; the target is not captured but Frozen 3 turns.', 'Pop Green — Tembak 6 petak; target tidak mati tapi Beku 3 giliran.'),
        tr('Sogeking Snipe — Shoot 6 squares, piercing 2 enemies in one line + Burn every enemy next to the target.', 'Sogeking Snipe — Tembak 6 petak, menembus 2 musuh dalam satu garis + Bakar semua musuh di sebelah target.'),
      ],
      passive: tr('Eagle Eye: Shots may pass over 1 piece.', 'Mata Elang: Tembak bisa melewati 1 bidak.'),
    },
  },
  {
    id: 'inosuke', piece: 'p', name: 'Inosuke Hashibira', anime: 'Demon Slayer', role: 'attacker',
    movement: tr('May move 1 square sideways/diagonally forward (never backward).', 'Boleh bergerak 1 petak ke samping/serong (bebas, tidak bisa mundur).'),
    attacks: [
      tr('First Fang — capture the target.', 'Taring Pertama — tangkap target.'),
      tr('Crazy Bite — capture the target, then move 1 more square.', 'Gigitan Gila — tangkap target lalu gerak lagi 1 petak.'),
      tr('Giant Thrust — capture the target + the enemy behind it.', 'Tusukan Raksasa — tangkap target + musuh di belakangnya.'),
    ],
    passive: tr('Touch Sense: sees what the enemy hides within 2 squares.', 'Indra Peraba: melihat yang disembunyikan lawan dalam 2 petak.'),
    evolution: {
      id: 'inosuke_evo', name: tr('Inosuke Feral Peak (Unmasked)', 'Inosuke Puncak Liar (Tanpa Topeng)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or 2 squares in any direction.', 'Seperti Kuda atau 2 petak ke segala arah.'),
      attacks: [
        tr('Fang Slash — capture the target.', 'Tebasan Taring — tangkap target.'),
        tr('Wild Leap — capture from Knight distance + Push every enemy around it.', 'Lompatan Liar — tangkap dari jarak Kuda + Dorong semua musuh di sekitarnya.'),
        tr('Double Fang — capture 2 adjacent enemies.', 'Gigi Ganda — tangkap 2 musuh di sebelahnya.'),
      ],
      passive: tr('Flexible Body: immune to Push and Pull.', 'Tubuh Lentur: kebal Dorong dan Tarik.'),
    },
  },
  {
    id: 'bakugo', piece: 'p', name: 'Katsuki Bakugo', anime: 'My Hero Academia', role: 'attacker',
    movement: tr('May blast forward 2 squares (cannot capture while doing so).', 'Boleh maju 2 petak dengan ledakan (tidak bisa menangkap saat itu).'),
    attacks: [
      tr('Explosion — capture the target.', 'Ledakan — tangkap target.'),
      tr('AP Shot — Shoot 2 squares straight.', 'AP Shot — Tembak 2 petak lurus.'),
      tr('Howitzer Impact — capture the target + 1 enemy in 3×3 dies, then move 1 square forward or back.', 'Howitzer Impact — tangkap target + 1 musuh di 3×3 mati, lalu boleh maju atau mundur 1 petak.'),
    ],
    passive: tr('Rival: when allied Deku captures, Bakugo gets a free step.', 'Rival: jika Deku sekutu menangkap, Bakugo dapat 1 langkah gratis.'),
    evolution: {
      id: 'bakugo_evo', name: 'Bakugo Dynamight (Cluster)',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares; may fly over pieces.', 'Seperti Ratu, maks 3 petak; boleh melayang melewati bidak.'),
      attacks: [
        tr('Blast Rush — capture the target.', 'Terjangan Ledak — tangkap target.'),
        tr('Cluster — Shoot straight 2 squares, piercing, + up to 2 enemies around the target.', 'Cluster — Tembak lurus 2 petak menembus + maks 2 musuh di sekitar target.'),
        tr('Star and Stripe Explosion — every enemy in 3×3 dies; Bakugo is Frozen 2 turns.', 'Star and Stripe Explosion — semua musuh di 3×3 mati, Bakugo Beku 2 giliran.'),
      ],
      passive: tr('Nitro Sweat: immune to ice Freeze.', 'Keringat Nitro: kebal Beku es.'),
    },
  },
  {
    id: 'todoroki', piece: 'p', name: 'Shoto Todoroki', anime: 'My Hero Academia', role: 'controller',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Frost Step — capture the target.', 'Langkah Beku — tangkap target.'),
      tr('Ice Wall — enemies up to 3 squares straight ahead are Frozen 2 turns (no capture).', 'Dinding Es — musuh sampai 3 petak lurus di depan Beku 2 giliran (tanpa menangkap).'),
      tr('Flame Burst — Shoot straight 3 squares; enemies next to the target are Burned.', 'Semburan Api — Tembak lurus 3 petak; musuh di sebelah target Bakar.'),
    ],
    passive: tr('Two Sides: immune to Freeze and Burn.', 'Dua Sisi: kebal Beku dan Bakar.'),
    evolution: {
      id: 'todoroki_evo', name: 'Todoroki Phosphor',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Phosphor — capture the target.', 'Phosphor — tangkap target.'),
        tr('Glacier — enemies on a straight line of 5 squares are Frozen 2 turns (no capture).', 'Glacier Es — musuh dalam garis lurus 5 petak Beku 2 giliran (tanpa menangkap).'),
        tr('Great Glacial Heatwave — Shoot straight 5 squares; every enemy in the 3×3 around the target is Burned.', 'Great Glacial Heatwave — Tembak lurus 5 petak; semua musuh di 3×3 sekitar target Bakar.'),
      ],
      passive: tr('Balance: cannot be targeted by Mind Control.', 'Keseimbangan: tidak bisa ditarget Kontrol Pikiran.'),
    },
  },
  {
    id: 'chopper', piece: 'p', name: 'Tony Tony Chopper', anime: 'One Piece', role: 'support',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Heavy Point — capture the target.', 'Heavy Point — tangkap target.'),
      tr('Kokutei Roseo Metel — capture the target; other enemies next to it are Frozen.', 'Kokutei Roseo Metel — tangkap target; korban lain di sebelah target Beku.'),
      tr('Rumble Ball — capture the target, then transform: his next move is like a Knight.', 'Rumble Ball — tangkap target lalu berubah wujud: gerak berikutnya seperti Kuda.'),
    ],
    passive: tr('Doctor: every 5 turns, gives a Shield to 1 adjacent ally.', 'Dokter: 1× per 5 giliran, beri Perisai ke 1 sekutu di sebelahnya.'),
    evolution: {
      id: 'chopper_evo', name: 'Chopper Monster Point',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a King + jump 2 squares straight.', 'Seperti Raja + lompat 2 petak lurus.'),
      attacks: [
        tr('Giant Fist — capture the target.', 'Tinju Raksasa — tangkap target.'),
        tr('Stomp — capture 2 adjacent enemies; enemies next to them are Pushed.', 'Injakan — tangkap 2 musuh di sebelahnya; musuh di dekatnya terDorong.'),
        tr('Rampage — capture the target + Push every enemy next to it, then Chopper is Frozen 1 turn.', 'Amukan — tangkap target + Dorong semua musuh di sebelahnya, lalu Chopper Beku 1 giliran.'),
      ],
      passive: tr('Giant Body: cannot be captured by Pawns.', 'Tubuh Raksasa: tidak bisa ditangkap Pion.'),
    },
  },
  {
    id: 'mob', piece: 'p', name: 'Shigeo Kageyama (Mob)', anime: 'Mob Psycho 100', role: 'controller',
    movement: tr('May move 1 square in any direction without capturing.', 'Boleh bergerak 1 petak segala arah tanpa menangkap.'),
    attacks: [
      tr('Psychic Touch — capture the target.', 'Sentuhan Psikis — tangkap target.'),
      tr('Psychic Pull — Pull an enemy within 3 squares, then capture it.', 'Tarikan Psikis — Tarik musuh dalam 3 petak lalu tangkap.'),
      tr('Emotional Burst — capture the target + Push every enemy next to it 2 squares.', 'Ledakan Emosi — tangkap target + Dorong semua musuh di sebelahnya 2 petak.'),
    ],
    passive: tr('Emotion Meter: +1 Emotion each time an ally dies; at 3 Emotion he evolves at once (besides the normal condition).', 'Meter Emosi: tiap kali sekutu mati, +1 Emosi; saat Emosi 3, langsung berevolusi (selain syarat biasa).'),
    evolution: {
      id: 'mob_evo', name: tr('Mob ???% (100% Emotion)', 'Mob ???% (Emosi 100%)'),
      condition: tr('Reach the last rank. OR Emotion reaches 3.', 'Mencapai baris terakhir. ATAU Emosi mencapai 3.'),
      movement: tr('Like a Queen, up to 3 squares; may float over pieces.', 'Seperti Ratu, maks 3 petak; boleh melayang melewati bidak.'),
      attacks: [
        tr('??? Percent — capture the target.', '??? Persen — tangkap target.'),
        tr('Psychic Crush — capture the target + up to 2 enemies in 3×3.', 'Remukan Psikis — tangkap target + maks 2 musuh di 3×3.'),
        tr('Overwhelming Pressure — every enemy in 5×5 is Frozen 2 turns.', 'Tekanan Dahsyat — semua musuh di 5×5 Beku 2 giliran.'),
      ],
      passive: tr('Uncontrollable: immune to every enemy effect, but ally effects do not work on Mob either.', 'Tak Terkendali: kebal semua efek musuh, tetapi Mob tidak bisa dipengaruhi efek sekutu juga.'),
    },
  },
  {
    id: 'yuno', piece: 'p', name: 'Yuno Grinberryall', anime: 'Black Clover', role: 'shooter',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Wind Blade — capture the target.', 'Bilah Angin — tangkap target.'),
      tr('Whirlwind — Shoot diagonally 2 squares.', 'Pusaran Angin — Tembak diagonal 2 petak.'),
      tr('Spirit Storm — Shoot straight 3 squares + Push the next target.', 'Spirit Storm — Tembak lurus 3 petak + Dorong target berikutnya.'),
    ],
    passive: tr('Rival: when allied Asta evolves, Yuno advances 1 square for free.', 'Rival: jika Asta sekutu berevolusi, Yuno langsung maju 1 petak gratis.'),
    evolution: {
      id: 'yuno_evo', name: tr('Yuno Spirit Dive (Star Spirit Mode)', 'Yuno Spirit Dive (Mode Roh Bintang)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Bishop with no limit, or a Rook up to 3 squares.', 'Seperti Gajah tanpa batas atau Benteng maks 3 petak.'),
      attacks: [
        tr('Wind Sword — capture the target.', 'Pedang Angin — tangkap target.'),
        tr('Star Magic — Shoot straight with no limit + 1 enemy next to the target.', 'Sihir Bintang — Tembak lurus tanpa batas + 1 musuh di sebelah target.'),
        tr('Zephyr — Shoot diagonally: capture the target; every other enemy on that line is Frozen 1 turn.', 'Zephyr — Tembak diagonal: target mati; musuh lain di garis itu Beku 1 giliran.'),
      ],
      passive: tr('Wind Spirit: immune to Pull.', 'Roh Angin: kebal Tarik.'),
    },
  },
  {
    id: 'mash', piece: 'p', name: 'Mash Burnedead', anime: 'Mashle', role: 'attacker',
    movement: tr('May move 1 square sideways.', 'Boleh bergerak 1 petak ke samping.'),
    attacks: [
      tr('Plain Punch — capture the target.', 'Pukulan Biasa — tangkap target.'),
      tr('Muscle Leap — capture a target 2 squares away (jumping).', 'Lompatan Otot — tangkap target berjarak 2 petak (melompat).'),
      tr('Mash Serious Mode — capture the target + every adjacent enemy is Pushed 2 squares.', 'Mash Mode Serius — tangkap target + semua musuh di sebelahnya terDorong 2 petak.'),
    ],
    passive: tr('No Magic: immune to Mind Control.', 'Tanpa Sihir: kebal Kontrol Pikiran.'),
    evolution: {
      id: 'mash_evo', name: tr('Mash Champion Mode (Divine Visionary)', 'Mash Mode Pemenang (Divine Visionary)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Straight Punch — capture the target.', 'Pukulan Lurus — tangkap target.'),
        tr('Hand Chop — Shoot 3 squares + Push the enemy behind.', 'Hand Chop — Tembak 3 petak + Dorong musuh di belakangnya.'),
        tr('Cream Puff — Mash and 1 adjacent ally get a Shield for 2 turns.', 'Kue Sus — Mash dan 1 sekutu di sebelahnya dapat Perisai 2 giliran.'),
      ],
      passive: tr('Absolute Muscle: immune to Freeze.', 'Otot Absolut: kebal Beku.'),
    },
  },
  {
    id: 'kaneki', piece: 'p', name: 'Ken Kaneki', anime: 'Tokyo Ghoul', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Kagune — capture the target.', 'Kagune — tangkap target.'),
      tr('Tentacle — Pull an enemy within 3 squares, then capture it.', 'Tentakel — Tarik musuh dalam 3 petak lalu tangkap.'),
      tr('Kakuja — capture the target + 1 enemy next to it; Kaneki gets a Shield for 1 turn.', 'Kakuja — tangkap target + 1 musuh di sebelahnya; Kaneki mendapat Perisai 1 giliran.'),
    ],
    passive: tr('Ghoul: after every 2 captures, survives 1 enemy capture.', 'Ghoul: tiap 2 tangkapan, bertahan dari 1 tangkapan musuh.'),
    evolution: {
      id: 'kaneki_evo', name: tr('Kaneki Dragon Kakuja', 'Kaneki Kakuja Naga'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Centipede Fang — capture the target.', 'Taring Lipan — tangkap target.'),
        tr('Dragon Tentacles — capture the target + up to 2 enemies next to it.', 'Tentakel Naga — tangkap target + maks 2 musuh di sebelahnya.'),
        tr('Uncontrolled Dragon — every piece (allies too, not Kings) in 3×3 dies.', 'Naga Tak Terkendali — semua bidak (termasuk sekutu, bukan Raja) di 3×3 mati.'),
      ],
      passive: tr('Ghoul Regeneration: survives a capture once every 4 turns.', 'Regenerasi Ghoul: bertahan 1× tiap 4 giliran.'),
    },
  },
];

export const ROSTER_KNIGHTS: RosterHero[] = [
  {
    id: 'levi', piece: 'n', name: 'Levi Ackerman', anime: 'Attack on Titan', role: 'assassin',
    movement: tr('After capturing, may leap one more L without capturing.', 'Setelah menangkap, boleh lompat L sekali lagi tanpa menangkap.'),
    attacks: [
      tr('Reverse Grip — capture the target.', 'Reverse Grip — tangkap target.'),
      tr('ODM Spin — capture the target; 1 enemy next to it also dies.', 'Putaran ODM — tangkap target; 1 musuh di sebelahnya ikut mati.'),
      tr('Precision Strike — capture the target; 1 enemy next to it also dies, then Levi may move once more like a Knight.', 'Serangan Presisi — tangkap target; 1 musuh di sebelahnya ikut mati, lalu Levi boleh bergerak sekali lagi seperti Kuda.'),
    ],
    passive: tr('Veteran: immune to the first Freeze and Push.', 'Veteran: kebal Beku dan Dorong pertama.'),
  },
  {
    id: 'killua', piece: 'n', name: 'Killua Zoldyck', anime: 'Hunter x Hunter', role: 'assassin',
    movement: tr('May leap in an L or move 1 square in any direction.', 'Boleh lompat L atau 1 petak segala arah.'),
    attacks: [
      tr('Thunderbolt — capture the target.', 'Sambaran Petir — tangkap target.'),
      tr('Rhythm Echo — capture the target, then return to the starting square.', 'Gema Irama — tangkap target lalu kembali ke petak asal.'),
      tr('Godspeed — capture the target; enemies next to it are Frozen 1 turn, then Killua may move once more like a Knight.', 'Kecepatan Dewa — tangkap target; musuh di sebelahnya Beku 1 giliran, lalu Killua boleh bergerak sekali lagi seperti Kuda.'),
    ],
    passive: tr('Assassin Reflexes: Evade once per match.', 'Refleks Pembunuh: Mengelak 1× per pertandingan.'),
  },
  {
    id: 'zoro', piece: 'n', name: 'Roronoa Zoro', anime: 'One Piece', role: 'attacker',
    movement: tr('Lost Sense of Direction: once per match may make a double L leap (two Ls in a row).', 'Buta Arah: 1× per pertandingan boleh lompat L ganda (dua L berurutan).'),
    attacks: [
      tr('Oni Giri — capture the target.', 'Oni Giri — tangkap target.'),
      tr('Tatsumaki — capture the target + Push every adjacent enemy.', 'Tatsumaki — tangkap target + Dorong semua musuh di sebelahnya.'),
      tr('Asura — capture the target + 2 enemies (not the King) in 3×3.', 'Asura — tangkap target + 2 musuh (bukan Raja) di 3×3.'),
    ],
    passive: tr('Master Swordsman: survives 1 capture (a new scar).', 'Ahli Pedang: bertahan dari 1 tangkapan (bekas luka baru).'),
  },
  {
    id: 'mikasa', piece: 'n', name: 'Mikasa Ackerman', anime: 'Attack on Titan', role: 'defender',
    movement: tr('May leap in an L, then 1 extra square straight.', 'Boleh lompat L lalu 1 petak lurus tambahan.'),
    attacks: [
      tr('Ackerman Rush — capture the target.', 'Ackerman Rush — tangkap target.'),
      tr('Cross Cut — capture the target, then return to the starting square.', 'Cross Cut — tangkap target lalu kembali ke petak asal.'),
      tr('Thunder Spear — Shoot an enemy a Knight\'s jump away, then Mikasa may move like a Knight.', 'Thunder Spear — Tembak musuh sejarak lompatan Kuda, lalu Mikasa boleh bergerak seperti Kuda.'),
    ],
    passive: tr('Ackerman: if an ally within L distance is captured, Mikasa may immediately capture the attacker (once every 3 turns).', 'Ackerman: jika sekutu di jarak L ditangkap, Mikasa boleh langsung membalas menangkap penyerang (1× per 3 giliran).'),
  },
  {
    id: 'minato', piece: 'n', name: 'Minato Namikaze', anime: 'Naruto', role: 'assassin',
    movement: tr('Flying Raijin: may teleport to a marked square instead of leaping in an L.', 'Hiraishin: boleh teleport ke petak bertanda (lihat Pasif) alih-alih lompat L.'),
    attacks: [
      tr('Rasengan — capture the target.', 'Rasengan — tangkap target.'),
      tr('Marked Kunai — capture the target, then return to the starting square.', 'Kunai Bertanda — tangkap target lalu kembali ke petak asal.'),
      tr('Flying Raijin Level 2 — dash up to 4 squares in any direction over pieces and capture an enemy.', 'Flying Raijin Tingkat 2 — melesat sampai 4 petak ke segala arah melewati bidak lalu menangkap musuh.'),
    ],
    passive: tr('Marked Kunai: the last 2 squares Minato left are marked; he may teleport back to them.', 'Kunai Bertanda: 2 petak terakhir yang ditinggalkan Minato ditandai; ia bisa teleport kembali ke sana.'),
  },
  {
    id: 'sanji', piece: 'n', name: 'Vinsmoke Sanji', anime: 'One Piece', role: 'attacker',
    movement: tr('Sky Walk: may leap in an L or float 2 squares straight.', 'Sky Walk: boleh lompat L atau 2 petak lurus melayang.'),
    attacks: [
      tr('Collier Shoot — capture the target.', 'Collier Shoot — tangkap target.'),
      tr('Diable Jambe — capture the target; 1 enemy next to it is Burned.', 'Diable Jambe — tangkap target; 1 musuh di sebelahnya Bakar.'),
      tr('Ifrit Jambe — capture the target; all enemies next to it are Burned.', 'Ifrit Jambe — tangkap target; semua musuh di sebelahnya Bakar.'),
    ],
    passive: tr('Gentleman: cannot capture enemy female characters (Push only).', 'Gentleman: tidak bisa menangkap karakter wanita musuh (gunakan Dorong saja).'),
  },
  {
    id: 'yoruichi', piece: 'n', name: 'Yoruichi Shihōin', anime: 'Bleach', role: 'assassin',
    movement: tr('Flash Step: may leap in an L or move 3 squares straight.', 'Shunpo: boleh lompat L atau 3 petak lurus.'),
    attacks: [
      tr('Shunkō — capture the target.', 'Shunko — tangkap target.'),
      tr('Raijin Senkō — capture the target; adjacent enemies are Frozen.', 'Raijin Senkō — tangkap target, lalu musuh di sebelahnya Beku.'),
      tr('Raijūjin — capture the target; 1 enemy in the 3×3 around it also dies and the other enemies there are Stunned (Frozen) 1 turn.', 'Raijūjin — tangkap target; 1 musuh di 3×3 sekitarnya ikut mati dan musuh lain di sana Stun (Beku) 1 giliran.'),
    ],
    passive: tr('Cat Form: once per match, tap Yoruichi again: cannot be targeted for 2 turns.', 'Wujud Kucing: 1× per pertandingan, ketuk Yoruichi lagi: tidak bisa diincar 2 giliran.'),
  },
  {
    id: 'toji', piece: 'n', name: 'Toji Fushiguro', anime: 'Jujutsu Kaisen', role: 'assassin',
    movement: tr('Undetectable: may leap in an L or move 2 squares diagonally.', 'Tak terdeteksi: boleh lompat L atau 2 petak diagonal.'),
    attacks: [
      tr('Split Soul Katana — capture the target.', 'Katana Pembelah Jiwa — tangkap target.'),
      tr('Inverted Spear of Heaven — capture the target; adjacent enemies lose Shield, Freeze, Burn and their passive for good.', 'Tombak Langit Terbalik — tangkap target; musuh di sebelahnya kehilangan Perisai, Beku, Bakar, dan pasifnya selamanya.'),
      tr('Playful Cloud — capture the target; Push adjacent enemies 2 squares.', 'Playful Cloud — tangkap target; Dorong musuh di sebelahnya 2 petak.'),
    ],
    passive: tr('Heavenly Restriction: immune to every enemy King Ability and curse effect.', 'Heavenly Restriction: kebal semua Kemampuan Raja musuh dan efek kutukan.'),
  },
  {
    id: 'hisoka', piece: 'n', name: 'Hisoka Morow', anime: 'Hunter x Hunter', role: 'controller',
    movement: tr('May leap in an L, or pull himself to an ally linked by Bungee Gum.', 'Boleh lompat L; atau Tarik dirinya ke sekutu yang terhubung Bungee Gum.'),
    attacks: [
      tr('Rubber Snap — Shoot an enemy a Knight\'s jump away; 1 enemy next to it is Frozen 1 turn and pulled 1 square toward Hisoka.', 'Sentakan Karet — Tembak musuh sejarak lompatan Kuda; 1 musuh di sebelahnya Beku 1 giliran dan ditarik 1 petak ke arah Hisoka.'),
      tr('Bungee Gum — Freeze an enemy a Knight\'s jump away for 2 turns.', 'Bungee Gum — Beku musuh sejarak lompatan Kuda 2 giliran.'),
      tr('Texture Surprise — capture the target.', 'Texture Surprise — tangkap target.'),
    ],
    passive: tr('Magician: once per match, swaps places with any ally (tap Hisoka, then the ally).', 'Pesulap: 1× per pertandingan, tukar posisi dengan sekutu mana pun (ketuk Hisoka, lalu sekutunya).'),
  },
  {
    id: 'shinobu', piece: 'n', name: 'Shinobu Kochō', anime: 'Demon Slayer', role: 'assassin',
    movement: tr('May leap in an L or move 1 square diagonally.', 'Boleh lompat L atau 1 petak diagonal.'),
    attacks: [
      tr('Poison Sting — Poison an enemy a Knight\'s jump away without capturing it.', 'Sengatan Racun — Racuni musuh sejarak lompatan Kuda tanpa menangkapnya.'),
      tr('Butterfly Dance — capture the target.', 'Tarian Kupu-kupu — tangkap target.'),
      tr('Centipede Sting — Shoot an enemy a Knight\'s jump away; 1 enemy next to it is Poisoned, then Shinobu may move like a Knight.', 'Sengatan Kelabang — Tembak musuh sejarak lompatan Kuda; 1 musuh di sebelahnya kena Racun, lalu Shinobu boleh bergerak seperti Kuda.'),
    ],
    passive: tr('Poison Body: an enemy that captures Shinobu dies at the end of its next turn.', 'Tubuh Beracun: musuh yang menangkap Shinobu mati di akhir giliran berikutnya.'),
  },
];

export const ROSTER_BISHOPS: RosterHero[] = [
  {
    id: 'gojo', piece: 'b', name: 'Satoru Gojo', anime: 'Jujutsu Kaisen', role: 'controller',
    movement: tr('May also move 1 square straight.', 'Boleh juga 1 petak lurus.'),
    attacks: [
      tr('Blue — Drag the target into a gravity core, then move to its square.', 'Blue — Seret target ke inti gravitasi, lalu pindah ke petaknya.'),
      tr('Red — shoot a target up to 3 squares without moving + Push every enemy on a 2-square line.', 'Red — tembak target sejauh 3 petak tanpa bergerak + Dorong semua musuh di garis 2 petak.'),
      tr('Hollow Purple — capture every enemy (not the King) on one diagonal up to 4 squares.', 'Hollow Purple — tangkap semua musuh (bukan Raja) di satu garis diagonal sejauh 4 petak.'),
    ],
    passive: tr('Infinity: the first capture aimed at Gojo is cancelled (6-turn cooldown).', 'Infinity: tangkapan pertama ke Gojo dibatalkan (cooldown 6 giliran).'),
  },
  {
    id: 'frieren', piece: 'b', name: 'Frieren', anime: "Frieren: Beyond Journey's End", role: 'shooter',
    movement: tr('Standard Bishop.', 'Standar Gajah.'),
    attacks: [
      tr('Zoltraak — capture the target: the beam strikes first, then Frieren moves in.', 'Zoltraak — tangkap target: sinar menghantam dulu, lalu Frieren pindah.'),
      tr('Defensive Magic — Frieren is immune to attacks for 3 turns.', 'Pertahanan Sihir — Frieren kebal serangan selama 3 giliran.'),
      tr('Earth-Shattering Spell — capture the target + 1 enemy in 3×3.', 'Sihir Peledak Bumi — tangkap target + 1 musuh di 3×3.'),
    ],
    passive: tr('Hidden Mana: the opponent sees Frieren as an ordinary Pawn until her first capture.', 'Mana Tersembunyi: lawan melihat Frieren sebagai Pion biasa sampai ia menangkap pertama kali.'),
  },
  {
    id: 'rukia', piece: 'b', name: 'Rukia Kuchiki', anime: 'Bleach', role: 'controller',
    movement: tr('Standard Bishop.', 'Standar Gajah.'),
    attacks: [
      tr('Sode no Shirayuki — capture the target.', 'Sode no Shirayuki — tangkap target.'),
      tr('Tsukishiro — seal the first enemy diagonally up to 3 squares in ice: Frozen 2 turns, without moving.', 'Tsukishiro — segel musuh pertama diagonal sampai 3 petak dalam es: Beku 2 giliran, tanpa bergerak.'),
      tr('Hakka no Togame — cut down the target; every enemy in 3×3 around it is Frozen 2 turns.', 'Hakka no Togame — tebas target; semua musuh di 3×3 sekitarnya Beku 2 giliran.'),
    ],
    passive: tr('Absolute Zero: an enemy next to Rukia that stays Frozen for 2 turns dies. Rukia is immune to Freeze.', 'Nol Mutlak: musuh di sebelah Rukia yang Beku selama 2 giliran mati. Rukia kebal Beku.'),
  },
  {
    id: 'megumin', piece: 'b', name: 'Megumin', anime: 'KonoSuba', role: 'shooter',
    movement: tr('Standard Bishop; may also step 1 square straight (no capture).', 'Standar Gajah; boleh juga 1 petak lurus (tanpa menangkap).'),
    attacks: [
      tr('Staff Strike — capture the target.', 'Pukulan Tongkat — tangkap target.'),
      tr('Run Away — for 2 turns, when attacked she flees to a random diagonal square (up to 3 away).', 'Kabur — selama 2 giliran, kalau diserang ia lari ke petak diagonal acak (maks 3 petak).'),
      tr('Explosion — every piece (allies too, not Kings) in a 3×3 anywhere on her diagonals dies; Megumin is Frozen 2 turns; usable every 5 turns.', 'Explosion — semua bidak (sekutu & musuh, bukan Raja) di 3×3 mana pun dalam diagonal mati; Megumin Beku 2 giliran; bisa dipakai tiap 5 giliran.'),
    ],
    passive: tr('One Explosion a Day: Explosion can only be used every 5 turns.', 'Satu Ledakan Sehari: Explosion hanya bisa dipakai tiap 5 giliran.'),
  },
  {
    id: 'itachi', piece: 'b', name: 'Itachi Uchiha', anime: 'Naruto', role: 'controller',
    movement: tr('Body Flicker: may also move 2 squares straight.', 'Shunshin: boleh juga 2 petak lurus.'),
    attacks: [
      tr('Great Fireball — Shoot diagonally 3 squares + Burn.', 'Katon Gōkakyū — Tembak diagonal 3 petak + Bakar.'),
      tr('Tsukuyomi (Illusion) — the target is Frozen 3 turns.', 'Tsukuyomi (Ilusi) — target Beku 3 giliran.'),
      tr('Amaterasu — the target + adjacent enemies are Burned; this Burn cannot be healed.', 'Amaterasu — target + musuh di sebelahnya Bakar; Bakar tidak bisa disembuhkan.'),
    ],
    passive: tr('Susanoo: survives 1 capture.', "Susano'o: bertahan dari 1 tangkapan."),
  },
  {
    id: 'kakashi', piece: 'b', name: 'Kakashi Hatake', anime: 'Naruto', role: 'attacker',
    movement: tr('Standard Bishop.', 'Standar Gajah.'),
    attacks: [
      tr('Raikiri — capture the target.', 'Raikiri — tangkap target.'),
      tr('Kamui — remove 1 enemy on a diagonal (sent to another dimension; it returns to its home square after 3 turns).', 'Kamui — hapus 1 musuh di diagonal (dikirim ke dimensi lain, kembali setelah 3 giliran di petak awalnya).'),
      tr('Copy — pick any enemy Bishop and borrow its skills for one use.', 'Peniru — pilih Gajah musuh mana pun, pinjam jurusnya untuk 1× pakai.'),
    ],
    passive: tr('Sharingan: survives the first attack, and that attacker can never hit him again.', 'Sharingan: selamat dari serangan pertama, dan penyerang itu tidak bisa mengenainya lagi.'),
  },
  {
    id: 'mustang', piece: 'b', name: 'Roy Mustang', anime: 'Fullmetal Alchemist', role: 'shooter',
    movement: tr('Standard Bishop.', 'Standar Gajah.'),
    attacks: [
      tr('Ignite — capture the target.', 'Nyala Api — tangkap target.'),
      tr('Wall of Fire — capture the target; 2 enemies next to it are Burned.', 'Dinding Api — tangkap target; 2 musuh di sebelahnya Bakar.'),
      tr('Purging Flame — every enemy in 3×3 around the target is Burned; the target is captured.', 'Api Penyucian — semua musuh di 3×3 sekitar target Bakar, target ditangkap.'),
    ],
    passive: tr('Rain: immune to Burn, but his flames fail half the time against water users (Tanjiro).', 'Hujan: kebal Bakar, tapi apinya gagal separuh waktu melawan pengguna air (Tanjiro).'),
  },
  {
    id: 'tatsumaki', piece: 'b', name: 'Tatsumaki', anime: 'One-Punch Man', role: 'controller',
    movement: tr('Levitation: may pass over pieces on her diagonals.', 'Melayang: boleh melewati bidak di jalur diagonal.'),
    attacks: [
      tr('Throw — Push the target 3 squares; if it hits a piece, both die (not Kings).', 'Lempar — Dorong target 3 petak; jika menabrak bidak, keduanya mati (bukan Raja).'),
      tr('Forced Pull — Pull 2 enemies next to Tatsumaki.', 'Tarik Paksa — Tarik 2 musuh ke sebelah Tatsumaki.'),
      tr('Telekinetic Storm — every enemy in 3×3 is Pushed 2 squares in a chosen direction.', 'Badai Telekinesis — semua musuh di 3×3 terDorong 2 petak ke arah pilihan.'),
    ],
    passive: tr('Psychic Barrier: immune to Shoot.', 'Perisai Psikis: kebal Tembak.'),
  },
  {
    id: 'kurapika', piece: 'b', name: 'Kurapika', anime: 'Hunter x Hunter', role: 'controller',
    movement: tr('Standard Bishop.', 'Standar Gajah.'),
    attacks: [
      tr('Twin Wooden Swords — capture the target.', 'Pedang Kayu Ganda — tangkap target.'),
      tr('Chain Jail — the target is Frozen until Kurapika moves again.', 'Chain Jail — target Beku sampai Kurapika bergerak lagi.'),
      tr('Judgment Chain — the target can never capture or use skills again and loses its passive (it can still move).', 'Judgment Chain — target tidak bisa menangkap dan memakai jurus selamanya, pasifnya hilang (masih bisa bergerak).'),
    ],
    passive: tr('Emperor Time: once every 6 turns, Kurapika may move like a Queen.', 'Emperor Time: 1× per 6 giliran, Kurapika boleh memakai gerak Ratu.'),
  },
  {
    id: 'robin', piece: 'b', name: 'Nico Robin', anime: 'One Piece', role: 'support',
    movement: tr('Standard Bishop.', 'Standar Gajah.'),
    attacks: [
      tr('Clutch — capture the target.', 'Clutch — tangkap target.'),
      tr('Mil Fleur — Freeze any 2 enemies within 4 squares.', 'Mil Fleur — Beku 2 musuh mana pun dalam 4 petak.'),
      tr('Gigantesco Mano — capture the target + Push every enemy in 3×3.', 'Gigantesco Mano — tangkap target + Dorong semua musuh di 3×3.'),
    ],
    passive: tr('Archaeologist: sees everything the enemy hides; immune to Mind Control and Illusion.', 'Arkeolog: melihat semua yang disembunyikan lawan; kebal Kendali Pikiran dan Ilusi.'),
  },
];

export const ROSTER_ROOKS: RosterHero[] = [
  {
    id: 'saitama', piece: 'r', name: 'Saitama', anime: 'One-Punch Man', role: 'attacker',
    movement: tr('Straight up to 4 squares; cannot be Pushed or Pulled.', 'Lurus maks 4 petak; tidak bisa diDorong atau diTarik.'),
    attacks: [
      tr('Normal Punch — capture the target.', 'Normal Punch — tangkap target.'),
      tr('Consecutive Normal Punches — capture the target + Push every adjacent enemy 2 squares.', 'Consecutive Normal Punches — tangkap target + Dorong semua musuh di sebelahnya 2 petak.'),
      tr('Serious Punch — Shoot straight with no limit; every enemy (not the King) on that line dies; 8-turn cooldown.', 'Serious Punch — Tembak lurus tanpa batas; semua musuh (bukan Raja) di garis itu mati; cooldown 8 giliran.'),
    ],
    passive: tr('Bored: never captures Pawns (too weak, he ignores them); immune to Push and Pull.', 'Bosan: tidak pernah menangkap Pion (terlalu lemah, diabaikan); kebal Dorong dan Tarik.'),
  },
  {
    id: 'goku', piece: 'r', name: 'Son Goku', anime: 'Dragon Ball', role: 'attacker',
    movement: tr('Instant Transmission: once every 5 turns may teleport next to any ally.', 'Instant Transmission: 1× per 5 giliran boleh teleport ke sebelah sekutu mana pun.'),
    attacks: [
      tr('Ki Blast — Shoot straight 3 squares.', 'Ki Blast — Tembak lurus 3 petak.'),
      tr('Kamehameha — Shoot straight 5 squares, piercing 1 piece.', 'Kamehameha — Tembak lurus 5 petak, tembus 1 bidak.'),
      tr('Spirit Bomb — needs 2 turns of charging; then every enemy in a 3×3 anywhere within 6 squares dies.', 'Spirit Bomb — butuh 2 giliran persiapan; lalu semua musuh di 3×3 mana pun dalam 6 petak mati.'),
    ],
    passive: tr('Saiyan: survives 1 attack.', 'Saiya: selamat dari 1 serangan.'),
  },
  {
    id: 'eren', piece: 'r', name: 'Eren Yeager', anime: 'Attack on Titan', role: 'defender',
    movement: tr('Straight up to 4 squares.', 'Lurus maks 4 petak.'),
    attacks: [
      tr('Survey Corps — capture the target.', 'Survey Corps — tangkap target.'),
      tr('Boulder Smash — capture the target; enemies around it are pushed back 1 square; adjacent allies get a Shield.', 'Hantaman Batu — tangkap target; musuh di sekitarnya terpental 1 petak; sekutu di sebelahnya dapat Perisai.'),
      tr('Rumbling — every enemy on a straight line of 4 squares is trampled (dies, not the King); Eren is Frozen 2 turns.', 'Rumbling — semua musuh dalam garis lurus 4 petak terinjak (mati, bukan Raja); Eren Beku 2 giliran.'),
    ],
    passive: tr('Titan Regeneration: survives 1 capture every 6 turns.', 'Regenerasi Titan: bertahan dari 1 tangkapan tiap 6 giliran.'),
  },
  {
    id: 'vegeta', piece: 'r', name: 'Vegeta', anime: 'Dragon Ball', role: 'shooter',
    movement: tr('Straight up to 4 squares.', 'Lurus maks 4 petak.'),
    attacks: [
      tr('Galick Gun — Shoot straight 4 squares.', 'Galick Gun — Tembak lurus 4 petak.'),
      tr('Big Bang Attack — capture the target + 1 enemy in 3×3.', 'Big Bang Attack — tangkap target + 1 musuh di 3×3.'),
      tr('Final Flash — Shoot straight with no limit, piercing 2 pieces (not the King); Vegeta is Frozen 1 turn.', 'Final Flash — Tembak lurus tanpa batas, tembus 2 bidak (bukan Raja); Vegeta Beku 1 giliran.'),
    ],
    passive: tr('Saiyan Pride: when allied Goku captures, Vegeta gets a free step.', 'Harga Diri Saiyan: jika Goku sekutu menangkap, Vegeta dapat 1 langkah gratis.'),
  },
  {
    id: 'allmight', piece: 'r', name: 'All Might', anime: 'My Hero Academia', role: 'defender',
    movement: tr('Straight up to 4 squares; may move next to a threatened ally.', 'Lurus maks 4 petak; boleh ke sebelah sekutu yang terancam.'),
    attacks: [
      tr('Texas Smash — capture the target.', 'Texas Smash — tangkap target.'),
      tr('Detroit Smash — capture the target + Push every enemy behind it.', 'Detroit Smash — tangkap target + Dorong semua musuh di belakangnya.'),
      tr('United States of Smash — capture the target + 2 enemies (not the King) in 3×3; afterward All Might becomes a plain Rook (no attacks).', 'United States of Smash — tangkap target + 2 musuh (bukan Raja) di 3×3; setelahnya All Might jadi Benteng biasa (tanpa jurus).'),
    ],
    passive: tr('Symbol of Peace: allies next to All Might are immune to Freeze.', 'Simbol Perdamaian: sekutu di sebelah All Might kebal Beku.'),
  },
  {
    id: 'whitebeard', piece: 'r', name: 'Whitebeard', anime: 'One Piece', role: 'attacker',
    movement: tr('Straight up to 3 squares (slow but strong).', 'Lurus maks 3 petak (lambat tapi kuat).'),
    attacks: [
      tr('Quake — capture the target.', 'Gempa — tangkap target.'),
      tr('Air Crack — Shoot straight 5 squares; every enemy next to the target is Pushed 1 square.', 'Retakan Udara — Tembak lurus 5 petak; semua musuh di sebelah target terDorong 1 petak.'),
      tr('Great Quake — every piece (enemy & ally, not Kings) on any straight line of 4 squares is Pushed to the edge of the board.', 'Gempa Besar — semua bidak (sekutu & musuh, bukan Raja) dalam garis lurus mana pun 4 petak terDorong ke ujung papan.'),
    ],
    passive: tr('Father: if an ally dies next to him, Whitebeard cannot die for 2 turns.', 'Ayah: jika sekutu mati di sebelahnya, Whitebeard tidak bisa mati selama 2 giliran.'),
  },
  {
    id: 'kenpachi', piece: 'r', name: 'Kenpachi Zaraki', anime: 'Bleach', role: 'attacker',
    movement: tr('Straight up to 4 squares; can never move backward.', 'Lurus maks 4 petak; tidak bisa mundur.'),
    attacks: [
      tr('Wild Swing — capture the target.', 'Wild Swing — tangkap target.'),
      tr('Full Kendo — capture the target + 1 adjacent enemy.', 'Kendo Penuh — tangkap target + 1 musuh di sebelahnya.'),
      tr('Nozarashi — Shoot straight 5 squares, piercing every piece (not the King).', 'Nozarashi — Tembak lurus 5 petak, tembus semua bidak (bukan Raja).'),
    ],
    passive: tr('Eyepatch: Attack 2 is locked until he survives an attack (he survives once).', 'Penutup Mata: Serangan 2 terkunci sampai ia selamat dari serangan (selamat 1×).'),
  },
  {
    id: 'escanor', piece: 'r', name: 'Escanor', anime: 'The Seven Deadly Sins', role: 'attacker',
    movement: tr('Day/Night: up to 4 squares on odd turns; 1 square on even turns.', 'Siang/Malam: giliran ganjil maks 4 petak; giliran genap 1 petak.'),
    attacks: [
      tr('Sunshine — capture the target.', 'Sunshine — tangkap target.'),
      tr('Cruel Sun — Shoot straight 4 squares + Burn.', 'Cruel Sun — Tembak lurus 4 petak + Bakar.'),
      tr('The One — odd turns only: capture every enemy (not the King) on a straight line of 3 squares.', 'The One — giliran ganjil saja: tangkap semua musuh (bukan Raja) di garis lurus 3 petak.'),
    ],
    passive: tr('Who Decided That?: immune to Mind Control.', 'Siapa yang Memutuskan?: kebal Kontrol Pikiran.'),
  },
  {
    id: 'reiner', piece: 'r', name: 'Reiner Braun', anime: 'Attack on Titan', role: 'defender',
    movement: tr('Straight up to 3 squares; may ram (Push) pieces in his path.', 'Lurus maks 3 petak; boleh menabrak (Dorong) bidak di jalur.'),
    attacks: [
      tr('Vertical Maneuver — capture the target + Push 1 enemy behind it.', 'Vertical Maneuver — tangkap target + Dorong 1 musuh di belakangnya.'),
      tr('Armor — Reiner gets a Shield for 2 turns.', 'Armor — Reiner dapat Perisai 2 giliran.'),
      tr('Shoulder Charge — capture every enemy on a straight 3-square path.', 'Shoulder Charge — tangkap semua musuh di jalur lurus 3 petak.'),
    ],
    passive: tr('Armored: cannot be captured by Pawns.', 'Lapis Baja: tidak bisa ditangkap Pion.'),
  },
  {
    id: 'guy', piece: 'r', name: 'Might Guy', anime: 'Naruto', role: 'attacker',
    movement: tr('Straight up to 4 squares.', 'Lurus maks 4 petak.'),
    attacks: [
      tr('Dynamic Entry — capture the target.', 'Dynamic Entry — tangkap target.'),
      tr('Daytime Tiger — Shoot straight 3 squares, piercing 1 piece.', 'Hirudora — Tembak lurus 3 petak, tembus 1 bidak.'),
      tr('Night Guy (Eighth Gate) — capture every enemy (not the King) on a straight line of 5 squares; Guy is crippled afterward (can move, can never attack again).', 'Night Guy (Gerbang Kedelapan) — tangkap semua musuh (bukan Raja) di garis lurus 5 petak; sesudahnya Guy cacat (masih bisa bergerak, tidak bisa menyerang lagi).'),
    ],
    passive: tr('Lee\'s Teacher: allied Rock Lee (not yet evolved) within 2 squares gets +1 forward square.', 'Guru Lee: Rock Lee sekutu (belum evolusi) dalam 2 petak mendapat +1 petak maju.'),
  },
];

export const ROSTER_QUEENS: RosterHero[] = [
  {
    id: 'sasuke', piece: 'q', name: 'Sasuke Uchiha', anime: 'Naruto', role: 'attacker',
    movement: tr('Amenotejikara: once every 4 turns may swap places with any piece within 3 squares.', 'Amenotejikara: 1× per 4 giliran boleh tukar posisi dengan bidak mana pun dalam 3 petak.'),
    attacks: [
      tr('Chidori — capture the target.', 'Chidori — tangkap target.'),
      tr('Amaterasu — Shoot 3 squares + the adjacent target is Burned.', 'Amaterasu — Tembak 3 petak + target sebelah Bakar.'),
      tr('Kirin — every enemy (not the King) on a straight line of 4 squares dies; needs 1 turn of preparation.', 'Kirin — semua musuh (bukan Raja) di garis lurus 4 petak mati; butuh 1 giliran persiapan.'),
    ],
    passive: tr('Sharingan: Evade once every 6 turns.', 'Sharingan: Mengelak 1× tiap 6 giliran.'),
  },
  {
    id: 'subaru', piece: 'q', name: 'Natsuki Subaru', anime: 'Re:Zero', role: 'support',
    movement: tr('Standard Queen (any direction, up to 3 squares).', 'Standar Ratu (segala arah, maks 3 petak).'),
    attacks: [
      tr('Guts — capture the target (no effect).', 'Guts — tangkap target (tanpa efek).'),
      tr('Whip Pull — whip an enemy up to 3 squares away and drag it in front of Subaru.', 'Cambuk Tarik — cambuk musuh sejauh 3 petak dan seret ke depan Subaru.'),
      tr('Shamak — black fog: enemies in the 5×5 around Subaru are Confused for 2 turns.', 'Shamak — kabut hitam: musuh di 5×5 sekitar Subaru Bingung 2 giliran.'),
    ],
    passive: tr('Return by Death: when Subaru is killed, the board goes back to just before the move that killed him. The opponent must choose a different move (the killing move is banned that turn). No limit on how often; energy already spent does not come back.', 'Return by Death: saat Subaru dibunuh, papan kembali ke kondisi tepat sebelum langkah yang membunuhnya. Lawan wajib memilih langkah lain (langkah pembunuh dilarang di giliran itu). Berlaku selamanya, tanpa batas; energi yang sudah dipakai tidak kembali.'),
  },
  {
    id: 'luffy', piece: 'q', name: 'Monkey D. Luffy', anime: 'One Piece', role: 'attacker',
    movement: tr('Rubber: may stretch up to 5 squares straight (only to capture).', 'Karet: boleh melar sampai 5 petak lurus (hanya untuk menangkap).'),
    attacks: [
      tr('Gum-Gum Red Hawk — Shoot straight 3 squares; enemies next to the target catch fire.', 'Gomu Gomu no Red Hawk — Tembak lurus 3 petak; musuh di sebelah target terbakar.'),
      tr('Gear Second — capture the target, then move 2 more squares.', 'Gear Second — tangkap target lalu gerak lagi 2 petak.'),
      tr('Gear 4: Kong Gun — capture the target + 2 enemies (not the King) in 3×3.', 'Gear 4: Kong Gun — tangkap target + 2 musuh (bukan Raja) di 3×3.'),
    ],
    passive: tr('Rubber Body: immune to straight Shots (lightning/bullets).', 'Tubuh Karet: kebal Tembak lurus (petir/peluru).'),
  },
  {
    id: 'sukuna', piece: 'q', name: 'Ryomen Sukuna', anime: 'Jujutsu Kaisen', role: 'attacker',
    movement: tr('Standard Queen.', 'Standar Ratu.'),
    attacks: [
      tr('Dismantle — Shoot straight 4 squares.', 'Dismantle — Tembak lurus 4 petak.'),
      tr('Cleave — capture the target + 1 adjacent enemy.', 'Cleave — tangkap target + 1 musuh di sebelahnya.'),
      tr('Malevolent Shrine (Domain) — every enemy (not the King) in the 5×5 around Sukuna dies; 12-turn cooldown.', 'Malevolent Shrine (Domain) — semua musuh (bukan Raja) di 5×5 sekitar Sukuna mati; cooldown 12 giliran.'),
    ],
    passive: tr('King of Curses: immune to Burn and Freeze.', 'Raja Kutukan: kebal Bakar dan Beku.'),
  },
  {
    id: 'madara', piece: 'q', name: 'Madara Uchiha', anime: 'Naruto', role: 'controller',
    movement: tr('Standard Queen.', 'Standar Ratu.'),
    attacks: [
      tr('Limbo — the shadow punches the target, then Madara moves to its square.', 'Limbo Hengoku — bayangan memukul target, lalu Madara pindah ke petaknya.'),
      tr('Susanoo — kill 1 enemy up to 3 squares away without moving; enemies around it step back 1 square.', "Susano'o — bunuh 1 musuh sejauh 3 petak tanpa bergerak; musuh di sekitarnya mundur 1 petak."),
      tr('Heavenly Meteor — every piece (not Kings) in a 3×3 anywhere on the board dies; 12-turn cooldown.', 'Tengai Shinsei — meteor: semua bidak (bukan Raja) di 3×3 mana pun di papan mati; cooldown 12 giliran.'),
    ],
    passive: tr('Rinnegan: immune to Illusion; once per match absorbs 1 Shot (cancelled).', 'Rinnegan: kebal Ilusi; 1× per pertandingan serap 1 Tembak (dibatalkan).'),
  },
  {
    id: 'meliodas', piece: 'q', name: 'Meliodas', anime: 'The Seven Deadly Sins', role: 'defender',
    movement: tr('Standard Queen.', 'Standar Ratu.'),
    attacks: [
      tr('Sword Art — capture the target.', 'Sword Art — tangkap target.'),
      tr('Full Counter — for 3 turns, any attack on Meliodas bounces back and kills the attacker (a King only has its attack cancelled).', 'Full Counter — selama 3 giliran, serangan apa pun ke Meliodas memantul membunuh penyerangnya (Raja hanya dibatalkan serangannya).'),
      tr('Assault Mode — capture the target + 2 enemies (not the King) in 3×3.', 'Mode Assault — tangkap target + 2 musuh (bukan Raja) di 3×3.'),
    ],
    passive: tr('Demon: survives 1 capture.', 'Iblis: bertahan dari 1 tangkapan.'),
  },
  {
    id: 'anos', piece: 'q', name: 'Anos Voldigoad', anime: 'The Misfit of Demon King Academy', role: 'controller',
    movement: tr('Standard Queen.', 'Standar Ratu.'),
    attacks: [
      tr('Jio Graze — Shoot straight 4 squares.', 'Jio Graze — Tembak lurus 4 petak.'),
      tr('Resurrection — choose 1 fallen ally (not Queen/King) and revive it near its home square.', 'Iris Kebangkitan — pilih 1 sekutu gugur (bukan Ratu/Raja) untuk dihidupkan di dekat petak awalnya.'),
      tr('Venuzdonoa — remove 1 enemy Passive or 1 enemy (not the King) from the board; 10-turn cooldown.', 'Venuzdonoa — hapus 1 Pasif musuh atau 1 musuh (bukan Raja) dari papan; cooldown 10 giliran.'),
    ],
    passive: tr('Death Destruction: if Anos dies, he returns on his home square after 4 turns (once).', 'Penghancuran Kematian: jika Anos mati, ia bangkit di petak awal setelah 4 giliran (1×).'),
  },
  {
    id: 'makima', piece: 'q', name: 'Makima', anime: 'Chainsaw Man', role: 'controller',
    movement: tr('Standard Queen.', 'Standar Ratu.'),
    attacks: [
      tr('Bang — Shoot any enemy within 4 squares (line of sight).', 'Bang — Tembak musuh mana pun dalam 4 petak (garis pandang).'),
      tr('Control — 1 enemy (not the King) within 3 squares makes 1 move of your choice.', 'Kendali — 1 musuh (bukan Raja) dalam 3 petak bergerak sesuai perintahmu 1 langkah.'),
      tr('Contract — 1 adjacent enemy joins your side permanently (not a Queen/King); 10-turn cooldown.', 'Kontrak — 1 musuh di sebelahnya pindah ke pihakmu permanen (bukan Ratu/Raja); cooldown 10 giliran.'),
    ],
    passive: tr('Government Contract: damage is redirected — the first capture aimed at Makima kills 1 allied Pawn instead.', 'Kontrak Pemerintah: kerusakan dialihkan — tangkapan pertama ke Makima membunuh 1 Pion sekutu sebagai gantinya.'),
  },
  {
    id: 'erza', piece: 'q', name: 'Erza Scarlet', anime: 'Fairy Tail', role: 'defender',
    movement: tr('Requip: each turn choose — Queen move up to 3, or Knight move.', 'Requip: tiap giliran pilih — gerak Ratu maks 3, atau gerak Kuda.'),
    attacks: [
      tr('Sword — an ordinary slash: capture by moving.', 'Sword — tebasan biasa: tangkap sambil bergerak.'),
      tr("Heaven's Wheel Armor — Shoot 2 targets within 3 squares.", 'Armor Surgawi — Tembak 2 target dalam 3 petak.'),
      tr('Nakagami Armor — capture the target + every enemy on the 3 squares behind it.', 'Armor Nakagami — tangkap target + semua musuh di garis 3 petak di belakangnya.'),
    ],
    passive: tr('Adamantine Armor: every 5 turns, automatically shields herself or an adjacent ally.', 'Zirah Adamantin: tiap 5 giliran, otomatis memberi Perisai ke dirinya atau sekutu di sebelahnya.'),
  },
  {
    id: 'gilgamesh', piece: 'q', name: 'Gilgamesh', anime: 'Fate/stay night', role: 'shooter',
    movement: tr('Standard Queen.', 'Standar Ratu.'),
    attacks: [
      tr('Gate of Babylon — Shoot 2 targets within 4 squares.', 'Gate of Babylon — Tembak 2 target dalam 4 petak.'),
      tr('Enkidu — 1 enemy is Frozen 3 turns (chains).', 'Enkidu — 1 musuh Beku 3 giliran (rantai).'),
      tr('Enuma Elish — Shoot a straight line with no limit, piercing every piece (not Kings); 12-turn cooldown.', 'Enuma Elish — Tembak garis lurus tanpa batas, tembus semua bidak (bukan Raja); cooldown 12 giliran.'),
    ],
    passive: tr('King of Heroes: immune to Mind Control.', 'Raja Para Pahlawan: kebal Kontrol Pikiran.'),
  },
];

export const ROSTER_KINGS: RosterKing[] = [
  {
    id: 'lelouch', piece: 'k', name: 'Lelouch Lamperouge', anime: 'Code Geass', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: 'Geass: Absolute Obedience',
      effect: tr('Pick any 1 enemy piece (not the King) anywhere on the board: you move that piece 1 step by its own rules (it may capture its own side).', 'Pilih 1 bidak musuh mana pun (bukan Raja) di seluruh papan: kamu menggerakkan bidak itu 1 langkah sesuai aturan geraknya (boleh menangkap bidak lawan sendiri).'),
      trigger: tr('From turn 6, then every 6 turns.', 'Mulai giliran ke-6, lalu tiap 6 giliran.'),
      limit: tr('Each piece can be hit by Geass only once per match. Fails on pieces immune to Mind Control.', 'Satu bidak hanya bisa kena Geass 1× seumur pertandingan. Gagal pada bidak kebal Kontrol Pikiran.'),
    },
    passive: tr('Strategist: once per match, tap Lelouch again: the next ally that moves may move once more (no capture).', 'Ahli Strategi: 1× per pertandingan, ketuk Lelouch lagi: sekutu yang bergerak berikutnya boleh gerak sekali lagi (tanpa menangkap).'),
  },
  {
    id: 'edward', piece: 'k', name: 'Edward Elric', anime: 'Fullmetal Alchemist', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: tr('Alchemic Transmutation', 'Transmutasi Alkimia'),
      effect: tr('Turn 1 empty square within 3 squares into a Wall for 3 turns (cannot be crossed or occupied, except by jumping pieces).', 'Ubah 1 petak kosong dalam 3 petak menjadi Tembok selama 3 giliran (tidak bisa dilewati/ditempati, kecuali bidak yang melompat).'),
      trigger: tr('Every 4 turns (from turn 4).', 'Tiap 4 giliran (mulai giliran ke-4).'),
      limit: tr('A Wall may not fully trap the enemy King (at least 1 free square).', 'Tembok tidak boleh mengurung Raja lawan sepenuhnya (minimal 1 petak bebas).'),
    },
    passive: tr('Equivalent Exchange: once per match, tap Edward then an allied Pawn: sacrifice it to revive an allied non-Pawn on its home square.', 'Pertukaran Setara: 1× per pertandingan, ketuk Edward lalu Pion sekutu: Pion dikorbankan untuk menghidupkan 1 sekutu non-Pion di petak asalnya.'),
  },
  {
    id: 'yumeko', piece: 'k', name: 'Yumeko Jabami', anime: 'Kakegurui', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: tr('Reckless Gamble', 'Gacha Taruhan Gila'),
      effect: tr('Pick a fallen allied Pawn and an empty Pawn starting square, then roll a die (1–6). 4–6: it revives there. 2–3: nothing happens. 1: you lose the bet and skip your next turn.', 'Pilih Pion sekutu yang gugur dan petak awal Pion yang kosong, lalu lempar dadu (1–6). 4–6: Pion itu hidup di sana. 2–3: tidak terjadi apa-apa. 1: kalah taruhan, kehilangan giliran berikutnya.'),
      trigger: tr('After your first 5 turns, then every 5 turns.', 'Setelah 5 giliran pertama, lalu tiap 5 giliran.'),
      limit: tr('A revived Pawn comes back in its base form (no evolution) and starts again at Attack 1.', 'Pion yang dihidupkan kembali dalam wujud dasar (tanpa evolusi), Serangan mulai dari 1.'),
    },
    passive: tr('Compulsive: on a 6 you may roll again (once).', 'Kompulsif: jika dadu 6, boleh lempar lagi (maks 1×).'),
  },
  {
    id: 'johan', piece: 'k', name: 'Johan Liebert', anime: 'Monster', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: tr('The Nameless Monster', 'Monster Tanpa Nama'),
      effect: tr('Suicide Whisper: pick 1 enemy piece (not the King, not an evolved piece) — it removes itself from the board.', 'Bisikan Bunuh Diri: pilih 1 bidak musuh (bukan Raja, bukan hasil evolusi) — bidak itu disingkirkan dari papan.'),
      trigger: tr('Every 10 turns (turn 10, 20, 30, …).', 'Tiap 10 giliran (giliran ke-10, 20, 30, …).'),
      limit: tr('Cannot be used while Johan is under threat of capture. Fails on pieces immune to Mind Control.', 'Tidak bisa dipakai saat Johan sedang terancam ditangkap. Gagal pada bidak kebal Kontrol Pikiran.'),
    },
    passive: tr('Whisper: enemies next to Johan cannot use Attack 3.', 'Bisikan: musuh di sebelah Johan tidak bisa memakai Serangan 3.'),
  },
  {
    id: 'light', piece: 'k', name: 'Light Yagami', anime: 'Death Note', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: 'Death Note',
      effect: tr("Secretly write down 1 enemy piece (not the King). It dies at the end of the opponent's 2nd turn after that, unless the opponent correctly guesses which piece was written (one guess).", 'Tulis rahasia 1 bidak musuh (bukan Raja) di kertas. Bidak itu mati di akhir giliran lawan ke-2 berikutnya, kecuali lawan menebak bidak yang ditulis dengan benar (1× tebakan).'),
      trigger: tr('From turn 8, then every 8 turns.', 'Mulai giliran ke-8, lalu tiap 8 giliran.'),
      limit: tr('If the opponent guesses right, the Death Note is locked for 8 extra turns (L is investigating).', 'Jika lawan menebak benar, Death Note terkunci 8 giliran tambahan (L menyelidiki).'),
    },
    passive: tr('Perfect Mask: the opponent is only told “a name has been written”, not which one.', "Topeng Sempurna: lawan tidak diberi tahu saat Death Note dipakai; hanya diumumkan 'nama telah ditulis'."),
  },
  {
    id: 'aizen', piece: 'k', name: 'Sōsuke Aizen', anime: 'Bleach', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: 'Kyōka Suigetsu',
      effect: tr('Perfect Hypnosis: swap the positions of any 2 enemy pieces (not the King) on the board.', 'Hipnosis Sempurna: tukar posisi 2 bidak musuh (bukan Raja) mana pun di papan.'),
      trigger: tr('Every 7 turns (from turn 7).', 'Tiap 7 giliran (mulai giliran ke-7).'),
      limit: tr('No effect on pieces immune to Illusion (Tanjiro, Anya, Hinata, Madara).', 'Tidak berpengaruh pada bidak kebal Ilusi (Tanjiro, Anya, Hinata, Madara).'),
    },
    passive: tr('Illusion: once per match, when Aizen is about to be captured, the capture is redirected to an adjacent ally (that ally dies).', 'Ilusi: 1× per pertandingan, saat Aizen akan ditangkap, tangkapan dialihkan ke sekutu di sebelahnya (sekutu itu yang mati).'),
  },
  {
    id: 'dio', piece: 'k', name: 'Dio Brando', anime: "JoJo's Bizarre Adventure", role: 'commander',
    movement: tr('1 square in any direction, or 2 squares straight.', '1 petak segala arah, atau 2 petak lurus.'),
    ability: {
      name: 'The World (ZA WARUDO)',
      effect: tr('Stop time: you take 2 turns in a row (with different pieces). The second move may not capture the King.', 'Hentikan waktu: kamu melakukan 2 giliran berturut-turut (bidak berbeda). Langkah kedua tidak boleh menangkap Raja.'),
      trigger: tr('Every 10 turns (from turn 10).', 'Tiap 10 giliran (mulai giliran ke-10).'),
      limit: tr('While time is stopped, no other King Ability can be used.', 'Selama waktu berhenti, Kemampuan Raja lain tidak bisa dipakai.'),
    },
    passive: tr('Vampire: immune to Freeze; but if Burned, Dio cannot move for 2 turns (weak to sunlight).', 'Vampir: kebal Beku; tetapi jika terkena Bakar, Dio tidak bisa bergerak 2 giliran (lemah matahari).'),
  },
  {
    id: 'ainz', piece: 'k', name: 'Ainz Ooal Gown', anime: 'Overlord', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: 'Summon Undead',
      effect: tr('Summon 1 Death Knight (a neutral piece you control; moves 1 square in any direction and can capture) on an empty square next to Ainz.', 'Panggil 1 Death Knight (bidak netral milikmu, gerak 1 petak segala arah, bisa menangkap) di petak kosong sebelah Ainz.'),
      trigger: tr('Every 8 turns (from turn 6). At most 1 Death Knight on the board.', 'Tiap 8 giliran (mulai giliran ke-6). Maks 1 Death Knight di papan.'),
      limit: tr('The Death Knight crumbles after 6 turns or when captured; it cannot evolve.', 'Death Knight hancur setelah 6 giliran atau bila ditangkap; tidak bisa berevolusi.'),
    },
    passive: tr('Aura of Despair: enemy Pawns cannot step onto squares next to Ainz.', 'Aura Keputusasaan: Pion musuh tidak bisa masuk ke petak di sebelah Ainz.'),
  },
  {
    id: 'rimuru', piece: 'k', name: 'Rimuru Tempest', anime: 'That Time I Got Reincarnated as a Slime', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: 'Predator',
      effect: tr('Pick a fallen enemy piece; 1 ally copies its Attacks and Passive permanently.', 'Pilih bidak musuh yang sudah mati; 1 sekutu menyalin Serangan dan Pasifnya secara permanen.'),
      trigger: tr('Every 6 turns (from turn 6).', 'Tiap 6 giliran (mulai giliran ke-6).'),
      limit: tr('Kings cannot be copied or receive a copy. A piece may hold 1 copy.', 'Raja tidak bisa disalin atau menerima salinan. Satu bidak maks 1 salinan.'),
    },
    passive: tr('Great Sage: once per match, tap Rimuru again before moving; after that move you may undo it (tap Rimuru) or keep it (Skip).', 'Great Sage: 1× per pertandingan, ketuk Rimuru lagi sebelum melangkah; sesudah langkah itu boleh dibatalkan (ketuk Rimuru) atau dipertahankan (Lewati).'),
  },
  {
    id: 'ayanokoji', piece: 'k', name: 'Kiyotaka Ayanokōji', anime: 'Classroom of the Elite', role: 'commander',
    movement: tr('1 square in any direction.', '1 petak segala arah.'),
    ability: {
      name: tr('Perfect Plan', 'Rencana Sempurna'),
      effect: tr('Move 1 ally (not the King) to any empty square within 3 squares of it, without capturing.', 'Pindahkan 1 sekutu (bukan Raja) ke petak kosong mana pun dalam 3 petak dari posisinya, tanpa menangkap.'),
      trigger: tr('Every 5 turns (from turn 5).', 'Tiap 5 giliran (mulai giliran ke-5).'),
      limit: tr('The moved piece may not capture that turn.', 'Bidak yang dipindahkan tidak boleh menangkap di giliran itu.'),
    },
    passive: tr("Expressionless: the cooldown of Ayanokōji's ability is hidden from the opponent.", 'Wajah Tanpa Emosi: cooldown kemampuan Ayanokōji disembunyikan dari lawan.'),
  },
];

/** Semua karakter roster per jenis bidak. */
export const ROSTER = {
  p: ROSTER_PAWNS,
  n: ROSTER_KNIGHTS,
  b: ROSTER_BISHOPS,
  r: ROSTER_ROOKS,
  q: ROSTER_QUEENS,
  k: ROSTER_KINGS,
} as const satisfies Record<PieceType, readonly (RosterHero | RosterKing)[]>;

// ----- Pilihan karakter roster per bidak -----
// Roster baru mengganti nama dan gambar. Aturan (gerak, jurus, energi) tetap dari characterOf;
// Ratu roster memakai salah satu dari tiga jurus Ratu bawaan lewat QUEEN_SKILL.

/** Satu karakter roster per jenis bidak. */
export type Picks = Record<PieceType, string>;

export const isHero = (id: string): id is Hero => Object.hasOwn(HEROES, id);

export const QUEEN_SKILL: Record<string, Hero> = {
  sasuke: 'penyihir', madara: 'penyihir', makima: 'penyihir', gilgamesh: 'penyihir',
  luffy: 'bangkit', sukuna: 'bangkit', meliodas: 'bangkit', anos: 'bangkit', erza: 'bangkit',
  subaru: 'waktu',
};

/** Jurus Ratu yang dipakai engine untuk pilihan Ratu ini. */
export const heroOf = (queen: string): Hero => (isHero(queen) ? queen : (QUEEN_SKILL[queen] ?? 'penyihir'));

/** Benar kalau id roster boleh dipilih untuk jenis bidak itu. */
export const canPick = (type: PieceType, id: string) => ROSTER[type].some((c) => c.id === id);

/** Karakter anime yang tampil untuk bidak tanpa pilihan (mis. lawan online). */
export const STAND_IN: Record<Exclude<PieceType, 'q'>, string> = { p: 'naruto', n: 'levi', b: 'gojo', r: 'saitama', k: 'lelouch' };
export const QUEEN_STAND_IN: Record<Hero, string> = { penyihir: 'sasuke', bangkit: 'luffy', waktu: 'subaru' };

export interface Shown {
  /** Nama file gambar di src/assets/characters/. */
  image: string;
  name: string;
  anime: string;
}

/**
 * Siapa yang tampil untuk bidak berkarakter `id`. Pion roster yang sudah berevolusi tampil sebagai wujud evolusinya.
 * Bidak tanpa karakter roster (lawan online, Ratu dengan id jurus) tampil sebagai karakter pengganti.
 */
export function shownAs(type: PieceType, hero: Hero, id: string, evolved = false): Shown {
  if (id === 'deathknight') return { image: 'deathknight', name: 'Death Knight', anime: 'Overlord' };
  if (id === 'wall') return { image: '', name: tr('Wall', 'Tembok'), anime: 'Fullmetal Alchemist' };
  const pawn = evolved ? ROSTER_PAWNS.find((c) => c.id === id) : undefined;
  if (pawn) return { image: pawn.evolution.id, name: pawn.evolution.name, anime: pawn.anime };
  const c = (ROSTER[type] as readonly (RosterHero | RosterKing)[]).find((c) => c.id === id) ??
    (ROSTER[type] as readonly (RosterHero | RosterKing)[]).find((c) => c.id === (type === 'q' ? QUEEN_STAND_IN[hero] : STAND_IN[type]))!;
  return { image: c.id, name: c.name, anime: c.anime };
}

// ----- Susunan karakter per bidak -----

/** Karakter tiap bidak satu tim (id roster). Pion urut kolom a–h; Benteng a,h; Kuda b,g; Gajah c,f. */
export interface Lineup {
  p: string[];
  n: string[];
  b: string[];
  r: string[];
  q: string;
  k: string;
}

export type SlotType = 'p' | 'n' | 'b' | 'r';
export const SLOT_FILES: Record<SlotType, string> = { p: 'abcdefgh', r: 'ah', n: 'bg', b: 'cf' };

/** Karakter bidak yang mulai di petak `home`. */
export function heroAt(lineup: Lineup, type: PieceType, home: string): string {
  if (type === 'q' || type === 'k') return lineup[type];
  return lineup[type][SLOT_FILES[type].indexOf(home[0])] ?? '';
}

/** Susunan dengan satu karakter untuk semua bidak sejenis. */
export const lineupOf = (picks: Picks): Lineup => ({
  p: Array<string>(8).fill(picks.p),
  n: [picks.n, picks.n],
  b: [picks.b, picks.b],
  r: [picks.r, picks.r],
  q: picks.q,
  k: picks.k,
});

/** Susunan awal: tiap tim dengan pasangan yang saling memengaruhi (Gon–Killua, Deku–Bakugo, Asta–Yuno, Tanjiro–Nezuko). */
export const DEFAULT_LINEUPS: Record<'w' | 'b', Lineup> = {
  w: {
    p: ['naruto', 'hinata', 'sakura', 'gon', 'deku', 'bakugo', 'asta', 'yuno'],
    n: ['killua', 'levi'], b: ['gojo', 'kakashi'], r: ['saitama', 'allmight'], q: 'sasuke', k: 'lelouch',
  },
  b: {
    p: ['tanjiro', 'nezuko', 'zenitsu', 'inosuke', 'rem', 'denji', 'yuji', 'megumi'],
    n: ['zoro', 'mikasa'], b: ['frieren', 'itachi'], r: ['goku', 'eren'], q: 'luffy', k: 'edward',
  },
};

const SLOT_COUNT: Record<SlotType, number> = { p: 8, n: 2, b: 2, r: 2 };

/** Susunan dari masukan yang tidak tepercaya: pilihan yang tidak dikenal diganti bawaan. */
export function lineupFrom(saved: unknown, fallback: Lineup): Lineup {
  const given = (saved ?? {}) as Record<string, unknown>;
  const one = (type: 'q' | 'k') => (typeof given[type] === 'string' && canPick(type, given[type] as string) ? (given[type] as string) : fallback[type]);
  const many = (type: SlotType) => {
    const list = Array.isArray(given[type]) ? (given[type] as unknown[]) : [];
    return Array.from({ length: SLOT_COUNT[type] }, (_, i) =>
      typeof list[i] === 'string' && canPick(type, list[i] as string) ? (list[i] as string) : fallback[type][i],
    );
  };
  return { p: many('p'), n: many('n'), b: many('b'), r: many('r'), q: one('q'), k: one('k') };
}

/** Berapa karakter yang masih boleh dilarang per jenis: selalu tersisa cukup untuk mengisi satu tim tanpa kembar. */
export const banLimit = (type: PieceType) => ROSTER[type].length - (type === 'q' || type === 'k' ? 1 : SLOT_COUNT[type]);

/** Daftar larangan dari masukan yang tidak tepercaya: id asing, kembar, dan yang melewati batas dibuang. */
export function bansFrom(value: unknown): string[] {
  const given: unknown[] = Array.isArray(value) ? value : [];
  return (Object.keys(ROSTER) as PieceType[]).flatMap((type) =>
    [...new Set(given)].filter((id): id is string => typeof id === 'string' && canPick(type, id)).slice(0, banLimit(type)));
}

/** Susunan tanpa karakter terlarang: tiap karakter terlarang diganti satu karakter lain yang belum dipakai. */
export function withoutBans(lineup: Lineup, bans: readonly string[]): Lineup {
  const clean = (type: PieceType, ids: string[]) => {
    const swap = new Map<string, string>();
    for (const id of ids) {
      if (!bans.includes(id) || swap.has(id)) continue;
      const taken = [...ids, ...swap.values()];
      swap.set(id, ROSTER[type].find((c) => !bans.includes(c.id) && !taken.includes(c.id))!.id);
    }
    return ids.map((id) => swap.get(id) ?? id);
  };
  return { p: clean('p', lineup.p), n: clean('n', lineup.n), b: clean('b', lineup.b), r: clean('r', lineup.r), q: clean('q', [lineup.q])[0]!, k: clean('k', [lineup.k])[0]! };
}

/** Susunan acak untuk bot: tiap bidak sejenis diisi karakter yang berbeda dan tidak dilarang. */
export function randomLineup(bans: readonly string[] = [], random: () => number = Math.random): Lineup {
  const take = (type: PieceType, count: number) => {
    const pool: string[] = ROSTER[type].map((c) => c.id).filter((id) => !bans.includes(id));
    return Array.from({ length: count }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  };
  return { p: take('p', 8), n: take('n', 2), b: take('b', 2), r: take('r', 2), q: take('q', 1)[0]!, k: take('k', 1)[0]! };
}

/** Varian mode Custom: catur biasa (jurus 2, 3, dan pasif mati), satu karakter per jenis, atau bebas per bidak. */
export const VARIANTS = ['basic', 'role', 'free'] as const;
export type Variant = (typeof VARIANTS)[number];
export const variantFrom = (value: unknown): Variant => (VARIANTS as readonly unknown[]).includes(value) ? (value as Variant) : 'free';

/** Semua bidak sejenis memakai karakter bidak pertama jenisnya. */
export const uniformLineup = (l: Lineup): Lineup => ({
  p: l.p.map(() => l.p[0]!), n: l.n.map(() => l.n[0]!), b: l.b.map(() => l.b[0]!), r: l.r.map(() => l.r[0]!), q: l.q, k: l.k,
});
