// Menyalin engine Stockfish (versi lite, 1 thread) ke public/ supaya bisa dimuat sebagai Web Worker.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/engine', { recursive: true });
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  copyFileSync(`node_modules/stockfish/bin/${file}`, `public/engine/${file}`);
}
copyFileSync('node_modules/stockfish/Copying.txt', 'public/engine/Copying.txt');
