// npm run demo : server lokal berisi pemain, nilai, riwayat, dan teman palsu. Semuanya di memori dan hilang saat dihentikan,
// kecuali akun sungguhan: itu disimpan di SAVED supaya nama dan status masuknya tetap setelah server dinyalakan ulang.
// Akun baru yang masuk (Google atau email) langsung diberi riwayat dan teman juga.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { WebSocket } from 'ws';
import { Chess } from 'chess.js';
import { createAccounts, type MemoryTables } from '../server/accounts.ts';
import { createGameServer } from '../server/app.ts';
import { advance, legalActions, newGame } from '../src/custom/engine.ts';
import type { Mode } from '../supabase/functions/game/logic.ts';
import { memoryStore } from './memory-store.ts';

const PORT = Number(process.env.PORT ?? 54321);
const BASE = `127.0.0.1:${PORT}/server`;
const ORIGIN = 'http://localhost:5199';
const TESTER = 'penguji@contoh.test';
const DAY = 86_400_000;

// Termasuk nama paling pendek, paling panjang (20 huruf), dan huruf non-Latin.
const NAMES = ['Penguji', 'Abi', 'Wijayakusumaningrat7', 'Muhammad Al-Fatih 99', 'さくら Haruno', 'Ömer Yıldız', 'Nadia', 'Raka_Pratama', 'Bu.Sari', 'Kevin-01'];
const FILLER = ['Dimas', 'Putri', 'Bagus', 'Ayu', 'Fajar', 'Lestari', 'Gilang', 'Intan', 'Yoga', 'Mega'];
while (NAMES.length < 60) NAMES.push(`${FILLER[NAMES.length % 10]} ${NAMES.length}`);

let seed = 7; // acak tetap, supaya datanya sama tiap dijalankan
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

const { PUBLIC_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
const codes = new Map<string, string>();
const store = memoryStore();

const SAVED = 'node_modules/.cache/demo-accounts.json'; // berisi sesi masuk: jangan dipindah ke folder yang ikut git
const tables: MemoryTables = { user: [], session: [], account: [], verification: [] };
try {
  const DATE = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/;
  Object.assign(tables, JSON.parse(readFileSync(SAVED, 'utf8'), (_, v) => (typeof v === 'string' && DATE.test(v) ? new Date(v) : v)));
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Akun tersimpan tidak terbaca, mulai kosong.', e);
}
let written = '';
function saveAccounts() {
  const user = tables.user.filter((u) => !u.email.endsWith('@contoh.test'));
  const own = (rows: { userId: string }[]) => rows.filter((r) => user.some((u) => u.id === r.userId));
  const text = JSON.stringify({ user, session: own(tables.session), account: own(tables.account) });
  if (text === written) return;
  mkdirSync('node_modules/.cache', { recursive: true });
  writeFileSync(SAVED, text, { mode: 0o600 });
  written = text;
}
const accounts = await createAccounts({
  url: PUBLIC_URL ?? 'http://localhost:5199/server',
  origins: ['localhost:*', '127.0.0.1:*', '192.168.*', '10.*'].flatMap((host) => [`http://${host}`, `https://${host}`]),
  secret: 'hanya-untuk-uji-lokal-bukan-rahasia',
  google: GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET ? { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET } : undefined,
  admins: [TESTER, ...(process.env.ADMIN_EMAILS?.split(',') ?? [])],
  ladder: store,
  memory: tables,
  sendCode: async (email, code) => {
    codes.set(email, code);
    if (ready) console.log(`Kode masuk untuk ${email}: ${code}`);
  },
});
let ready = false;
const filled = new Map<string, Promise<void>>();
const { http } = createGameServer(store, {
  base: '/server',
  accounts: {
    ...accounts,
    async userOf(req) {
      const user = await accounts.userOf(req);
      if (!ready || !user) return user;
      if (!filled.has(user.id)) filled.set(user.id, fill(user));
      await filled.get(user.id);
      return user;
    },
  },
});
await new Promise<void>((ok) => http.listen(PORT, '127.0.0.1', ok));

const players = await Promise.all(NAMES.map(async (name, i) => {
  let cookie = '';
  const send = async (path: string, body: object) => {
    const res = await fetch(`http://${BASE}${path}`, { method: 'POST', headers: { origin: ORIGIN, cookie, 'x-forwarded-for': `198.51.100.${i + 1}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${name} ${path}: ${res.status} ${await res.text()}`);
    for (const c of res.headers.getSetCookie()) cookie = c.split(';')[0];
  };
  const email = i ? `dummy${i}@contoh.test` : TESTER;
  await send('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
  await send('/auth/sign-in/email-otp', { email, otp: codes.get(email) });
  await send('/auth/update-user', { name });
  return { id: (await accounts.findByName(name))!, name, skill: random(), cookie: () => cookie };
}));
const [me, ...others] = players;
const friends = others.slice(0, 12);

/** Permainan acak yang sah, supaya riwayatnya bisa diputar ulang. */
function sample(mode: Mode): { moves: string[]; winner?: 'w' | 'b' | 'draw' } {
  const length = 10 + Math.floor(random() * 40);
  if (mode === 'normal') {
    const game = new Chess();
    while (!game.isGameOver() && game.history().length < length) game.move(pick(game.moves()));
    return { moves: game.history(), winner: game.isCheckmate() ? (game.turn() === 'w' ? 'b' : 'w') : game.isGameOver() ? 'draw' : undefined };
  }
  const moves: string[] = [];
  let state = newGame();
  while (!state.winner && moves.length < length) {
    const action = pick(legalActions(state));
    moves.push(JSON.stringify(action));
    state = advance(state, action);
  }
  return { moves, winner: state.winner ?? undefined };
}
const samples = { normal: Array.from({ length: 12 }, () => sample('normal')), custom: Array.from({ length: 12 }, () => sample('custom')) };

type Player = Pick<(typeof players)[number], 'id' | 'name' | 'skill'>;
async function played(mode: Mode, white: Player, black: Player | null, at: number, rated: boolean) {
  const edge = 0.5 + (white.skill - (black?.skill ?? 0.5)) * 0.8;
  const roll = random();
  const { moves, winner: onBoard } = pick(samples[mode]);
  const winner = onBoard ?? (roll < 0.08 ? 'draw' : random() < edge ? 'w' : 'b');
  const game = {
    mode, white_hero: null, black_hero: null, white_hash: 'contoh-w', black_hash: 'contoh-b', moves, at,
    winner, ended_by: onBoard === 'draw' || winner === 'draw' ? 'draw' : onBoard ? 'mate' : pick(['resign', 'resign', 'time', 'left'] as const), rated: rated && !!black,
    white_elo: await store.ratingOf(white.id, mode), black_elo: black && (await store.ratingOf(black.id, mode)),
    white_user: white.id, white_name: white.name, black_user: black?.id ?? null, black_name: black?.name ?? null,
  } as unknown as Parameters<typeof store.create>[0];
  await store.settle((await store.create(game)).id);
}

/** Riwayat, nilai, dan teman untuk satu akun. */
async function fill(user: { id: string; name: string }) {
  const me = { ...user, skill: 0.6 };
  for (const mode of ['normal', 'custom'] as const) {
    const mine = mode === 'normal' ? 26 : 9;
    for (let i = 0; i < mine; i++) {
      const at = Date.now() - (mine - i) * DAY * 0.7;
      await played(mode, me, i % 9 === 4 ? null : pick(others), at, i % 6 !== 3);
    }
  }
  for (const p of friends) {
    await store.befriend(me.id, p.id);
    await store.befriend(p.id, me.id);
  }
  for (const p of others.slice(12, 15)) await store.befriend(p.id, me.id);
  for (const p of others.slice(15, 17)) await store.befriend(me.id, p.id);
}

const now = Date.now();
for (const mode of ['normal', 'custom'] as const) {
  const total = mode === 'normal' ? 600 : 400;
  for (let i = 0; i < total; i++) {
    const white = pick(others);
    await played(mode, white, pick(others.filter((p) => p !== white)), now - DAY * (40 - (i * 38) / total), true);
  }
}

friends.slice(0, 7).forEach((p, i) => new WebSocket(`ws://${BASE}/live/${i < 4 ? 'online' : 'playing'}`, { origin: ORIGIN, headers: { cookie: p.cookie() } }).on('error', (e) => console.error(e)));

const REPORTS = [[20, 'cheat'], [20, 'cheat'], [20, 'quit'], [31, 'name'], [44, 'rude']] as const;
for (const [i, [target, reason]] of REPORTS.entries()) {
  const { recent } = await store.standings('normal', players[target].id);
  await store.report({ reporter: others[i].id, target: players[target].id, reason, game: recent[i]?.id ?? null });
}
await store.ban(players[50].id, { reason: 'Contoh: memakai mesin catur', until: now + 7 * DAY });

filled.set(me.id, fill(me));
await filled.get(me.id);
ready = true;
setInterval(saveAccounts, 1000);
console.log(`Server demo di http://127.0.0.1:${PORT}: ${players.length} pemain palsu. Masuk dengan ${TESTER}; kodenya muncul di sini. Google ${accounts.methods.google ? 'menyala' : 'mati'}.`);
