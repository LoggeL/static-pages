/** Game engine: state machine, input, camera and everything in between. */
import type { GameDeps } from '../core/types';
import { Game } from './game';

export function createGame(deps: GameDeps): void {
  new Game(deps);
}
