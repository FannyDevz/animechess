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
  | { kind: 'shoot'; dirs: readonly Step[]; range: number; pierce?: number; over?: number; kill?: false; /** Boleh pilih: tembak, atau hapus Pasif target selamanya. */ orStrip?: true }
  /** Tarik musuh pertama di garis ke sebelah bidak ini, lalu tangkap (kecuali `kill: false`). */
  | { kind: 'pull'; range: number; kill?: false }
  /** Kenai musuh di sebelahnya tanpa berpindah; sampai `count` musuh (sisanya dipilih otomatis). */
  | { kind: 'near'; count: number; dirs?: readonly Step[]; kill?: false }
  /** Tanpa target; klik bidak itu sendiri. Efeknya di sekitar bidak ini. */
  | { kind: 'self' }
  /** Pilih petak mana pun di garis sejauh `range` (melewati bidak) sebagai pusat area. */
  | { kind: 'zone'; dirs: readonly Step[]; range: number }
  /** Pilih Gajah musuh mana pun untuk disalin jurusnya. */
  | { kind: 'copy' };

/** Siapa yang kena efek. 'behind' = petak tepat setelah target; 'path' = garis serangan. */
export type Who = 'target' | 'nearTarget' | 'behind' | 'nearSelf' | 'area3Target' | 'area3Self' | 'area5Self' | 'path';

export type Effect =
  /** Korban tambahan (bukan Raja). `n` = paling banyak; `allies` = sekutu ikut kena. */
  /** `depth` = berapa petak segaris di belakang target untuk 'behind' (bawaan 1). */
  | { e: 'kill'; who: Who; n?: number; allies?: true; depth?: number }
  | { e: 'push'; who: Who; dist: number; n?: number; from?: 'target'; inward?: true } // from: menjauh dari sasaran, bukan dari penyerang; inward: ditarik mendekati penyerang
  /** Tarik musuh terdekat dalam `range` (garis lurus/diagonal) ke sebelah bidak ini. */
  | { e: 'pull'; range: number }
  /** `illusion` = Beku lewat ilusi (ditolak yang kebal Ilusi, bukan yang kebal Beku). */
  | { e: 'freeze'; who: Who; turns: number; n?: number; illusion?: true; chain?: true }
  /** Korban tidak bisa menangkap lagi selamanya (masih bisa bergerak). */
  | { e: 'disarm'; who: Who | 'self' } // self: cacat sesudah memakai jurus
  | { e: 'seal'; who: Who } // jurus dan pasif target disegel selamanya
  /** Bingung: selama `turns` giliran pemiliknya, gerakannya nyasar ke petak sah lain. */
  | { e: 'confuse'; who: Who; turns: number }
  | { e: 'burn'; who: Who; n?: number; black?: true; poison?: true }
  /** 'ally' = satu sekutu di sebelahnya (yang paling berharga). */
  | { e: 'shield'; who: 'self' | 'nearSelf' | 'ally'; turns: number }
  | { e: 'counter'; turns: number }
  /** Kabur: selama `turns` giliran, saat diserang ia lari ke petak diagonal acak. */
  | { e: 'escape'; turns: number }
  /** Salin jurus target untuk 1× pemakaian. */
  | { e: 'copy' }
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
  /** Menembus target: mendarat 1 petak di belakangnya, kalau kosong. */
  | { e: 'through' }
  | { e: 'selfFreeze'; turns: number }
  | { e: 'selfImmune'; turns: number }
  /** Korban tidak bisa dihidupkan kembali oleh efek apa pun. */
  | { e: 'noRevive' }
  /** Hidupkan sekutu yang gugur: 'pawn' di sebelah bidak ini, 'piece' (bukan Ratu/Raja) di dekat petak awalnya. */
  | { e: 'revive'; what: 'pawn' | 'piece' | 'chosen' }
  /** Korban (bukan Ratu/Raja) pindah ke pihak penyerang selamanya. */
  | { e: 'convert'; who: Who }
  /** Bidak ini ikut mati. */
  | { e: 'die' }
  /** Kage Bunshin: klon di petak kosong sebelahnya, bertahan `turns` giliran. */
  | { e: 'clone'; turns: number };

export interface Attack {
  hit: Hit;
  effects?: Effect[];
  /** Biaya energi yang ditetapkan manual; menggantikan hitungan otomatis. */
  cost?: number;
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
  | { p: 'revive'; needPawn?: true; after?: number; backRank?: true } // needPawn: hanya kalau sudah ada Pion lawan yang gugur
  /** Tangkapan pertama ke bidak ini membunuh 1 Pion sekutu (atau, dengan `near`, sekutu mana pun di sebelahnya) sebagai gantinya. */
  | { p: 'scapegoat'; near?: true }
  /** Musuh di sebelah bidak ini tidak bisa memakai Serangan 3. */
  | { p: 'hush' }
  /** Pion musuh tidak bisa masuk ke petak di sebelah bidak ini. */
  | { p: 'pawnAura' }
  | { p: 'burnAttacker'; poison?: true }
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
  | { p: 'medic'; every: number; self?: true }
  /** Kemampuan yang dipakai dengan mengklik bidaknya sendiri (atau sekutu sasaran); sekali per pertandingan. */
  | { p: 'shout' } | { p: 'veil'; turns: number } | { p: 'swap'; with: 'king' | 'any' } | { p: 'exchange' } | { p: 'twice' } | { p: 'sage' }
  /** Maju (tanpa menangkap) lebih jauh: +1 per tangkapan (`momentum`), atau 2 petak setelah 2 sekutu gugur beruntun (`surge`). */
  | { p: 'momentum' } | { p: 'surge' }
  /** Sekutu `ally` dalam `range` petak mendapat +1 jarak maju. */
  | { p: 'teacher'; ally: string; range: number }
  /** Petak yang baru ditinggalkan ditandai (maks `max`); boleh teleport ke sana. */
  | { p: 'marks'; max: number }
  /** Kebal pertama kali saja, per jenis status. */
  | { p: 'firstImmune'; to: Status[] }
  | { p: 'absorbShot' }
  /** Penyerang yang pernah gagal mengalahkannya tidak bisa mengenainya lagi. */
  | { p: 'sharingan' }
  /** Return by Death: aksi yang membunuhnya dibatalkan dan lawan memilih aksi lain. */
  | { p: 'rewind' }
  /** Musuh Beku di sebelahnya mati setelah 2 giliran beku. */
  | { p: 'absoluteZero' }
  /** Bakar-nya bisa gagal (lempar koin) melawan pengguna air. */
  | { p: 'rain' }
  /** Terbakar = tidak bisa bergerak 2 giliran. */
  | { p: 'sunWeak' }
  /** Serangan 2 terkunci sampai ia pernah selamat dari serangan. */
  | { p: 'eyepatch' }
  /** Informasi tersembunyi dari lawan di layar: wujud, nama di Death Note, hitung mundur kemampuan. */
  | { p: 'disguise' } | { p: 'secret' } | { p: 'poker' }
  /** Melihat yang disembunyikan lawan dalam `range` petak. */
  | { p: 'sense'; range: number }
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
  | { p: 'grief'; turns: number; any?: true } // any: sekutu mana pun, tidak harus di sebelahnya
  /** Serangan hanya bisa dipakai sekali tiap `turns` giliran. */
  | { p: 'cooldown'; turns: number; only?: number } // only: hanya Serangan itu yang menunggu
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

/** Banyaknya korban/sasaran yang dihitung untuk tiap jangkauan efek kalau `n` tidak dibatasi. */
const REACH: Record<Who, number> = { target: 1, nearTarget: 2, behind: 1, nearSelf: 2, area3Target: 4, area3Self: 3, area5Self: 6, path: 2 };

/** Nilai kekuatan satu serangan: makin besar makin mahal. */
function power({ hit, effects = [] }: Attack): number {
  let score = 0;
  // Cara mengenai: menyerang dari jauh tanpa berpindah lebih aman daripada menangkap lewat gerak.
  if (hit.kind === 'dash' || hit.kind === 'leap') score += 1;
  if (hit.kind === 'shoot') score += (hit.kill === false ? 0 : 1) + (hit.range >= 5 ? 1 : 0) + (hit.pierce ? Math.min(2, hit.pierce) : 0);
  if (hit.kind === 'pull') score += hit.kill === false ? 0.5 : 2;
  if (hit.kind === 'zone') score += 2;
  // Menangkap di tempat: aman, dan tiap korban tambahan menambah nilai.
  if (hit.kind === 'near' && hit.kill !== false) score += hit.count - 0.5;
  for (const effect of effects) {
    const reach = 'who' in effect && effect.who !== 'self' && effect.who !== 'ally' ? Math.min(('n' in effect && effect.n) || 99, REACH[effect.who]) : 1;
    switch (effect.e) {
      case 'kill': score += reach * (effect.depth ?? 1) - (effect.allies ? 1 : 0); break;
      case 'push': score += effect.dist >= 7 ? 2.5 : 0.5; break;
      case 'pull': score += 0.75; break;
      case 'freeze': score += effect.turns * 0.5 + (reach - 1) * 0.5; break;
      case 'burn': score += reach * 0.75 + 0.25; break;
      case 'shield': score += effect.who === 'nearSelf' ? 2 : 1; break;
      case 'counter': score += 1; break;
      case 'disarm': score += effect.who === 'self' ? -3 : 2; break;
      case 'seal': score += 2; break;
      case 'again': case 'strip': score += 1; break;
      case 'revive': score += effect.what === 'pawn' ? 2 : 4; break;
      case 'convert': score += 4; break;
      case 'selfFreeze': score -= effect.turns * 0.5; break;
      case 'selfImmune': score += 1; break;
      case 'die': score -= 4; break;
      case 'clone': score += 1.5; break;
      default: score += 0.5; // cleanse, allyStep, return, stepBack, noRevive
    }
  }
  return score;
}

/**
 * Biaya energi sebuah serangan sesuai kekuatannya. Tangkapan biasa dan Serangan 1 (otomatis saat menangkap) selalu gratis,
 * Serangan 2 = 5–8, Serangan 3 = 10–15 (kecuali Peniru Kakashi). `cooled` = karakternya sudah dibatasi cooldown, jadi 1 lebih murah.
 */
export function attackCost(attack: Attack, tier: number, cooled = false): number {
  if (tier === 0) return 0;
  // Peniru Kakashi murah: ia masih membayar energi jurus yang dipinjam.
  if (attack.hit.kind === 'copy') return attack.cost ?? 1;
  // Batas bawah tinggi supaya jurus tidak bisa dipakai bertubi-tubi: Serangan 2 minimal 5, Serangan 3 minimal 10.
  const [min, max, bonus] = tier === 1 ? [5, 8, 4] : [10, 15, 7];
  const score = Math.round(power(attack)) - (cooled ? 1 : 0);
  return Math.max(min, attack.cost ?? Math.min(max, score + bonus));
}
