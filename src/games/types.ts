import type { GameId, SkillId } from '../progress/types';

/**
 * Every game is pure logic plus a view. The logic never reads the clock, the screen or
 * `Math.random`: the same config, seed and inputs give the same game, so a test can play it.
 */
export interface GameModule<State, Input, Config> {
  id: GameId;
  create(config: Config, seed: number): State;
  /** Pure and deterministic: returns a new state, never changes the one it gets. */
  step(state: State, input: Input, dt: number): State;
  /** Skills the player has shown in this game, not assumed from reading or answers. */
  skills(state: State): SkillId[];
}
