// Bahasa kecil untuk menulis aturan karakter roster sebagai data.
// Arah relatif terhadap pemilik bidak: [dx, dy] dengan dy positif = maju.

export type Step = readonly [number, number];

export const FORWARD: Step[] = [[0, 1]];
export const FORWARD_DIAGONAL: Step[] = [[-1, 1], [1, 1]];
export const SIDE: Step[] = [[-1, 0], [1, 0]];
export const BACK: Step[] = [[0, -1]];
export const BACK_DIAGONAL: Step[] = [[-1, -1], [1, -1]];
export const STRAIGHT: Step[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const DIAGONAL: Step[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const AROUND: Step[] = [...STRAIGHT, ...DIAGONAL];
export const KNIGHT: Step[] = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
export const PAWN: Step[] = [...FORWARD, ...FORWARD_DIAGONAL];
/** Semua petak dalam 2 langkah (area 5×5 tanpa pusat), untuk lompatan. */
export const WITHIN_2: Step[] = [-2, -1, 0, 1, 2].flatMap((dx) => [-2, -1, 0, 1, 2].map((dy): Step => [dx, dy])).filter(([dx, dy]) => dx || dy);
export const WITHIN_3: Step[] = [-3, -2, -1, 0, 1, 2, 3].flatMap((dx) => [-3, -2, -1, 0, 1, 2, 3].map((dy): Step => [dx, dy])).filter(([dx, dy]) => dx || dy);

/** Dua lompatan Kuda berturut-turut. */
export const DOUBLE_KNIGHT: Step[] = [...new Set(KNIGHT.flatMap(([a, b]) => KNIGHT.map(([c, d]) => `${a + c},${b + d}`)))]
  .map((s) => s.split(',').map(Number) as unknown as Step)
  .filter(([dx, dy]) => (dx || dy) && !KNIGHT.some(([a, b]) => a === dx && b === dy));

/**
 * Jangkauan tetap; atau bertambah +1 tiap `step` tangkapan / sekutu yang gugur;
 * atau siang/malam (giliran ganjil/genap pemiliknya).
 */
export type Range = number | { base: number; per: 'captures' | 'alliesLost'; step?: number; max: number } | { day: number; night: number };

export interface Pattern {
  dirs: readonly Step[];
  range: Range;
  /** Hanya petak tepat sejauh `range`, melompati bidak di tengah. */
  leap?: boolean;
  /** Boleh melewati sebanyak ini bidak di jalan. */
  over?: number;
  /** 'move' = hanya ke petak kosong, 'capture' = hanya untuk menangkap. Bawaan: keduanya. */
  mode?: 'move' | 'capture';
  /** Kunci pemakaian: pola ini hanya bisa dipakai sekali per pertandingan (atau sekali tiap `every` giliran). */
  once?: string;
  every?: number;
  /** Tujuannya petak kosong di sebelah sekutu mana pun (teleport). */
  toAllies?: true;
}

/** Jenis efek musuh yang bisa ditolak. 'effects' = semua efek musuh selain serangan langsung. */
export type Status = 'freeze' | 'burn' | 'push' | 'pull' | 'mind' | 'illusion' | 'effects';

/** Cara serangan memilih dan mengenai target. Semua serangan selain 'capture' adalah aksi tersendiri. */
export type Hit =
  /** Tangkapan lewat gerak biasa. */
  | { kind: 'capture' }
  /** Meluncur di garis lalu menangkap musuh pertama (pindah ke petaknya). */
  | { kind: 'dash'; dirs: readonly Step[]; range: number; over?: number }
  /** Lompat tepat ke petak musuh sejauh `range`. */
  | { kind: 'leap'; dirs: readonly Step[]; range: number }
  /** Tembak musuh pertama di garis tanpa berpindah. `kill: false` = hanya kena efek. */
  | { kind: 'shoot'; dirs: readonly Step[]; range: number; pierce?: number; over?: number; kill?: false }
  /** Tarik musuh pertama di garis ke sebelah bidak ini, lalu tangkap (kecuali `kill: false`). */
  | { kind: 'pull'; range: number; kill?: false }
  /** Kenai musuh di sebelahnya tanpa berpindah; sampai `count` musuh (sisanya dipilih otomatis). */
  | { kind: 'near'; count: number; dirs?: readonly Step[]; kill?: false }
  /** Tanpa target; klik bidak itu sendiri. Efeknya di sekitar bidak ini. */
  | { kind: 'self' }
  /** Pilih petak mana pun di garis sejauh `range` (melewati bidak) sebagai pusat area. */
  | { kind: 'zone'; dirs: readonly Step[]; range: number };

/** Siapa yang kena efek. 'behind' = petak tepat setelah target; 'path' = garis serangan. */
export type Who = 'target' | 'nearTarget' | 'behind' | 'nearSelf' | 'area3Target' | 'area3Self' | 'area5Self' | 'path';

export type Effect =
  /** Korban tambahan (bukan Raja). `n` = paling banyak; `allies` = sekutu ikut kena. */
  | { e: 'kill'; who: Who; n?: number; allies?: true }
  | { e: 'push'; who: Who; dist: number; n?: number }
  /** Tarik musuh terdekat dalam `range` (garis lurus/diagonal) ke sebelah bidak ini. */
  | { e: 'pull'; range: number }
  /** `illusion` = Beku lewat ilusi (ditolak yang kebal Ilusi, bukan yang kebal Beku). */
  | { e: 'freeze'; who: Who; turns: number; n?: number; illusion?: true }
  /** Korban tidak bisa menangkap lagi selamanya (masih bisa bergerak). */
  | { e: 'disarm'; who: Who }
  | { e: 'burn'; who: Who; n?: number }
  /** 'ally' = satu sekutu di sebelahnya (yang paling berharga). */
  | { e: 'shield'; who: 'self' | 'nearSelf' | 'ally'; turns: number }
  /** Hapus Perisai, Beku, dan Bakar dari semua bidak di area. */
  | { e: 'cleanse'; who: Who }
  /** Hapus pasif target selamanya. */
  | { e: 'strip'; who: Who }
  /** Boleh gerak sekali lagi tanpa menangkap; `as` = pola khusus. */
  | { e: 'again'; as?: Pattern }
  /** Sekutu di sebelahnya boleh gerak 1× tanpa menangkap. */
  | { e: 'allyStep' }
  /** Kembali ke petak sebelum menyerang. */
  | { e: 'return' }
  | { e: 'stepBack' }
  | { e: 'selfFreeze'; turns: number }
  | { e: 'selfImmune'; turns: number }
  /** Korban tidak bisa dihidupkan kembali oleh efek apa pun. */
  | { e: 'noRevive' }
  /** Hidupkan sekutu yang gugur: 'pawn' di sebelah bidak ini, 'piece' (bukan Ratu/Raja) di dekat petak awalnya. */
  | { e: 'revive'; what: 'pawn' | 'piece' }
  /** Korban (bukan Ratu/Raja) pindah ke pihak penyerang selamanya. */
  | { e: 'convert'; who: Who }
  /** Bidak ini ikut mati. */
  | { e: 'die' };

export interface Attack {
  hit: Hit;
  effects?: Effect[];
}

export type EvolveWhen =
  | { captures: number }
  | { allyFalls: string }
  | { revived: true }
  | { alliesLost: number }
  | { lastStanding: true };

export type Passive =
  | { p: 'immune'; to: Status[] }
  /** Selamat dari kematian `n` kali; `afterCaptures` = +1 tiap sekian tangkapan; `every` = sekali tiap sekian giliran. */
  | { p: 'evade'; n: number; stepBack?: true; every?: number; afterCaptures?: number }
  /** Tidak bisa diserang Pion yang belum berevolusi. `diagonal` = hanya dari serong. */
  | { p: 'pawnProof'; diagonal?: true }
  /** Saat mati, hidup lagi di dekat petak awal (sekali). */
  | { p: 'revive' }
  /** Tangkapan pertama ke bidak ini membunuh 1 Pion sekutu (atau, dengan `near`, sekutu mana pun di sebelahnya) sebagai gantinya. */
  | { p: 'scapegoat'; near?: true }
  /** Musuh di sebelah bidak ini tidak bisa memakai Serangan 3. */
  | { p: 'hush' }
  /** Pion musuh tidak bisa masuk ke petak di sebelah bidak ini. */
  | { p: 'pawnAura' }
  | { p: 'burnAttacker' }
  /** Pion musuh yang membunuhnya tidak bisa berevolusi. */
  | { p: 'noEvolveKiller' }
  /** Hanya bisa menangkap kalau tidak bergerak pada giliran sebelumnya. */
  | { p: 'sleepFighter' }
  /** Kalau sekutu di sebelahnya gugur, serangan berikutnya langsung Serangan 3. */
  | { p: 'rage' }
  /** Sekutu `ally` di sebelahnya tidak bisa diserang Pion. */
  | { p: 'guard'; ally: string }
  /** Kalau sekutu `ally` di sebelahnya akan mati, bidak ini yang mati. */
  | { p: 'takeHit'; ally: string }
  /** Dapat Perisai selama sekutu `ally` ada dalam `range` petak. */
  | { p: 'shieldNear'; ally: string; range: number }
  /** Boleh gerak gratis saat sekutu `ally` menangkap atau berevolusi. */
  | { p: 'freeStep'; ally: string; on: 'capture' | 'evolve' }
  /** Sekutu di sebelahnya kebal status ini. */
  | { p: 'aura'; to: Status }
  /** Tiap `every` giliran, beri Perisai ke 1 sekutu di sebelahnya. */
  | { p: 'medic'; every: number }
  /** Tidak bisa menerima efek dari sekutu (mis. Perisai). */
  | { p: 'loner' }
  /** Tidak bisa ditembak dari lebih jauh dari `range` petak. */
  | { p: 'hidden'; range: number }
  /** Tembakannya boleh melewati 1 bidak. */
  | { p: 'overShot' }
  /** Setelah bidak ini menangkap, lawan tidak bisa memakai Kemampuan Raja pada giliran berikutnya. */
  | { p: 'jamKing' }
  /** Tidak mau menangkap Pion ('pawns') atau karakter tertentu. */
  | { p: 'spare'; ids: 'pawns' | string[]; label: 'pawns' | 'women' }
  /** Kebal semua serangan jarak jauh (Tembak, Tarik). */
  | { p: 'shotProof' }
  /** Kalau sekutu sejauh lompatan Kuda dibunuh, langsung membunuh penyerangnya (sekali tiap `every` giliran). */
  | { p: 'avenge'; every: number }
  /** Kalau sekutu di sebelahnya gugur, dapat Perisai 1 giliran. */
  | { p: 'grief' }
  /** Serangan hanya bisa dipakai sekali tiap `turns` giliran. */
  | { p: 'cooldown'; turns: number }
  /** Setelah berevolusi `turns` giliran, mati atau kembali jadi Pion. */
  | { p: 'expires'; turns: number; then: 'die' | 'revert' };

export interface Form {
  move: Pattern[];
  attacks: readonly [Attack, Attack, Attack];
  passives: Passive[];
}

/** Kuda, Gajah, atau Benteng roster. */
export type PieceRule = Form;

export interface PawnRule extends Form {
  /** Syarat evolusi selain mencapai baris terakhir. */
  evolveWhen?: EvolveWhen[];
  evolution: Form;
}

/** Biaya energi Serangan 1, 2, 3. */
export const ATTACK_COST = [0, 1, 3] as const;
