// node server/index.ts --memory : untuk uji lokal, ruangan hilang saat server berhenti.
import { createGameServer } from './app.ts';
import { pgStore } from './store.ts';
import { memoryStore } from '../scripts/memory-store.ts';

const database = process.env.DATABASE_URL;
const memory = process.argv.includes('--memory');
if (!memory && !database) throw new Error('DATABASE_URL belum diisi.');

const { http } = createGameServer(memory ? memoryStore() : await pgStore(database!));
const port = Number(process.env.PORT ?? 54321);
http.listen(port, '127.0.0.1', () => console.log(`Server online di http://127.0.0.1:${port}`));
