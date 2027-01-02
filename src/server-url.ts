const url = import.meta.env.VITE_SERVER_URL as string | undefined;

/** Alamat lengkap server online tanpa garis miring di akhir; kosong kalau belum diatur. Di komputer sendiri isinya jalur (/server). */
export const server = url ? new URL(url, globalThis.location?.href).href.replace(/\/+$/, '') : '';
