import { tr } from './i18n';
import type { Chess, Color } from 'chess.js';

/** Giliran ditulis di bilah pemain yang melangkah. Kotak status yang isinya hanya itu cukup untuk pembaca layar. */
export function showTurn(color: Color, text: string) {
  for (const side of ['w', 'b']) document.querySelector(`#bar-${side} .turn-note`)!.textContent = side === color ? text : '';
  const status = document.getElementById('status')!;
  status.classList.toggle('turn-only', !!text && status.textContent === text);
}

/** `local`: dua pemain di satu layar, jadi disebut warnanya, bukan "Anda". */
type Rival = 'bot' | 'friend' | 'local';
const COLOR_NAME: Record<Color, string> = { w: tr('White', 'Putih'), b: tr('Black', 'Hitam') };

export const turnText = (turn: Color, player: Color, opponent: Rival) =>
  opponent === 'local' ? tr(`${COLOR_NAME[turn]}'s turn.`, `Giliran ${COLOR_NAME[turn]}.`)
  : turn === player ? tr('Your turn.', 'Giliran Anda.') : opponent === 'bot' ? tr('Bot is thinking…', 'Bot sedang berpikir…') : tr("Opponent's turn.", 'Giliran lawan.');

export function statusText(game: Chess, player: Color, opponent: Rival = 'bot'): string {
  const name = opponent === 'bot' ? 'Bot' : tr('Your opponent', 'Lawan');
  if (game.isCheckmate() && opponent === 'local') {
    const winner = COLOR_NAME[game.turn() === 'w' ? 'b' : 'w'];
    return tr(`Checkmate. ${winner} wins.`, `Skakmat. ${winner} menang.`);
  }
  if (game.isCheckmate()) return game.turn() === player ? tr(`Checkmate. ${name} wins.`, `Skakmat. ${name} menang.`) : tr('Checkmate. You win!', 'Skakmat. Anda menang!');
  if (game.isStalemate()) return tr('Draw: stalemate.', 'Seri: pat (tidak ada langkah sah).');
  if (game.isInsufficientMaterial()) return tr('Draw: not enough pieces to checkmate.', 'Seri: bidak tidak cukup untuk skakmat.');
  if (game.isThreefoldRepetition()) return tr('Draw: threefold repetition.', 'Seri: posisi berulang tiga kali.');
  if (game.isDraw()) return tr('Draw: 50-move rule.', 'Seri: aturan 50 langkah.');
  const check = game.isCheck() ? tr('Check! ', 'Skak! ') : '';
  return check + turnText(game.turn(), player, opponent);
}
