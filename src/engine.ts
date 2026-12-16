import { tr } from './i18n';
import { parseBestMove, type BotMove, type Search } from './bot';

export function createEngine(): Search {
  const worker = new Worker(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`);
  let pending: { resolve: (m: BotMove) => void; reject: (e: Error) => void } | null = null;
  let failure: Error | null = null;
  // Stockfish hanya bisa mencari satu posisi dalam satu waktu, jadi permintaan diantre.
  let queue: Promise<unknown> = Promise.resolve();

  worker.onmessage = (event) => {
    const line = String(event.data);
    if (!line.startsWith('bestmove')) return;
    const move = parseBestMove(line);
    if (move) pending?.resolve(move);
    else pending?.reject(new Error(`Jawaban engine tidak dikenal: ${line}`));
    pending = null;
  };
  worker.onerror = () => {
    failure = new Error(tr('The Stockfish engine failed to load.', 'Engine Stockfish gagal dimuat.'));
    pending?.reject(failure);
    pending = null;
  };
  worker.postMessage('uci');

  return (fen, level) => {
    const result = queue.then(
      () =>
        new Promise<BotMove>((resolve, reject) => {
          if (failure) return reject(failure);
          pending = { resolve, reject };
          worker.postMessage(`setoption name Skill Level value ${level.skill}`);
          worker.postMessage(`position fen ${fen}`);
          worker.postMessage(`go depth ${level.depth} movetime 5000`);
        }),
    );
    queue = result.catch(() => undefined);
    return result;
  };
}
