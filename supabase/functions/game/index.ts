import { createClient } from '@supabase/supabase-js';
import { handle, type Row, type Store } from './logic.ts';

// Proyek baru memakai SUPABASE_SECRET_KEYS; yang lama masih SERVICE_ROLE_KEY.
const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
const secret = secretKeys ? JSON.parse(secretKeys).default : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false } });

const COLUMNS = 'id, mode, moves, white_hash, black_hash, white_hero, black_hero, white_lineup, black_lineup, variant, resigned, version';

const store: Store = {
  async create(seats) {
    const { data, error } = await db.from('games').insert(seats).select(COLUMNS).single();
    if (error) throw error;
    return data as Row;
  },
  async get(id) {
    const { data, error } = await db.from('games').select(COLUMNS).eq('id', id).maybeSingle();
    if (error) throw error;
    return data as Row | null;
  },
  async update(id, version, patch) {
    const { data, error } = await db.from('games').update(patch).eq('id', id).eq('version', version)
      .select(COLUMNS).maybeSingle();
    if (error) throw error;
    return data as Row | null;
  },
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return Response.json({ error: 'Gunakan POST.' }, { status: 405, headers: cors });
  try {
    const result = await handle(await req.json().catch(() => null), store);
    if (result.status === 200 && result.changed) {
      // Pesan hanya "ada perubahan"; pemain lalu mengambil data lewat fungsi ini.
      const channel = db.channel(`game:${result.body.id}`);
      await channel.httpSend('changed', {}).catch((e) => console.error(e));
      await db.removeChannel(channel);
    }
    return Response.json(result.body, { status: result.status, headers: cors });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Server bermasalah.' }, { status: 500, headers: cors });
  }
});
