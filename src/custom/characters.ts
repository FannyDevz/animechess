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
      tr('Water Surface Slash — capture the target.', 'Tebasan Permukaan Air — tangkap target.'),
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
      tr('Delaware Smash — Shoot the target 2 squares straight ahead.', 'Delaware Smash — Tembak target 2 petak lurus di depan tanpa pindah.'),
      tr('Manchester Smash — capture the target + Push 1 adjacent enemy.', 'Manchester Smash — tangkap target + Dorong 1 musuh di sebelahnya.'),
      tr('Detroit Smash — capture the target + the enemy behind it dies; Deku is Frozen 1 turn (injured).', 'Detroit Smash — tangkap target + musuh di belakangnya ikut mati; Deku Beku 1 giliran (tubuh cedera).'),
    ],
    passive: tr("Hero's Heart: once per match, may swap places with the adjacent allied King.", 'Jiwa Pahlawan: 1× per pertandingan, boleh bertukar tempat dengan Raja sekutu yang berada di sebelahnya.'),
    evolution: {
      id: 'deku_evo', name: 'Deku One For All 100%',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares; may jump over 1 piece (Blackwhip).', 'Seperti Ratu, maks 3 petak; boleh melompati 1 bidak (Blackwhip).'),
      attacks: [
        tr('Blackwhip — Pull 1 enemy within 3 squares next to Deku.', 'Blackwhip — Tarik 1 musuh dalam 3 petak ke sebelah Deku.'),
        tr('St. Louis Smash — Shoot a target 2 squares away.', 'St. Louis Smash — Tembak target berjarak 2.'),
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
      tr('Heh! — capture the target; the opponent must announce which piece they will move next turn.', 'Heh! — tangkap target; lawan wajib menyebut bidak yang akan ia gerakkan di giliran berikutnya.'),
      tr('Waku Waku! — capture the target; 1 ally next to Anya gets a free step at once.', 'Waku Waku! — tangkap target; 1 sekutu di sebelah Anya langsung dapat 1 langkah gratis.'),
    ],
    passive: tr('Telepathy: immune to Illusion; adjacent enemies cannot use surprise effects (Death Note, Kyōka Suigetsu) on her.', 'Telepati: kebal Ilusi; musuh di sebelah Anya tidak bisa memakai efek kejutan (Death Note, Kyōka Suigetsu) padanya.'),
    evolution: {
      id: 'anya_evo', name: tr('Anya & Bond (Precognition)', 'Anya & Bond (Prekognisi)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('1 square in any direction, or jump 2 squares straight.', '1 petak segala arah, atau lompat 2 petak lurus.'),
      attacks: [
        tr('Bond Pounce — capture a target 2 squares straight.', 'Bond Menerjang — tangkap target 2 petak lurus.'),
        tr('Prophecy — mark 1 empty square; an enemy that enters it next turn dies.', 'Ramalan — tandai 1 petak kosong; musuh yang masuk ke sana giliran berikutnya mati.'),
        tr('Stella Star — capture the target + give 1 ally a Shield.', 'Stella Star — tangkap target + beri Perisai ke 1 sekutu.'),
      ],
      passive: tr('Precognition: Evade twice per match.', 'Prekognisi: Mengelak 2× per pertandingan.'),
    },
  },
  {
    id: 'gon', piece: 'p', name: 'Gon Freecss', anime: 'Hunter x Hunter', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Jajanken: Rock — capture the target.', 'Jajanken: Batu (Gu) — tangkap target.'),
      tr('Jajanken: Scissors — Shoot the target 2 squares straight ahead.', 'Jajanken: Gunting (Chi) — Tembak target 2 petak lurus di depan.'),
      tr('Jajanken: Paper — capture the target + Push every adjacent enemy 1 square.', 'Jajanken: Kertas (Pa) — tangkap target + Dorong semua musuh di sebelahnya 1 petak.'),
    ],
    passive: tr('Wild Instinct: enemy Pawns cannot capture him diagonally (only from the front).', 'Insting Liar: tidak bisa ditangkap Pion musuh dari serong (hanya dari depan).'),
    evolution: {
      id: 'gon_evo', name: tr('Adult Gon (Nen Vow)', 'Gon Dewasa (Sumpah Nen)'),
      condition: tr('Reach the last rank. OR allied Killua dies.', 'Mencapai baris terakhir. ATAU Killua sekutu mati.'),
      movement: tr('Like a Rook with no range limit + 1 square diagonally.', 'Seperti Benteng tanpa batas jarak + 1 petak diagonal.'),
      attacks: [
        tr('Giant Rock — capture the target; every enemy (not the King) in 3×3 dies.', 'Gu Raksasa — tangkap target + semua musuh (bukan Raja) di 3×3 mati.'),
        tr('Same as 1.', 'Sama seperti 1.'),
        tr('Same as 1.', 'Sama seperti 1.'),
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
      tr('Manji Kick — capture the target + Push 1 adjacent enemy 2 squares.', 'Manji Kick — tangkap target + Dorong 1 musuh di sebelahnya 2 petak.'),
    ],
    passive: tr("Sukuna's Vessel: immune to poison/Burn.", 'Wadah Sukuna: kebal racun/Bakar.'),
    evolution: {
      id: 'yuji_evo', name: tr('Yuji Black Flash Awakening', 'Yuji Kebangkitan Black Flash'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Chained Black Flash — capture, then capture 1 more adjacent enemy.', 'Black Flash Beruntun — tangkap lalu boleh tangkap lagi 1 musuh di sebelahnya.'),
        tr('Shrine — Shoot diagonally 3 squares.', 'Shrine — Tembak diagonal 3 petak.'),
        tr("Yuji's Domain — every enemy in 3×3 around Yuji is Frozen 2 turns.", 'Domain Yuji — semua musuh di 3×3 sekitar Yuji Beku 2 giliran.'),
      ],
      passive: tr('Tough Soul: survives 1 capture and steps back 1 square (once).', 'Jiwa Tahan Banting: jika ditangkap, bertahan 1× dan mundur 1 petak (sekali).'),
    },
  },
  {
    id: 'ichigo', piece: 'p', name: 'Ichigo Kurosaki', anime: 'Bleach', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Zangetsu Slash — capture the target.', 'Tebasan Zangetsu — tangkap target.'),
      tr('Getsuga Tenshō — Shoot straight ahead 3 squares.', 'Getsuga Tenshō — Tembak lurus ke depan 3 petak.'),
      tr('Bankai Tensa Zangetsu — capture the target, then move 2 more squares straight.', 'Bankai Tensa Zangetsu — tangkap target lalu gerak lagi 2 petak lurus.'),
    ],
    passive: tr('Inner Hollow: if 2 allies die in a row, his next move may be 2 squares.', 'Hollow Dalam: jika 2 sekutu mati berurutan, langkah berikutnya Ichigo boleh 2 petak.'),
    evolution: {
      id: 'ichigo_evo', name: tr('Ichigo Hollow Form (Vasto Lorde)', 'Ichigo Mode Hollow (Vasto Lorde)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 4 squares.', 'Seperti Ratu, maks 4 petak.'),
      attacks: [
        tr('Cero — Shoot straight 5 squares.', 'Cero — Tembak lurus 5 petak.'),
        tr('Sonído — capture, then teleport to an empty square within 2.', 'Sonído — tangkap lalu teleport ke petak kosong dalam 2 petak.'),
        tr('Black Getsuga — capture every enemy (not the King) on a straight line of 3 squares.', 'Getsuga Hitam — tangkap semua musuh (bukan Raja) dalam garis lurus 3 petak.'),
      ],
      passive: tr('Wild Hollow: cannot receive Shields or ally effects.', 'Hollow Liar: tidak bisa diberi Perisai/efek sekutu.'),
    },
  },
  {
    id: 'asta', piece: 'p', name: 'Asta', anime: 'Black Clover', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Demon-Slayer Sword — capture the target.', 'Pedang Penebas Iblis — tangkap target.'),
      tr('Anti-Magic — capture the target + remove every effect (Shield/Freeze) in 3×3.', 'Anti-Sihir — tangkap target + hapus semua efek (Perisai/Beku) di 3×3.'),
      tr('Black Divider — capture the target + Shoot 1 square behind it.', 'Black Divider — tangkap target + Tembak 1 petak di belakangnya.'),
    ],
    passive: tr('No Magic: immune to Freeze and Mind Control.', 'Tanpa Sihir: kebal Beku dan Kontrol Pikiran.'),
    evolution: {
      id: 'asta_evo', name: tr('Black Asta (Devil Union)', 'Asta Union Iblis (Black Asta)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or 2 squares in any direction.', 'Seperti Kuda atau 2 petak ke segala arah.'),
      attacks: [
        tr('Black Meteorite — capture the target from above (jumping).', 'Black Meteorite — tangkap target dari atas (melompat).'),
        tr("Magic Nullifier — remove 1 enemy's Passive forever.", 'Pembatal Sihir — hapus Pasif 1 musuh selamanya.'),
        tr('Devil Union Slash — capture the target + 1 adjacent enemy.', 'Devil Union Slash — tangkap target + 1 musuh di sebelahnya.'),
      ],
      passive: tr('Total Anti-Magic: immune to every enemy effect (only dies by capture).', 'Anti-Sihir Total: kebal semua efek musuh (hanya bisa mati lewat tangkapan).'),
    },
  },
  {
    id: 'denji', piece: 'p', name: 'Denji', anime: 'Chainsaw Man', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Rev Rev — capture the target.', 'Rev Rev — tangkap target.'),
      tr('Chain Saw — capture the target, then Pull 1 enemy within 2 squares.', 'Gergaji Rantai — tangkap target, lalu Tarik 1 musuh dalam 2 petak.'),
      tr('Feral Mode — capture the target + may capture 1 more adjacent enemy at once.', 'Mode Liar — tangkap target + boleh langsung tangkap 1 lagi di sebelahnya.'),
    ],
    passive: tr('Back to Life: once per match, if captured while an enemy Pawn has fallen, Denji returns on his home square.', 'Hidup Kembali: 1× per pertandingan, jika ditangkap dan ada Pion musuh mati, Denji bangkit di petak awalnya.'),
    evolution: {
      id: 'denji_evo', name: 'Chainsaw Man (Pochita)',
      condition: tr('Reach the last rank. OR Denji has already revived.', 'Mencapai baris terakhir. ATAU Denji pernah bangkit.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Hell Chain — Pull an enemy within 4 squares, then capture it.', 'Rantai Neraka — Tarik musuh dalam 4 petak lalu tangkap.'),
        tr("Devil Eater — the victim is erased from the opponent's roster (cannot be revived).", 'Pemakan Iblis — korban dihapus dari daftar karakter lawan (tidak bisa dihidupkan).'),
        tr('Rampage — capture the target + every enemy (not the King) next to it.', 'Amukan — tangkap target + semua musuh (bukan Raja) yang bersebelahan dengannya.'),
      ],
      passive: tr('Hero of Hell: if captured, returns on your back rank (once).', 'Hero of Hell: jika ditangkap, bangkit di baris belakang sekutu (1×).'),
    },
  },
  {
    id: 'natsu', piece: 'p', name: 'Natsu Dragneel', anime: 'Fairy Tail', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr("Fire Dragon's Fist — capture the target.", 'Tinju Naga Api — tangkap target.'),
      tr("Fire Dragon's Roar — Shoot straight 2 squares + Burn the target.", 'Raungan Naga Api — Tembak lurus 2 petak + target Bakar.'),
      tr('Crimson Lotus: Exploding Flame Blade — capture the target + every adjacent enemy is Burned.', 'Teknik Rahasia: Pedang Api Teratai — tangkap target + semua musuh di sebelahnya Bakar.'),
    ],
    passive: tr('Fire Eater: immune to Burn.', 'Pemakan Api: kebal Bakar.'),
    evolution: {
      id: 'natsu_evo', name: 'Natsu Dragon Force',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Crimson Lotus — capture the target + 1 adjacent enemy dies.', 'Crimson Lotus — tangkap target + 1 musuh di sebelahnya mati.'),
        tr("Dragon's Roar — Shoot straight 5 squares.", 'Raungan Naga — Tembak lurus 5 petak.'),
        tr('Dragon Slayer — capture the target; every enemy in 3×3 is Burned.', 'Dragon Slayer — tangkap target; semua musuh di 3×3 Bakar.'),
      ],
      passive: tr('Dragon Fire: any enemy that captures Natsu is Burned too.', 'Api Naga: setiap musuh yang menangkap Natsu ikut Bakar.'),
    },
  },
  {
    id: 'armin', piece: 'p', name: 'Armin Arlert', anime: 'Attack on Titan', role: 'controller',
    movement: tr('May step back 1 square (without capturing).', 'Boleh mundur 1 petak (bukan menangkap).'),
    attacks: [
      tr('ODM Slash — capture the target.', 'Tebasan ODM — tangkap target.'),
      tr('Bait — capture the target; the nearest enemy must move toward Armin next turn if it can.', 'Umpan — tangkap target; 1 musuh terdekat wajib bergerak ke arah Armin di giliran berikutnya jika bisa.'),
      tr("Crazy Plan — capture the target, then swap 2 allies' positions.", 'Rencana Gila — tangkap target lalu tukar posisi 2 sekutu.'),
    ],
    passive: tr('Strategist: the opponent cannot use a King Ability on the turn after Armin captures.', 'Ahli Strategi: lawan tidak bisa memakai Kemampuan Raja di giliran setelah Armin menangkap.'),
    evolution: {
      id: 'armin_evo', name: tr('Colossal Titan Armin', 'Titan Kolosal Armin'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('1 square in any direction (slow).', '1 petak segala arah (lambat).'),
      attacks: [
        tr('Scalding Steam — every enemy in 3×3 is Frozen 1 turn.', 'Uap Panas — semua musuh di 3×3 Beku 1 giliran.'),
        tr('Stomp — capture the target.', 'Injak — tangkap target.'),
        tr('Transformation Blast — Armin dies and every piece (enemy & ally, not Kings) in 5×5 dies too.', 'Ledakan Transformasi — Armin mati, semua bidak (musuh & sekutu, bukan Raja) di 5×5 ikut mati.'),
      ],
      passive: tr('Giant: cannot be captured by Pawns.', 'Raksasa: tidak bisa ditangkap Pion.'),
    },
  },
  {
    id: 'zenitsu', piece: 'p', name: 'Zenitsu Agatsuma', anime: 'Demon Slayer', role: 'assassin',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Thunderclap and Flash — capture a target up to 3 squares straight ahead (dash).', 'Kilat Petir (Hekireki Issen) — tangkap target 3 petak lurus di depan (melesat).'),
      tr('Sixfold — capture the target, then return to the starting square.', 'Six-Fold — tangkap target lalu kembali ke petak asal.'),
      tr('Godspeed — capture 2 enemies in a row on a straight line.', 'Godspeed — tangkap 2 musuh berurutan dalam garis lurus.'),
    ],
    passive: tr('Sleep Fighting: may only capture if he did not move the previous turn.', 'Tidur Tempur: hanya bisa menangkap jika tidak bergerak di giliran sebelumnya.'),
    evolution: {
      id: 'zenitsu_evo', name: tr('Zenitsu Flaming Thunder God (Honoikazuchi)', 'Zenitsu Dewa Api Petir (Honoikazuchi)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Bishop with no limit + 1 square straight.', 'Seperti Gajah tanpa batas + 1 petak lurus.'),
      attacks: [
        tr('Honoikazuchi no Kami — capture a target at any distance on a diagonal, passing over pieces.', 'Honoikazuchi no Kami — tangkap target sejauh apa pun di diagonal, melewati bidak.'),
        tr('Same as 1.', 'Sama seperti 1.'),
        tr('Same as 1.', 'Sama seperti 1.'),
      ],
      passive: tr('Godlike Speed: Evade once per match.', 'Kecepatan Dewa: Mengelak 1× per pertandingan.'),
    },
  },
  {
    id: 'lee', piece: 'p', name: 'Rock Lee', anime: 'Naruto', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Leaf Whirlwind — capture the target.', 'Konoha Senpū — tangkap target.'),
      tr('Primary Lotus — capture the target + Push the enemy behind it 2 squares.', 'Lotus Utama — tangkap target + Dorong musuh di belakangnya 2 petak.'),
      tr('Reverse Lotus — capture 2 enemies in a row; Lee is Frozen 1 turn.', 'Lotus Belakang — tangkap 2 musuh berturut-turut; Lee Beku 1 giliran.'),
    ],
    passive: tr('Hard Work: each capture adds +1 square to his next forward move (max 3).', 'Kerja Keras: tiap kali menangkap, gerak maju berikutnya +1 petak (maks 3).'),
    evolution: {
      id: 'lee_evo', name: tr('Rock Lee Seventh Gate (Eight Gates)', 'Rock Lee Gerbang Ketujuh (Delapan Gerbang)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 4 squares.', 'Seperti Ratu, maks 4 petak.'),
      attacks: [
        tr('Morning Peacock — capture the target + 1 adjacent enemy.', 'Morning Peacock — tangkap target + 1 musuh di sebelahnya.'),
        tr('Gate Fist — capture, then move again.', 'Tinju Gerbang — tangkap lalu gerak lagi.'),
        tr('Daytime Tiger — capture every enemy (not the King) on a straight line of 3 squares; Lee is Frozen 2 turns.', 'Hirudora — tangkap semua musuh (bukan Raja) dalam garis lurus 3 petak; Lee Beku 2 giliran.'),
      ],
      passive: tr('Body Limit: 5 turns after evolving, he turns back into a Pawn.', 'Batas Tubuh: setelah 5 giliran sejak evolusi, kembali ke wujud Pion.'),
    },
  },
  {
    id: 'gohan', piece: 'p', name: 'Son Gohan', anime: 'Dragon Ball', role: 'shooter',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Ki Punch — capture the target.', 'Pukulan Ki — tangkap target.'),
      tr('Masenko — Shoot straight 3 squares.', 'Masenko — Tembak lurus 3 petak.'),
      tr('Father-Son Kamehameha — Shoot straight 5 squares; if allied Goku is alive, it pierces 2 enemies.', 'Kamehameha Ayah-Anak — Tembak lurus 5 petak; jika Goku sekutu masih hidup, tembus 2 musuh.'),
    ],
    passive: tr("Hidden Rage: if an adjacent ally is captured, Gohan's next attack is Attack 3 at once.", 'Amarah Tersembunyi: jika sekutu di sebelahnya ditangkap, langkah berikutnya Gohan langsung pakai Serangan 3.'),
    evolution: {
      id: 'gohan_evo', name: 'Gohan Beast',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 4 squares.', 'Seperti Ratu, maks 4 petak.'),
      attacks: [
        tr('Special Beam Cannon — Shoot straight with no limit, piercing 1 piece.', 'Special Beam Cannon — Tembak lurus tanpa batas, tembus 1 bidak.'),
        tr('Beast Masenko — Shoot a 3×3 area at the end of a 3-square line.', 'Masenko Beast — Tembak 3×3 di ujung garis 3 petak.'),
        tr('Rage Burst — capture the target + every enemy (not the King) next to Gohan.', 'Ledakan Amarah — tangkap target + semua musuh (bukan Raja) di sebelah Gohan.'),
      ],
      passive: tr('Unlimited Potential: immune to Freeze.', 'Potensi Tak Terbatas: kebal Beku.'),
    },
  },
  {
    id: 'kirito', piece: 'p', name: 'Kirito', anime: 'Sword Art Online', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Vorpal Strike — capture the target.', 'Vorpal Strike — tangkap target.'),
      tr('Switch — capture the target, then swap places with 1 adjacent ally.', 'Switch — tangkap target lalu tukar posisi dengan 1 sekutu di sebelahnya.'),
      tr('Starburst Stream — capture the target, then may capture 1 more adjacent enemy.', 'Starburst Stream — tangkap target, lalu boleh tangkap 1 musuh lagi yang bersebelahan.'),
    ],
    passive: tr('Beater: an enemy Pawn that captures Kirito can never evolve.', 'Beater: Pion musuh yang menangkap Kirito tidak bisa berevolusi.'),
    evolution: {
      id: 'kirito_evo', name: 'Kirito Dual Blades (Black Swordsman)',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or like a Bishop up to 2 squares.', 'Seperti Kuda atau Gajah maks 2 petak.'),
      attacks: [
        tr('Starburst Stream — capture 2 adjacent enemies at once.', 'Starburst Stream — tangkap 2 musuh bersebelahan sekaligus.'),
        tr('The Eclipse — capture the target + Push every surrounding enemy.', 'The Eclipse — tangkap target + Dorong semua musuh di sekitar.'),
        tr('System Authority — remove 1 Passive from an adjacent enemy.', 'Kekuatan Sistem — hapus 1 Pasif musuh di sebelahnya.'),
      ],
      passive: tr('Player Respawn: once per match, returns to the home square after 3 turns.', 'Respawn Pemain: 1× per pertandingan, bangkit di petak awal setelah 3 giliran.'),
    },
  },
  {
    id: 'nezuko', piece: 'p', name: 'Nezuko Kamado', anime: 'Demon Slayer', role: 'support',
    movement: tr('Small-Big: may move 1 square in any direction (without capturing).', 'Kecil-Besar: boleh bergerak 1 petak segala arah (tanpa menangkap).'),
    attacks: [
      tr('Demon Kick — capture the target.', 'Tendangan Iblis — tangkap target.'),
      tr('Blood Demon Art — capture the target; the Burn spreads to 1 adjacent enemy.', 'Blood Demon Art — tangkap target; target Bakar menyebar ke 1 musuh di sebelahnya.'),
      tr('Exploding Blood — capture the target; every ally next to Nezuko is immune to Burn and gets a Shield for 1 turn.', 'Darah Peledak — tangkap target; semua sekutu di sebelah Nezuko kebal Bakar & dapat Perisai 1 giliran.'),
    ],
    passive: tr("Brother's Guard: while next to allied Tanjiro, Tanjiro cannot be captured by Pawns.", 'Penjaga Kakak: jika Tanjiro sekutu ada di sebelahnya, Tanjiro kebal tangkapan Pion.'),
    evolution: {
      id: 'nezuko_evo', name: tr('Nezuko Awakened Demon', 'Nezuko Iblis Bangkit'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a King + jump 2 squares.', 'Seperti Raja + lompat 2 petak.'),
      attacks: [
        tr('Crimson Blood Flame — every enemy in 3×3 is Burned.', 'Darah Api Merah — semua musuh di 3×3 Bakar.'),
        tr('Demon Claw — capture the target.', 'Cakar Iblis — tangkap target.'),
        tr('Conquering the Sun — immune to every effect for 3 turns.', 'Penaklukan Matahari — kebal semua efek 3 giliran.'),
      ],
      passive: tr('Demon Regeneration: survives 1 capture and steps back 1 square.', 'Regenerasi Iblis: bertahan dari 1 tangkapan, pindah 1 petak mundur.'),
    },
  },
  {
    id: 'sakura', piece: 'p', name: 'Sakura Haruno', anime: 'Naruto', role: 'support',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Shannaro! — capture the target.', 'Shannaro! — tangkap target.'),
      tr('Earth-Splitting Fist — capture the target + every adjacent enemy is Frozen 1 turn.', 'Tinju Pemecah Tanah — tangkap target + semua musuh di sebelahnya Beku 1 giliran.'),
      tr('Medical Ninjutsu — capture the target, then revive 1 fallen allied Pawn next to Sakura.', 'Ninjutsu Medis — tangkap target, lalu hidupkan 1 Pion sekutu yang mati di sebelah Sakura.'),
    ],
    passive: tr('Medic: allies next to Sakura are immune to Burn.', 'Medis: sekutu di sebelah Sakura kebal Bakar.'),
    evolution: {
      id: 'sakura_evo', name: tr('Sakura Hundred Seal (Byakugō)', 'Sakura Segel Byakugō'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 2 squares.', 'Seperti Ratu, maks 2 petak.'),
      attacks: [
        tr('Byakugō Punch — capture the target + 1 adjacent enemy.', 'Pukulan Byakugō — tangkap target + 1 musuh di sebelahnya.'),
        tr('Creation Rebirth — revive 1 allied piece (not the Queen) on its home square.', 'Regenerasi Ciptaan — hidupkan 1 bidak sekutu (bukan Ratu) di petak awal.'),
        tr('Hundred Healings Strike — every enemy in 3×3 is Pushed 2 squares.', 'Hantaman Seratus Tanda — semua musuh di 3×3 terDorong 2 petak.'),
      ],
      passive: tr('Byakugō: survives 1 capture.', 'Byakugō: bertahan dari 1 tangkapan.'),
    },
  },
  {
    id: 'rem', piece: 'p', name: 'Rem', anime: 'Re:Zero', role: 'defender',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Morning Star — capture the target.', 'Morning Star — tangkap target.'),
      tr('El Huma — Shoot 2 squares + Freeze the target.', 'El Huma — Tembak 2 petak + target Beku.'),
      tr('Oni Swing — capture the target + Push every adjacent enemy.', 'Ayunan Oni — tangkap target + Dorong semua musuh di sebelahnya.'),
    ],
    passive: tr('For Subaru: if allied Subaru next to her is about to be captured, Rem may take his place (Rem dies).', 'Untuk Subaru: jika Subaru sekutu di sebelahnya akan ditangkap, Rem boleh menggantikan (Rem yang mati).'),
    evolution: {
      id: 'rem_evo', name: tr('Rem Oni Mode (Horn)', 'Rem Mode Oni (Tanduk)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Oni Rampage — capture the target + 1 adjacent enemy.', 'Amukan Oni — tangkap target + 1 musuh di sebelahnya.'),
        tr('Al Huma — every enemy on a straight line of 3 squares is Frozen 2 turns.', 'Al Huma — semua musuh di garis lurus 3 petak Beku 2 giliran.'),
        tr('Flail Chain — Pull an enemy within 4 squares, then capture it.', 'Rantai Gada — Tarik musuh dalam 4 petak lalu tangkap.'),
      ],
      passive: tr('Oni Awakening: each time an ally dies, Rem gets +1 move range (max 5).', 'Kebangkitan Oni: tiap kali sekutu mati, Rem +1 jarak gerak (maks 5).'),
    },
  },
  {
    id: 'yor', piece: 'p', name: 'Yor Forger', anime: 'Spy x Family', role: 'assassin',
    movement: tr('May also capture diagonally backward.', 'Boleh menangkap diagonal mundur juga.'),
    attacks: [
      tr('Stiletto Stab — capture the target.', 'Tusukan Stiletto — tangkap target.'),
      tr('Thorn Kick — capture the target + Push 1 enemy.', 'Tendangan Duri — tangkap target + Dorong 1 musuh.'),
      tr('Silent Kill — capture the target without moving (stays on her square).', 'Pembunuhan Senyap — tangkap target tanpa berpindah (tetap di petak).'),
    ],
    passive: tr('Disguise: cannot be targeted by Shoot effects from more than 2 squares away.', 'Penyamaran: tidak bisa ditarget efek jarak jauh (Tembak) dari lebih dari 2 petak.'),
    evolution: {
      id: 'yor_evo', name: 'Yor Thorn Princess',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or 1 square in any direction.', 'Seperti Kuda atau 1 petak segala arah.'),
      attacks: [
        tr('Night Thorn — capture a target from Knight distance.', 'Duri Malam — tangkap target dari jarak Kuda.'),
        tr('Dagger Dance — capture 2 adjacent enemies.', 'Tarian Belati — tangkap 2 musuh di sebelahnya.'),
        tr('Perfect Kill — the victim can never be revived.', 'Pembunuhan Sempurna — korban tidak bisa dihidupkan.'),
      ],
      passive: tr('Shadow: Evade once per match.', 'Bayangan: Mengelak 1× per pertandingan.'),
    },
  },
  {
    id: 'hinata', piece: 'p', name: 'Hinata Hyūga', anime: 'Naruto', role: 'controller',
    movement: tr('Byakugan: may capture up to 2 squares straight ahead (sees through).', 'Byakugan: boleh menangkap ke depan sejauh 2 petak (melihat tembus).'),
    attacks: [
      tr('Gentle Fist — capture the target.', 'Jūken — tangkap target.'),
      tr('Eight Trigrams 64 Palms — capture the target; adjacent enemies are Frozen 1 turn.', 'Delapan Trigram 64 Telapak — tangkap target; musuh di sebelahnya Beku 1 giliran.'),
      tr('Twin Lion Fists — capture 2 enemies at front-left and front-right at once.', 'Tinju Singa Kembar — tangkap 2 musuh di depan kiri & kanan sekaligus.'),
    ],
    passive: tr('Byakugan: immune to Illusion; sees enemy marks and traps.', 'Byakugan: kebal Ilusi; melihat petak tanda/jebakan musuh.'),
    evolution: {
      id: 'hinata_evo', name: tr('Hinata Twin Lions (Full Byakugan)', 'Hinata Singa Kembar (Mode Byakugan Penuh)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 2 squares.', 'Seperti Ratu, maks 2 petak.'),
      attacks: [
        tr('Rotation — every enemy next to Hinata is Pushed 2 squares.', 'Rotasi Kaiten — semua musuh di sebelah Hinata terDorong 2 petak.'),
        tr('Air Palm — Shoot 3 squares.', 'Telapak Udara — Tembak 3 petak.'),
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
      tr('Max Elephant — capture the target + Push every adjacent enemy.', 'Max Elephant — tangkap target + Dorong semua musuh di sebelahnya.'),
    ],
    passive: tr("Shadows: once per match, hides in an ally's shadow (moves next to any ally).", 'Bayangan: 1× per pertandingan, sembunyi di bayangan sekutu (pindah ke sebelah sekutu mana pun).'),
    evolution: {
      id: 'megumi_evo', name: 'Megumi Domain: Chimera Shadow Garden',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr("Like a Queen, up to 2 squares; every 3 turns may teleport next to an ally's shadow.", 'Seperti Ratu maks 2 petak; boleh teleport ke sebelah bayangan (sekutu) 1× per 3 giliran.'),
      attacks: [
        tr('Domain — enemies in the 3×3 around Megumi cannot leave it for 2 turns.', 'Domain — area 3×3 sekitar Megumi: musuh tidak bisa bergerak keluar 2 giliran.'),
        tr('Shadow Stab — capture any enemy inside the domain.', 'Tusukan Bayangan — tangkap musuh di domain mana pun.'),
        tr('Summon Mahoraga — every piece in 3×3 (allies too, not Kings) dies; Megumi dies too.', 'Panggil Mahoraga — semua bidak di 3×3 (termasuk sekutu, bukan Raja) mati; Megumi juga mati.'),
      ],
      passive: tr('Shikigami Master: immune to Pull.', 'Ahli Shikigami: kebal Tarik.'),
    },
  },
  {
    id: 'usopp', piece: 'p', name: 'Usopp', anime: 'One Piece', role: 'shooter',
    movement: tr('May step back 1 square (run away).', 'Boleh mundur 1 petak (kabur).'),
    attacks: [
      tr('Usopp Pound — capture the target.', 'Usopp Pound — tangkap target.'),
      tr('Special Attack: Green Star — Shoot diagonally 3 squares.', 'Hissatsu Midori Boshi — Tembak diagonal 3 petak.'),
      tr('Firebird Star — Shoot straight 5 squares + Burn the target.', 'Firebird Star — Tembak lurus 5 petak + target Bakar.'),
    ],
    passive: tr('Liar: once per match, announces “I have 8,000 followers!” — enemy Pawns cannot advance for 1 turn.', "Pembual: 1× per pertandingan, bisa umumkan 'Aku punya 8000 pengikut!' — semua Pion musuh tidak bisa maju 1 giliran."),
    evolution: {
      id: 'usopp_evo', name: 'God Usopp (Sogeking)',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a King; cannot capture by moving.', 'Seperti Raja; tidak bisa menangkap lewat gerak.'),
      attacks: [
        tr('Observation Haki — Shoot any enemy within 6 squares straight or diagonal.', 'Kenbunshoku — Tembak musuh mana pun dalam 6 petak lurus/diagonal.'),
        tr('Pop Green — the target square becomes a bush (obstacle) for 3 turns.', 'Pop Green — petak target jadi semak (penghalang) 3 giliran.'),
        tr('Sogeking Snipe — Shoot 2 enemies at once on one line.', 'Sogeking Snipe — Tembak 2 musuh sekaligus dalam satu garis.'),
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
    passive: tr('Touch Sense: knows where enemy traps and marks are within 2 squares.', 'Indra Sentuhan: tahu letak jebakan/tanda musuh dalam 2 petak.'),
    evolution: {
      id: 'inosuke_evo', name: tr('Inosuke Feral Peak (Unmasked)', 'Inosuke Puncak Liar (Tanpa Topeng)'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Knight, or 2 squares in any direction.', 'Seperti Kuda atau 2 petak ke segala arah.'),
      attacks: [
        tr('Double Fang — capture 2 adjacent enemies.', 'Gigi Ganda — tangkap 2 musuh di sebelahnya.'),
        tr('Wild Leap — capture from Knight distance.', 'Lompatan Liar — tangkap dari jarak Kuda.'),
        tr('Boar Storm — capture the target + Push every enemy in 3×3.', 'Badai Babi — tangkap target + Dorong semua musuh 3×3.'),
      ],
      passive: tr('Flexible Body: immune to Push and Pull.', 'Tubuh Lentur: kebal Dorong dan Tarik.'),
    },
  },
  {
    id: 'bakugo', piece: 'p', name: 'Katsuki Bakugo', anime: 'My Hero Academia', role: 'attacker',
    movement: tr('May blast forward 2 squares (cannot capture while doing so).', 'Boleh maju 2 petak dengan ledakan (tidak bisa menangkap saat itu).'),
    attacks: [
      tr('AP Shot — Shoot 2 squares straight.', 'AP Shot — Tembak 2 petak lurus.'),
      tr('Explosion — capture the target + adjacent enemies are Pushed 1 square.', 'Ledakan — tangkap target + musuh di sebelahnya terDorong 1 petak.'),
      tr('Howitzer Impact — capture the target + 1 enemy in 3×3 dies; Bakugo steps back 1 square.', 'Howitzer Impact — tangkap target + 1 musuh di 3×3 mati; Bakugo mundur 1 petak.'),
    ],
    passive: tr('Rival: when allied Deku captures, Bakugo gets a free step.', 'Rival: jika Deku sekutu menangkap, Bakugo dapat 1 langkah gratis.'),
    evolution: {
      id: 'bakugo_evo', name: 'Bakugo Dynamight (Cluster)',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares; may fly over pieces.', 'Seperti Ratu, maks 3 petak; boleh melayang melewati bidak.'),
      attacks: [
        tr('Cluster — Shoot 2 straight lines at once (2 squares).', 'Cluster — Tembak 2 garis lurus sekaligus (2 petak).'),
        tr('Howitzer Impact — capture the target + up to 2 enemies in 3×3.', 'Howitzer Impact — tangkap target + maks 2 musuh di 3×3.'),
        tr('Star and Stripe Explosion — every enemy in 3×3 dies; Bakugo is Frozen 2 turns.', 'Star and Stripe Explosion — semua musuh di 3×3 mati, Bakugo Beku 2 giliran.'),
      ],
      passive: tr('Nitro Sweat: immune to ice Freeze.', 'Keringat Nitro: kebal Beku es.'),
    },
  },
  {
    id: 'todoroki', piece: 'p', name: 'Shoto Todoroki', anime: 'My Hero Academia', role: 'controller',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Ice Wall — capture the target + the square in front of it Freezes (obstacle for 1 turn).', 'Dinding Es — tangkap target + petak di depannya Beku (penghalang 1 giliran).'),
      tr('Left-Side Flame — capture the target + Burn the adjacent target.', 'Api Kiri — tangkap target + target sebelah Bakar.'),
      tr('Flashfreeze Heatwave — Shoot straight 3 squares; enemies on the path are Frozen 1 turn.', 'Flashfreeze Heatwave — Tembak lurus 3 petak; musuh di jalur Beku 1 giliran.'),
    ],
    passive: tr('Two Sides: immune to Freeze and Burn.', 'Dua Sisi: kebal Beku dan Bakar.'),
    evolution: {
      id: 'todoroki_evo', name: 'Todoroki Phosphor',
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Glacier — every enemy on a straight line of 4 squares is Frozen 2 turns.', 'Glacier Es — semua musuh dalam garis lurus 4 petak Beku 2 giliran.'),
        tr('Phosphor — Shoot 4 squares straight.', 'Phosphor — Tembak 4 petak lurus.'),
        tr('Great Glacial Heatwave — capture the target + every enemy in 3×3 is Burned.', 'Great Glacial Heatwave — tangkap target + semua musuh di 3×3 Bakar.'),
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
        tr('Giant Fist — capture the target + Push every adjacent enemy.', 'Tinju Raksasa — tangkap target + Dorong semua musuh di sebelahnya.'),
        tr('Stomp — capture 2 adjacent enemies.', 'Injakan — tangkap 2 musuh di sebelahnya.'),
        tr('Rampage — capture the target, then Chopper is Frozen 1 turn.', 'Amukan — tangkap target, lalu Chopper Beku 1 giliran.'),
      ],
      passive: tr('Giant Body: cannot be captured by Pawns.', 'Tubuh Raksasa: tidak bisa ditangkap Pion.'),
    },
  },
  {
    id: 'mob', piece: 'p', name: 'Shigeo Kageyama (Mob)', anime: 'Mob Psycho 100', role: 'controller',
    movement: tr('May move 1 square in any direction without capturing.', 'Boleh bergerak 1 petak segala arah tanpa menangkap.'),
    attacks: [
      tr('Psychic Push — Push the target 2 squares (not captured).', 'Dorongan Psikis — Dorong target 2 petak (tidak ditangkap).'),
      tr('Psychic Pull — Pull the target 2 squares, then capture it.', 'Tarikan Psikis — Tarik target 2 petak lalu tangkap.'),
      tr('Emotional Burst — capture the target + 1 adjacent enemy.', 'Ledakan Emosi — tangkap target + 1 musuh di sebelahnya.'),
    ],
    passive: tr('Emotion Meter: +1 Emotion each time an ally dies; at 3 Emotion he evolves at once (besides the normal condition).', 'Meter Emosi: tiap kali sekutu mati, +1 Emosi; saat Emosi 3, langsung berevolusi (selain syarat biasa).'),
    evolution: {
      id: 'mob_evo', name: tr('Mob ???% (100% Emotion)', 'Mob ???% (Emosi 100%)'),
      condition: tr('Reach the last rank. OR Emotion reaches 3.', 'Mencapai baris terakhir. ATAU Emosi mencapai 3.'),
      movement: tr('Like a Queen, up to 3 squares; may float over pieces.', 'Seperti Ratu, maks 3 petak; boleh melayang melewati bidak.'),
      attacks: [
        tr('Psychic Wave — every enemy in 3×3 is Pushed 2 squares.', 'Gelombang Psikis — semua musuh di 3×3 terDorong 2 petak.'),
        tr('Crush — capture the target + up to 2 enemies in 3×3.', 'Hancurkan — tangkap target + maks 2 musuh di 3×3.'),
        tr('???% — every enemy in 5×5 is Frozen 2 turns.', '???% — semua musuh di 5×5 Beku 2 giliran.'),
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
        tr('Spirit Dive — Shoot straight with no limit.', 'Spirit Dive — Tembak lurus tanpa batas.'),
        tr('Star Magic — capture the target + 1 adjacent enemy.', 'Star Magic — tangkap target + 1 musuh di sebelahnya.'),
        tr('Zephyr — every enemy on a diagonal line is Frozen 1 turn.', 'Zephyr — semua musuh di garis diagonal Beku 1 giliran.'),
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
        tr('Straight Punch — capture every enemy (not the King) on a straight line of 2 squares.', 'Pukulan Lurus — tangkap semua musuh (bukan Raja) di garis lurus 2 petak.'),
        tr('Hand Chop — Shoot 3 squares.', 'Tebasan Tangan — Tembak 3 petak.'),
        tr('Cream Puff — 1 adjacent ally gets a Shield for 2 turns.', 'Kue Sus — 1 sekutu di sebelahnya dapat Perisai 2 giliran.'),
      ],
      passive: tr('Absolute Muscle: immune to Freeze.', 'Otot Absolut: kebal Beku.'),
    },
  },
  {
    id: 'kaneki', piece: 'p', name: 'Ken Kaneki', anime: 'Tokyo Ghoul', role: 'attacker',
    movement: tr('Standard Pawn.', 'Standar Pion.'),
    attacks: [
      tr('Kagune — capture the target.', 'Kagune — tangkap target.'),
      tr('Tentacle — Pull 1 enemy within 2 squares, then capture it.', 'Tentakel — Tarik 1 musuh dalam 2 petak lalu tangkap.'),
      tr('Kakuja — capture the target; Kaneki gets a Shield for 1 turn.', 'Kakuja — tangkap target; Kaneki mendapat Perisai 1 giliran.'),
    ],
    passive: tr('Ghoul: after every 2 captures, survives 1 enemy capture.', 'Ghoul: tiap 2 tangkapan, bertahan dari 1 tangkapan musuh.'),
    evolution: {
      id: 'kaneki_evo', name: tr('Kaneki Dragon Kakuja', 'Kaneki Kakuja Naga'),
      condition: tr('Reach the last rank.', 'Mencapai baris terakhir.'),
      movement: tr('Like a Queen, up to 3 squares.', 'Seperti Ratu, maks 3 petak.'),
      attacks: [
        tr('Dragon Tentacles — Pull up to 2 enemies within 3 squares.', 'Tentakel Naga — Tarik maks 2 musuh dalam 3 petak.'),
        tr('Centipede — capture the target + 1 adjacent enemy.', 'Lipan — tangkap target + 1 musuh di sebelahnya.'),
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
      tr('Lightning Slash — capture the target.', 'Tebasan Kilat — tangkap target.'),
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
      tr('Quick Slash — capture the target.', 'Tebasan Cepat — tangkap target.'),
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
    passive: tr('Marked Kunai: at most 2 marked squares on the board; teleporting there counts as a move.', 'Kunai Bertanda: maks 2 petak bertanda di papan; teleport ke sana menghitung sebagai gerak.'),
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
    passive: tr('Cat Form: once per match, cannot be targeted for 2 turns.', 'Wujud Kucing: 1× per pertandingan, tidak bisa ditarget selama 2 giliran.'),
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
    passive: tr('Magician: once per match, swap places with any ally.', 'Pesulap: 1× per pertandingan, tukar posisi dengan sekutu mana pun.'),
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
    passive: tr('Absolute Zero: a Frozen enemy next to Rukia dies if it stays Frozen for 2 turns.', 'Suhu Absolut: musuh yang Beku di sebelah Rukia mati jika tetap Beku 2 giliran.'),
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
    passive: tr('Sharingan: an attack that has hit Kakashi once can never hit him again.', 'Sharingan: setiap jurus yang pernah mengenai Kakashi tidak bisa mengenainya lagi.'),
  },
  {
    id: 'mustang', piece: 'b', name: 'Roy Mustang', anime: 'Fullmetal Alchemist', role: 'shooter',
    movement: tr('Standard Bishop.', 'Standar Gajah.'),
    attacks: [
      tr('Ignite — capture the target.', 'Nyala Api — tangkap target.'),
      tr('Wall of Fire — capture the target; 2 enemies next to it are Burned.', 'Dinding Api — tangkap target; 2 musuh di sebelahnya Bakar.'),
      tr('Purging Flame — every enemy in 3×3 around the target is Burned; the target is captured.', 'Api Penyucian — semua musuh di 3×3 sekitar target Bakar, target ditangkap.'),
    ],
    passive: tr('Rain: his flames fail against enemy water effects (flip a coin).', 'Hujan: jika Ratu/area air musuh aktif, apinya gagal (lempar koin).'),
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
    passive: tr('Archaeologist: can read enemy Passives (the opponent must explain the Passive of the piece she points at).', 'Arkeolog: bisa membaca Pasif musuh (lawan harus menjelaskan Pasif bidak yang ditunjuk).'),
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
    passive: tr('Bored: never captures Pawns (too weak, he ignores them).', 'Bosan: tidak bisa menangkap Pion (terlalu lemah, ia mengabaikannya).'),
  },
  {
    id: 'goku', piece: 'r', name: 'Son Goku', anime: 'Dragon Ball', role: 'attacker',
    movement: tr('Instant Transmission: once every 5 turns may teleport next to any ally.', 'Instant Transmission: 1× per 5 giliran boleh teleport ke sebelah sekutu mana pun.'),
    attacks: [
      tr('Ki Blast — Shoot straight 3 squares.', 'Ki Blast — Tembak lurus 3 petak.'),
      tr('Kamehameha — Shoot straight 5 squares, piercing 1 piece.', 'Kamehameha — Tembak lurus 5 petak, tembus 1 bidak.'),
      tr('Spirit Bomb — needs 2 turns of charging; then every enemy in a 3×3 anywhere within 6 squares dies.', 'Spirit Bomb — butuh 2 giliran persiapan; lalu semua musuh di 3×3 mana pun dalam 6 petak mati.'),
    ],
    passive: tr('Saiyan: each time he survives an attack, his move range grows by 1 permanently (max 6).', 'Saiyan: setiap bertahan dari serangan, jarak gerak +1 permanen (maks 6).'),
  },
  {
    id: 'eren', piece: 'r', name: 'Eren Yeager', anime: 'Attack on Titan', role: 'defender',
    movement: tr('Straight up to 4 squares.', 'Lurus maks 4 petak.'),
    attacks: [
      tr('Titan Punch — capture the target.', 'Pukulan Titan — tangkap target.'),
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
      tr('Wild Slash — capture the target.', 'Tebasan Liar — tangkap target.'),
      tr('Full Kendo — capture the target + 1 adjacent enemy.', 'Kendo Penuh — tangkap target + 1 musuh di sebelahnya.'),
      tr('Nozarashi — Shoot straight 5 squares, piercing every piece (not the King).', 'Nozarashi — Tembak lurus 5 petak, tembus semua bidak (bukan Raja).'),
    ],
    passive: tr('Eyepatch: starts the match with Attack 1 locked; it unlocks the first time he is captured or targeted (he survives once).', 'Penutup Mata: mulai pertandingan dengan Serangan 1 terkunci; terbuka setelah ditangkap/ditarget pertama kali (bertahan 1×).'),
  },
  {
    id: 'escanor', piece: 'r', name: 'Escanor', anime: 'The Seven Deadly Sins', role: 'attacker',
    movement: tr('Day/Night: up to 4 squares on odd turns; 1 square on even turns.', 'Siang/Malam: giliran ganjil maks 4 petak; giliran genap 1 petak.'),
    attacks: [
      tr('Sun Punch — capture the target.', 'Pukulan Matahari — tangkap target.'),
      tr('Cruel Sun — Shoot straight 4 squares + Burn.', 'Cruel Sun — Tembak lurus 4 petak + Bakar.'),
      tr('The One — odd turns only: capture every enemy (not the King) on a straight line of 3 squares.', 'The One — giliran ganjil saja: tangkap semua musuh (bukan Raja) di garis lurus 3 petak.'),
    ],
    passive: tr('Who Decided That?: immune to Mind Control.', 'Siapa yang Memutuskan?: kebal Kontrol Pikiran.'),
  },
  {
    id: 'reiner', piece: 'r', name: 'Reiner Braun', anime: 'Attack on Titan', role: 'defender',
    movement: tr('Straight up to 3 squares; may ram (Push) pieces in his path.', 'Lurus maks 3 petak; boleh menabrak (Dorong) bidak di jalur.'),
    attacks: [
      tr('Tackle — capture the target + Push 1 enemy behind it.', 'Tackle — tangkap target + Dorong 1 musuh di belakangnya.'),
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
    passive: tr("Lee's Teacher: allied Rock Lee within 2 squares gets +1 move range.", 'Guru Lee: Rock Lee sekutu dalam 2 petak dapat +1 jarak gerak.'),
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
      tr('Normal Attack — capture the target (no effect).', 'Serangan Normal — tangkap target (tanpa efek).'),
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
      tr('Slash — capture the target.', 'Tebasan — tangkap target.'),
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
      tr('Sword Slash — an ordinary slash: capture by moving.', 'Tebasan Pedang — tebasan biasa: tangkap sambil bergerak.'),
      tr("Heaven's Wheel Armor — Shoot 2 targets within 3 squares.", 'Armor Surgawi — Tembak 2 target dalam 3 petak.'),
      tr('Nakagami Armor — capture the target + every enemy on the 3 squares behind it.', 'Armor Nakagami — tangkap target + semua musuh di garis 3 petak di belakangnya.'),
    ],
    passive: tr('Adamantine Armor: once every 5 turns, gives a Shield to herself or an adjacent ally.', 'Armor Adamantine: 1× per 5 giliran, beri Perisai pada diri atau sekutu di sebelahnya.'),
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
    passive: tr('Strategist: once per match, 1 ally may move twice in one turn.', 'Ahli Strategi: 1× per pertandingan, 1 sekutu boleh bergerak 2× dalam satu giliran.'),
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
    passive: tr('Equivalent Exchange: once per match, sacrifice 1 allied Pawn to revive 1 allied non-Pawn piece on its home square.', 'Pertukaran Setara: 1× per pertandingan, korbankan 1 Pion sekutu untuk menghidupkan 1 bidak non-Pion sekutu di petak awalnya.'),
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
    passive: tr('Great Sage: once per match, undo the move you just made and choose another.', 'Great Sage: 1× per pertandingan, batalkan langkahmu sendiri yang baru dilakukan lalu pilih langkah lain.'),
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
