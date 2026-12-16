import type { Row, Store } from '../supabase/functions/game/logic.ts';

/** Pengganti database untuk tes dan uji lokal. */
export function memoryStore(): Store {
  const rows = new Map<string, Row>();
  return {
    async create(room) {
      const row: Row = { id: crypto.randomUUID(), moves: [], resigned: null, version: 0, ...room };
      rows.set(row.id, row);
      return structuredClone(row);
    },
    async get(id) {
      const row = rows.get(id);
      return row ? structuredClone(row) : null;
    },
    async update(id, version, patch) {
      const row = rows.get(id);
      if (!row || row.version !== version) return null;
      Object.assign(row, patch);
      return structuredClone(row);
    },
  };
}
