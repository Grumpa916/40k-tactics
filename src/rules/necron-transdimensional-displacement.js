import { necronId } from './necron-reanimation.js';

export function canUseTransdimensionalDisplacement(state, unit) {
  return state?.battle?.status === 'active' && state.phase === 'movement' &&
    unit?.ownerId === (state.activePlayer ?? state.battle?.activePlayerId) &&
    unit?.status === 'deployed' &&
    necronId(state, unit) === 'necrons:transcendent-ctan';
}
