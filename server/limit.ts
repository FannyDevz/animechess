/** Pembatas sederhana: paling banyak `max` permintaan per kunci dalam satu jendela waktu. */
export function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; until: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, hit] of hits) if (hit.until <= now) hits.delete(k);
    const hit = hits.get(key);
    if (!hit || hit.until <= now) {
      hits.set(key, { count: 1, until: now + windowMs });
      return true;
    }
    return ++hit.count <= max;
  };
}
