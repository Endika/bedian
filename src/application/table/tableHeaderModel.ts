import type { GmMode } from '../../domain/campaign/tableSettings';
import type { CampaignRole } from '../campaign/CampaignAccess';

export type HeaderItem = 'scenes' | 'day' | 'session' | 'ending' | 'sound' | 'manage';

export type HeaderModel = {
  /** The name of the menu, or null while the person's role is not known. */
  menu: 'Máster' | 'Mesa' | null;
  /** The header names the scene and leads to the next one: only whoever holds the game master's role sees scenes. */
  scenes: boolean;
  /** The menu has «Ayudar al máster», to force the next scene of an adventure the AI runs. */
  help: boolean;
  items: readonly HeaderItem[];
};

type Seating = { role: CampaignRole | null; gmMode: GmMode | null; quick: boolean };

const PLAYER: HeaderModel = {
  menu: 'Mesa',
  scenes: false,
  help: false,
  items: ['day', 'sound', 'session', 'manage'],
};

/** What the header of the table offers to a person, by their role and by who runs the game. */
export function tableHeaderModel({ role, gmMode, quick }: Seating): HeaderModel {
  if (quick) return { ...PLAYER, items: ['sound'] };
  if (role === null) return { menu: null, scenes: false, help: false, items: [] };
  if (role === 'player') return PLAYER;
  if (gmMode === 'ia') {
    return {
      menu: 'Máster',
      scenes: false,
      help: true,
      items: ['day', 'session', 'ending', 'sound', 'manage'],
    };
  }
  return {
    menu: 'Máster',
    scenes: true,
    help: false,
    items: ['scenes', 'day', 'session', 'ending', 'sound', 'manage'],
  };
}

export const NEXT_SCENE_LABEL = 'Ir a la siguiente';
export const SCENES_LABEL = 'Escenas y lugares';
export const HELP_TITLE = 'Ayudar al máster';
export const FORCE_NEXT_LABEL = 'Forzar la siguiente escena';
export const FORCE_NEXT_CANCEL = 'Mejor no';
export const FORCE_NEXT_TITLE = '¿Forzar la siguiente escena?';
export const FORCE_NEXT_BODY =
  'Esto te desvela parte de la aventura: el grupo viajará ya a la siguiente escena y dejarás de descubrirla jugando. Si prefieres que sea una sorpresa, deja que sea el máster quien decida cuándo.';
