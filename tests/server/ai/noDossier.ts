import type { CreatureSource, TextModelPort } from '../../../src/server/ai/dossierPorts';

/** For the tests that never ask for a dossier: reaching the model or the compendium is a failure. */
export const noText: TextModelPort = {
  complete: async () => {
    throw new Error('the text model must not be asked');
  },
};

export const noCreatures: CreatureSource = {
  load: async () => {
    throw new Error('the creatures must not be read');
  },
};
