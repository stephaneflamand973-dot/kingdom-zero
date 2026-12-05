// Garde-fou des tests : avancer une partie terminée (joueur mort) ne simule plus rien.
// Un test qui le fait passerait sur un monde figé ; on le fait échouer avec un message clair.
import { kernelHooks } from '../src/engine';

kernelHooks.onFrozenAdvance = (state, minutes) => {
  throw new Error(`Le test fait avancer de ${Math.round(minutes / 60)} h une partie terminée (« ${state.gameOver} ») : le monde est figé. `
    + 'Garde le joueur en vie (besoins, liveDays) ou fais tourner le monde en observateur (state.observer = true).');
};
