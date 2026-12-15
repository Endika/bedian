import type { AmbientScript } from '../../domain/ambient/AmbientScript';

/** The background characters a game master may place, in the language of the table. */
export interface AmbientLibrary {
  scripts(): Promise<readonly AmbientScript[]>;
}
