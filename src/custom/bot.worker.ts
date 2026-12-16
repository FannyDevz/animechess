import { BOT_LEVELS, chooseAction } from './bot';
import type { State } from './engine';

self.onmessage = (event: MessageEvent<{ state: State; level: number; round: number }>) => {
  const { state, level, round } = event.data;
  const action = chooseAction(state, BOT_LEVELS.find((l) => l.id === level)!);
  self.postMessage({ action, round });
};
