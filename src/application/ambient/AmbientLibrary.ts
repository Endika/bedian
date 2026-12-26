import type { AmbientScript } from '../../domain/ambient/AmbientScript';

export interface AmbientLibrary {
  scripts(): Promise<readonly AmbientScript[]>;
}
