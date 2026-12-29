import type { AccountGateway } from '../application/account/AccountGateway';
import type { CopilotGateway } from '../application/ai/CopilotGateway';
import type { GmGateway } from '../application/ai/GmGateway';
import type { TownGateway } from '../application/ambient/TownGateway';
import type { AssetGateway } from '../application/assets/AssetGateway';
import type { AuthGateway } from '../application/auth/AuthGateway';
import type { BoardGateway } from '../application/board/BoardGateway';
import type { MapRepository } from '../application/board/MapRepository';
import type { CampaignAccess } from '../application/campaign/CampaignAccess';
import type { CampaignSeats } from '../application/campaign/CampaignSeats';
import type { CompanionWriter } from '../application/campaign/companion/CompanionWriter';
import type { CampaignWriter } from '../application/campaign/dossier/CampaignWriter';
import type { DossierRepository } from '../application/campaign/dossier/DossierRepository';
import type { HomebrewGrants } from '../application/campaign/HomebrewGrants';
import type { HomebrewRulings } from '../application/campaign/HomebrewRulings';
import type { EndingGateway } from '../application/campaign/play/EndingGateway';
import type { CharacterRepository } from '../application/character/CharacterRepository';
import type { CombatGateway } from '../application/combat/CombatGateway';
import type { DiceGateway } from '../application/dice/DiceGateway';
import type { FeedbackGateway } from '../application/feedback/FeedbackGateway';
import type { GameLogGateway } from '../application/gamelog/GameLogGateway';
import type { RestGateway } from '../application/rest/RestGateway';
import type { SessionGateway } from '../application/table/SessionGateway';
import type { TableEvents } from '../application/table/TableEvents';
import type { TurnGateway } from '../application/table/TurnGateway';

function noop(): void {}

const UNAVAILABLE = { ok: false, error: 'network' } as const;
const NO_AI = { ok: false, error: 'not_configured' } as const;

export function createUnconfiguredAuth(): AuthGateway {
  return {
    signIn: async () => UNAVAILABLE,
    signUp: async () => UNAVAILABLE,
    signInWithGoogle: async () => {},
    signOut: async () => {},
    requestPasswordReset: async () => UNAVAILABLE,
    updatePassword: async () => UNAVAILABLE,
    onSessionChange(callback) {
      callback(null);
      return noop;
    },
  };
}

export function createUnconfiguredAccount(): AccountGateway {
  return {
    getProfile: async () => UNAVAILABLE,
    updateDisplayName: async () => UNAVAILABLE,
    updateDieColor: async () => UNAVAILABLE,
    deleteOwnAccount: async () => UNAVAILABLE,
    exportOwnData: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredCharacters(): CharacterRepository {
  return {
    list: async () => UNAVAILABLE,
    exportAll: async () => UNAVAILABLE,
    get: async () => UNAVAILABLE,
    getInParty: async () => UNAVAILABLE,
    portrait: async () => UNAVAILABLE,
    setPortrait: async () => UNAVAILABLE,
    create: async () => UNAVAILABLE,
    update: async () => UNAVAILABLE,
    delete: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredCampaigns(): CampaignAccess {
  return {
    create: async () => UNAVAILABLE,
    listMine: async () => UNAVAILABLE,
    ensureSandbox: async () => UNAVAILABLE,
    getSettings: async () => UNAVAILABLE,
    setPhysicalDice: async () => UNAVAILABLE,
    setTableSettings: async () => UNAVAILABLE,
    deleteCampaign: async () => UNAVAILABLE,
    leaveCampaign: async () => UNAVAILABLE,
    exportAll: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredHomebrew(): HomebrewRulings & HomebrewGrants {
  return {
    list: async () => UNAVAILABLE,
    rule: async () => UNAVAILABLE,
    grant: async () => UNAVAILABLE,
    waiting: async () => UNAVAILABLE,
    close: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredSeats(): CampaignSeats {
  return {
    list: async () => UNAVAILABLE,
    addSeat: async () => UNAVAILABLE,
    removeSeat: async () => UNAVAILABLE,
    createInvite: async () => UNAVAILABLE,
    acceptInvite: async () => UNAVAILABLE,
    assignCharacter: async () => UNAVAILABLE,
    pickCharacter: async () => UNAVAILABLE,
    unassignCharacter: async () => UNAVAILABLE,
    setPrincipal: async () => UNAVAILABLE,
    healArrival: async () => UNAVAILABLE,
    listCastable: async () => UNAVAILABLE,
    takeSeat: async () => UNAVAILABLE,
    leaveSeat: async () => UNAVAILABLE,
    releaseSeat: async () => UNAVAILABLE,
    exportMine: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredDossiers(): DossierRepository {
  return {
    load: async () => UNAVAILABLE,
    save: async () => UNAVAILABLE,
    exportMine: async () => UNAVAILABLE,
    currentScene: async () => UNAVAILABLE,
    setCurrentScene: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredMaps(): MapRepository {
  return {
    list: async () => UNAVAILABLE,
    outline: async () => UNAVAILABLE,
    exportAll: async () => UNAVAILABLE,
    get: async () => UNAVAILABLE,
    create: async () => UNAVAILABLE,
    update: async () => UNAVAILABLE,
    delete: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredDice(): DiceGateway {
  return {
    roll: async () => UNAVAILABLE,
    reveal: async () => UNAVAILABLE,
    readSecret: async () => UNAVAILABLE,
    listTable: async () => UNAVAILABLE,
    tableDieColors: async () => UNAVAILABLE,
    exportMine: async () => UNAVAILABLE,
    exportSecretsMine: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredGameLog(): GameLogGateway {
  return {
    say: async () => UNAVAILABLE,
    latest: async () => UNAVAILABLE,
    older: async () => UNAVAILABLE,
    newer: async () => UNAVAILABLE,
    exportMine: async () => UNAVAILABLE,
    exportSessions: async () => UNAVAILABLE,
    exportWear: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredBoard(): BoardGateway {
  return {
    move: async () => UNAVAILABLE,
    door: async () => UNAVAILABLE,
    edges: async () => UNAVAILABLE,
    fog: async () => UNAVAILABLE,
    viewAs: async () => UNAVAILABLE,
    search: async () => UNAVAILABLE,
    secrets: async () => UNAVAILABLE,
    secretAct: async () => UNAVAILABLE,
    create: async () => UNAVAILABLE,
    place: async () => UNAVAILABLE,
    placeMany: async () => UNAVAILABLE,
    activate: async () => UNAVAILABLE,
    deleteBoard: async () => UNAVAILABLE,
    goToMap: async () => UNAVAILABLE,
    transfer: async () => UNAVAILABLE,
    gather: async () => UNAVAILABLE,
    remove: async () => UNAVAILABLE,
    patch: async () => UNAVAILABLE,
    copy: async () => UNAVAILABLE,
    disguise: async () => UNAVAILABLE,
    reveal: async () => UNAVAILABLE,
    setBars: async () => UNAVAILABLE,
    setBorder: async () => UNAVAILABLE,
    setNoticeDc: async () => UNAVAILABLE,
    ambient: async () => UNAVAILABLE,
    route: async () => UNAVAILABLE,
    setRoute: async () => UNAVAILABLE,
    removeCopies: async () => UNAVAILABLE,
    listBoards: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredGm(): GmGateway {
  return {
    takeTurn: async () => NO_AI,
    openStory: async () => NO_AI,
    tellArrival: async () => NO_AI,
    allowance: async () => NO_AI,
  };
}

export function createUnconfiguredCopilot(): CopilotGateway {
  return {
    ask: async () => NO_AI,
    pending: async () => UNAVAILABLE,
    approve: async () => NO_AI,
    discard: async () => NO_AI,
    exportMine: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredWriter(): CampaignWriter {
  return { draft: async () => NO_AI, draftMap: async () => NO_AI, draftTown: async () => NO_AI };
}

export function createUnconfiguredCompanions(): CompanionWriter {
  return {
    draft: async () => NO_AI,
    save: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredAssets(): AssetGateway {
  return {
    requestUpload: async () => UNAVAILABLE,
    confirmUpload: async () => UNAVAILABLE,
    signUrls: async () => UNAVAILABLE,
    tidy: async () => UNAVAILABLE,
    exportMine: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredTableEvents(): TableEvents {
  return { watch: () => noop };
}

export function createUnconfiguredCombat(): CombatGateway {
  return {
    view: async () => UNAVAILABLE,
    start: async () => UNAVAILABLE,
    endTurn: async () => UNAVAILABLE,
    act: async () => UNAVAILABLE,
    end: async () => UNAVAILABLE,
    holdReaction: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredRest(): RestGateway {
  return {
    day: async () => UNAVAILABLE,
    preview: async () => UNAVAILABLE,
    setNeeds: async () => UNAVAILABLE,
    setSleepSaves: async () => UNAVAILABLE,
    apply: async () => UNAVAILABLE,
    hitDice: async () => UNAVAILABLE,
    spend: async () => UNAVAILABLE,
    cast: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredTurn(): TurnGateway {
  return {
    read: async () => UNAVAILABLE,
    advance: async () => UNAVAILABLE,
    endGmAnswer: async () => UNAVAILABLE,
    retry: async () => UNAVAILABLE,
  };
}

export function createUnconfiguredTowns(): TownGateway {
  const off = async () => UNAVAILABLE;
  return { load: off, save: off, everybody: off, onBoard: off, exportMine: off };
}

export function createUnconfiguredFeedback(): FeedbackGateway {
  const off = async () => UNAVAILABLE;
  return { send: off, isReader: off, list: off, settle: off, remove: off, exportMine: off };
}

export function createUnconfiguredEnding(): EndingGateway {
  return { read: async () => UNAVAILABLE, end: async () => UNAVAILABLE };
}

export function createUnconfiguredSessions(): SessionGateway {
  return {
    list: async () => UNAVAILABLE,
    start: async () => UNAVAILABLE,
    end: async () => UNAVAILABLE,
    closeIdle: async () => UNAVAILABLE,
    summarise: async () => UNAVAILABLE,
    gmSummary: async () => UNAVAILABLE,
    editSummary: async () => UNAVAILABLE,
  };
}
