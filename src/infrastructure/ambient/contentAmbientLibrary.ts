import type { AmbientLibrary } from '../../application/ambient/AmbientLibrary';
import { loadAmbientScripts } from '../../content/ambient/index';

export const createContentAmbientLibrary = (load = loadAmbientScripts): AmbientLibrary => ({
  scripts: load,
});
