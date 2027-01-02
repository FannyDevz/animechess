// Akun pemain: masuk dengan Google atau kode sekali pakai lewat email. Tidak ada kata sandi yang disimpan.
import { createHmac } from 'node:crypto';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { getMigrations } from 'better-auth/db/migration';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import { emailOTP } from 'better-auth/plugins';
import pg from 'pg';
import type { IncomingMessage } from 'node:http';
import { limiter } from './limit.ts';
import type { Ladder } from './ladder.ts';

export type MemoryTables = Record<string, any[]>;

export interface AccountConfig {
  /** Alamat publik server ini; bagian jalurnya (misalnya /server) ikut dipakai. */
  url: string;
  /** Alamat game yang boleh memakai akun; boleh memakai *. */
  origins: string[];
  secret: string;
  /** Kosong: disimpan di memori, hanya untuk uji lokal. */
  database?: string;
  /** Isi tabel untuk akun di memori, supaya server demo bisa menyimpannya. */
  memory?: MemoryTables;
  google?: { clientId: string; clientSecret: string };
  sendCode?: (email: string, code: string) => Promise<void>;
  ladder?: Pick<Ladder, 'rename' | 'forget'>;
}

const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,18}[\p{L}\p{N}]$/u;
export const cleanName = (input: unknown): string | null => {
  const name = typeof input === 'string' ? input.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
  return NAME.test(name) ? name : null;
};

export async function createAccounts(config: AccountConfig) {
  const pool = config.database ? new pg.Pool({ connectionString: config.database, max: 5, connectionTimeoutMillis: 5000 }) : null;
  pool?.on('error', (e) => console.error(e));
  const mayMail = limiter(5, 3_600_000); // per alamat, supaya server tidak dipakai membanjiri kotak surat orang
  const unsent = new Map<string, APIError>();
  const memory: MemoryTables = config.memory ?? { user: [], session: [], account: [], verification: [] };
  /** Id akun yang memakai nama ini; huruf besar dan kecil dianggap sama. */
  const findByName = async (input: string): Promise<string | null> => {
    const name = cleanName(input);
    if (!name) return null;
    if (pool) return (await pool.query('select id from "user" where lower(name) = lower($1)', [name])).rows[0]?.id ?? null;
    return memory.user.find((u) => u.name.toLowerCase() === name.toLowerCase())?.id ?? null;
  };
  const freshName = async () => {
    for (;;) {
      const name = `Player ${Math.floor(100_000 + Math.random() * 900_000)}`;
      if (!(await findByName(name))) return name;
    }
  };
  const base = new URL(config.url);
  const options = {
    appName: 'AniChess',
    baseURL: base.origin,
    basePath: `${base.pathname.replace(/\/+$/, '')}/auth`,
    secret: config.secret,
    database: pool ?? memoryAdapter(memory),
    trustedOrigins: config.origins,
    telemetry: { enabled: false },
    // Alamat IP diisi app.ts; isian dari pemain selalu ditimpa.
    // Pustakanya mematikan pemeriksaan situs asal saat tes; ditulis tegas supaya tes dan server tayang sama.
    advanced: { ipAddress: { ipAddressHeaders: ['x-client-ip'] }, disableOriginCheck: false },
    // Cek masuk terjadi di tiap halaman, dan banyak pemain seluler berbagi satu alamat.
    rateLimit: { enabled: true, window: 60, max: 60, customRules: { '/get-session': false } },
    socialProviders: config.google ? { google: config.google } : {},
    user: { // Jejak permainan dihapus lebih dulu: kalau gagal, akunnya juga tidak jadi dihapus.
      deleteUser: { enabled: true, beforeDelete: async (user) => config.ladder?.forget(user.id) } },
    databaseHooks: {
      user: {
        // Nama asli dan foto dari Google tidak dipakai: pemain memilih nama tampilnya sendiri.
        create: { before: async (user) => ({ data: { ...user, name: await freshName(), image: null } }) },
        update: {
          before: async (user, ctx) => {
            const data = { ...user, image: null };
            if (data.name !== undefined) {
              const name = cleanName(data.name);
              if (!name) throw new APIError('BAD_REQUEST', { code: 'INVALID_NAME', message: 'Nama tidak valid.' });
              const owner = await findByName(name);
              if (owner && owner !== ctx?.context.session?.user.id) throw new APIError('CONFLICT', { code: 'NAME_TAKEN', message: 'Nama sudah dipakai.' });
              data.name = name;
            }
            return { data };
          },
          after: async (user) => config.ladder?.rename(user.id, user.name),
        },
      },
    },
    hooks: {
      // Pustakanya menelan kegagalan kirim; tanpa ini pemain menunggu kode yang tidak pernah datang.
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/email-otp/send-verification-otp') return;
        const email = String(ctx.body?.email).toLowerCase();
        const error = unsent.get(email);
        unsent.delete(email);
        if (error) throw error;
      }),
    },
    plugins: config.sendCode
      ? [
          emailOTP({
            expiresIn: 600,
            storeOTP: 'hashed',
            async sendVerificationOTP({ email, otp, type }) {
              if (type !== 'sign-in') return;
              if (!mayMail(email)) return void unsent.set(email, new APIError('TOO_MANY_REQUESTS', { message: 'Terlalu banyak kode untuk email ini.' }));
              await config.sendCode!(email, otp).catch((e) => {
                console.error(e);
                unsent.set(email, new APIError('BAD_GATEWAY', { code: 'MAIL_FAILED', message: 'Email gagal dikirim.' }));
              });
            },
          }),
        ]
      : [],
  } satisfies BetterAuthOptions;
  const auth = betterAuth(options);
  if (pool) await (await getMigrations(auth.options)).runMigrations();
  await pool?.query('create unique index if not exists user_name_unique on "user" (lower(name))');
  return {
    handle: toNodeHandler(auth),
    /** Akun pengirim permintaan, atau null untuk tamu. */
    async userOf(req: IncomingMessage) {
      if (!req.headers.cookie) return null;
      const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      return session && { id: session.user.id, name: session.user.name };
    },
    findByName,
    async namesOf(ids: string[]): Promise<Map<string, string>> {
      const rows = pool ? (await pool.query('select id, name from "user" where id = any($1)', [ids])).rows as { id: string; name: string }[] : memory.user.filter((u) => ids.includes(u.id));
      return new Map(rows.map((u) => [u.id, u.name]));
    },
    /** Tanda tangan yang hanya bisa dibuat server ini. */
    sign: (text: string) => createHmac('sha256', config.secret).update(text).digest('hex'),
    methods: { google: !!config.google, email: !!config.sendCode },
    /** Alamat yang boleh mengirim cookie akun. */
    allows: (origin: string) => config.origins.some((o) => new RegExp(`^${o.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`).test(origin)),
    close: () => pool?.end(),
  };
}
export type Accounts = Awaited<ReturnType<typeof createAccounts>>;
