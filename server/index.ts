// node server/index.ts --memory : untuk uji lokal. Ruangan dan akun hilang saat server berhenti, kode email dicetak di sini.
import { createAccounts } from './accounts.ts';
import { createGameServer } from './app.ts';
import { mailer } from './mail.ts';
import { pgStore } from './store.ts';
import { memoryStore } from '../scripts/memory-store.ts';

const env = process.env;
const memory = process.argv.includes('--memory');
if (!memory && !env.DATABASE_URL) throw new Error('DATABASE_URL belum diisi.');

const LOCAL = ['localhost:*', '127.0.0.1:*', '192.168.*', '10.*'].flatMap((host) => [`http://${host}`, `https://${host}`]);
const url = env.PUBLIC_URL ?? (memory ? 'http://localhost:5173/server' : undefined);
const origins = env.GAME_ORIGINS?.split(',').map((o) => o.trim()) ?? (memory ? LOCAL : undefined);
const secret = env.AUTH_SECRET ?? (memory ? 'hanya-untuk-uji-lokal-bukan-rahasia' : undefined);
const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : undefined;
const sendCode = env.SMTP_URL && env.MAIL_FROM
  ? mailer(env.SMTP_URL, env.MAIL_FROM)
  : memory ? async (email: string, code: string) => console.log(`Kode masuk untuk ${email}: ${code}`) : undefined;

// Tanpa pengaturan akun yang lengkap, permainan tetap jalan dan semua orang bermain sebagai tamu.
const store = memory ? memoryStore() : await pgStore(env.DATABASE_URL!);
const accounts = url && origins && secret && (google || sendCode)
  ? await createAccounts({ url, origins, secret, google, sendCode, admins: env.ADMIN_EMAILS?.split(','), ladder: store, database: memory ? undefined : env.DATABASE_URL })
  : null;

const { http } = createGameServer(store, {
  base: url ? new URL(url).pathname.replace(/\/+$/, '') : '',
  accounts,
});
const port = Number(env.PORT ?? 54321);
http.listen(port, '127.0.0.1', () => console.log(`Server online di http://127.0.0.1:${port}, akun ${accounts ? JSON.stringify(accounts.methods) : 'mati'}`));
