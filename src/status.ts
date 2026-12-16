import { tr } from './i18n';
import type { Chess, Color } from 'chess.js';

export function statusText(game: Chess, player: Color, opponent: 'bot' | 'friend' = 'bot'): string {
  const name = opponent === 'bot' ? 'Bot' : tr('Your friend', 'Teman');
  if (game.isCheckmate()) return game.turn() === player ? tr(`Checkmate. ${name} wins.`, `Skakmat. ${name} menang.`) : tr('Checkmate. You win!', 'Skakmat. Anda menang!');
  if (game.isStalemate()) return tr('Draw: stalemate.', 'Seri: pat (tidak ada langkah sah).');
  if (game.isInsufficientMaterial()) return tr('Draw: not enough pieces to checkmate.', 'Seri: bidak tidak cukup untuk skakmat.');
  if (game.isThreefoldRepetition()) return tr('Draw: threefold repetition.', 'Seri: posisi berulang tiga kali.');
  if (game.isDraw()) return tr('Draw: 50-move rule.', 'Seri: aturan 50 langkah.');
  const check = game.isCheck() ? tr('Check! ', 'Skak! ') : '';
  return check + (game.turn() === player ? tr('Your turn.', 'Giliran Anda.') : opponent === 'bot' ? tr('Bot is thinking…', 'Bot sedang berpikir…') : tr("Friend's turn.", 'Giliran teman.'));
}
