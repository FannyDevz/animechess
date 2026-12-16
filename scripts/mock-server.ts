// Server tiruan untuk mencoba mode online tanpa Supabase (tanpa realtime; web memakai cadangan 8 detik).
import { createServer } from 'node:http';
import { handle } from '../supabase/functions/game/logic.ts';
import { memoryStore } from './memory-store.ts';

const store = memoryStore();
createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method !== 'POST') return void res.writeHead(req.method === 'OPTIONS' ? 204 : 404).end();
  let body = '';
  for await (const chunk of req) body += chunk;
  const result = await handle(JSON.parse(body), store);
  res.writeHead(result.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(result.body));
}).listen(54321, '127.0.0.1', () => console.log('Server tiruan di http://127.0.0.1:54321'));
