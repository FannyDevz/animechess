import fs from 'node:fs';
import { defineConfig } from 'vite';

const https = fs.existsSync('.cert/key.pem') && fs.existsSync('.cert/cert.pem')
  ? { key: fs.readFileSync('.cert/key.pem'), cert: fs.readFileSync('.cert/cert.pem') }
  : undefined;

/** Layar loading di tiap halaman; gayanya ikut di HTML supaya tampil sebelum CSS dan script selesai dimuat. */
const loader = {
  name: 'loader',
  transformIndexHtml: (html: string) => html
    .replace('</head>', `<style>
      html { background: #1c0e3d; }
      #loader { position: fixed; inset: 0; z-index: 100; display: grid; place-content: center; justify-items: center; gap: 20px; background: #1c0e3d; transition: opacity .2s; animation: loader-gone 0s 10s forwards; }
      /* Kalau script gagal dimuat, halaman tetap terbuka. */
      @keyframes loader-gone { to { visibility: hidden; } }
      #loader.done { pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .25s, visibility 0s .25s; }
      #loader[hidden] { display: none; }
      #loader img { border-radius: 22%; }
      #loader i { width: 120px; height: 6px; overflow: hidden; border-radius: 3px; background: #42238b; }
      #loader i::after { content: ''; display: block; width: 40%; height: 100%; border-radius: 3px; background: #f6c065; animation: loading 1s ease-in-out infinite alternate; }
      @keyframes loading { to { translate: 150%; } }
      @media (prefers-reduced-motion: reduce) { #loader i::after { width: 100%; animation: none; } }
    </style></head>`)
    .replace('<body>', '<body><div id="loader" role="status" aria-label="Loading"><img src="/logo.png" alt="" width="96" height="96" /><i></i></div>'),
};

const SITE = 'https://anichess.fanny.dev';
const INVITE = ['You are invited to a chess game', 'Open the link to take your seat. No account needed.'];
/** Kartu yang tampil saat link dibagikan. Link room memakai kalimat undangan. */
const CARDS: Record<string, string[]> = {
  '/normal.html': INVITE,
  '/custom.html': INVITE,
  '/katalog.html': ['Anime Chess heroes', 'Read and try the skills of every hero.'],
};
const shareCard = {
  name: 'share-card',
  transformIndexHtml(html: string, { path }: { path: string }) {
    const [title, text] = CARDS[path] ?? ['Anime Chess', 'Play normal chess, or a mode where every piece has its own skill. Against the computer, a friend, or players online.'];
    const tags = { 'og:type': 'website', 'og:site_name': 'Anime Chess', 'og:title': title, 'og:description': text, 'og:url': SITE + path.replace('index.html', ''), 'og:image': `${SITE}/share.jpg`, 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': 'Anime Chess logo next to a chess board' };
    return html.replace('</head>', `<meta name="description" content="${text}" />
    ${Object.entries(tags).map(([name, content]) => `<meta property="${name}" content="${content}" />`).join('\n    ')}
    <meta name="twitter:card" content="summary_large_image" />
  </head>`);
  },
};

export default defineConfig({
  plugins: [loader, shareCard],
  // Lewat alamat yang sama dengan halamannya, supaya cookie akun terkirim dan HP di jaringan yang sama ikut bisa.
  server: { https, proxy: { '/server': { target: 'http://127.0.0.1:54321', ws: true } } },
  preview: { https },
  build: { rollupOptions: { input: { menu: 'index.html', normal: 'normal.html', custom: 'custom.html', katalog: 'katalog.html', admin: 'admin.html' } } },
});
