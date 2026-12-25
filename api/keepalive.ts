// Dipanggil Vercel Cron sekali sehari (vercel.json): menulis ke database supaya Supabase tidak dijeda.
declare const process: { env: Record<string, string | undefined> };

export async function GET(): Promise<Response> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return new Response('Variabel Supabase belum diisi.', { status: 500 });
  const res = await fetch(`${url}/rest/v1/rpc/keepalive`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: '{}',
  });
  // Status gagal supaya terlihat di log cron Vercel.
  return new Response(await res.text(), { status: res.ok ? 200 : 502 });
}
