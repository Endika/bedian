import { render } from '@testing-library/preact';
import { createEffectSettings } from '../../src/application/effects/effectSettings';
import { createRecorder } from '../../src/application/feedback/recorder';
import type { Features, Services } from '../../src/application/services';
import { srdCombat } from '../../src/domain/mechanics/srd/srdCombat';
import { srdMovement } from '../../src/domain/mechanics/srd/srdMovement';
import { createContentAmbientLibrary } from '../../src/infrastructure/ambient/contentAmbientLibrary';
import { createContentIllustrations } from '../../src/infrastructure/assets/contentIllustrations';
import { createUnconfiguredEnding } from '../../src/infrastructure/unconfigured';
import { App } from '../../src/ui/App';
import type { AppRoute } from '../../src/ui/routes';
import { ServicesProvider } from '../../src/ui/services/ServicesProvider';
import { createFakeAccount, type FakeAccount } from '../fakes/fakeAccount';
import { createFakeAssetGatewayStore } from '../fakes/fakeAssetGateway';
import { createFakeAuth, type FakeAuth } from '../fakes/fakeAuth';
import { createFakeBoard } from '../fakes/fakeBoard';
import { createFakeCampaignStore } from '../fakes/fakeCampaigns';
import { createFakeWriterStore } from '../fakes/fakeCampaignWriter';
import { createFakeCharacterStore } from '../fakes/fakeCharacters';
import { createFakeCombat } from '../fakes/fakeCombatGateway';
import { createFakeCompanionStore } from '../fakes/fakeCompanionWriter';
import { createFakeCompendium, type FakeCompendium } from '../fakes/fakeCompendium';
import { createFakeCopilot } from '../fakes/fakeCopilot';
import { createFakeDiceStore } from '../fakes/fakeDice';
import { createFakeDossierStore } from '../fakes/fakeDossiers';
import { createFakeFeedback } from '../fakes/fakeFeedback';
import { createFakeGameLog } from '../fakes/fakeGameLog';
import { createFakeGm } from '../fakes/fakeGm';
import { createFakeHomebrew } from '../fakes/fakeHomebrew';
import { createFakeMapStore } from '../fakes/fakeMaps';
import { createFakeProfiles, createFakeRandom, type FakeProfiles } from '../fakes/fakeProfiles';
import { createFakeRest } from '../fakes/fakeRest';
import { createFakeSeatStore } from '../fakes/fakeSeats';
import { createFakeSessions } from '../fakes/fakeSessions';
import { createFakeSound } from '../fakes/fakeSound';
import { createFakeTableEvents } from '../fakes/fakeTableEvents';
import { createFakeTowns } from '../fakes/fakeTowns';
import { createFakeTurn } from '../fakes/fakeTurn';
import { createFakeUploads } from '../fakes/fakeUploads';
import { board } from '../server/board/boardFixtures';

type Setup = {
  auth?: FakeAuth;
  account?: FakeAccount;
  compendium?: FakeCompendium;
  profiles?: FakeProfiles;
  random?: Services['random'];
  sound?: Services['sound'];
  effectSettings?: Services['effectSettings'];
  characters?: Services['characters'];
  campaigns?: Services['campaigns'];
  seats?: Services['seats'];
  dossiers?: Services['dossiers'];
  towns?: Services['towns'];
  writer?: Services['writer'];
  companions?: Services['companions'];
  gm?: Services['gm'];
  maps?: Services['maps'];
  dice?: Services['dice'];
  gameLog?: Services['gameLog'];
  feedback?: Services['feedback'];
  recorder?: Services['recorder'];
  copilot?: Services['copilot'];
  board?: Services['board'];
  tableEvents?: Services['tableEvents'];
  turn?: Services['turn'];
  combat?: Services['combat'];
  homebrew?: Services['homebrew'];
  sessions?: Services['sessions'];
  ending?: Services['ending'];
  rest?: Services['rest'];
  ambient?: Services['ambient'];
  movement?: Services['movement'];
  combatRules?: Services['combatRules'];
  assets?: Services['assets'];
  uploads?: Services['uploads'];
  features?: Partial<Features>;
  extraRoutes?: readonly AppRoute[];
};

/**
 * The seats a test gets when it brings none. Its campaigns may come from a store of its own that these do
 * not know, which would answer that the person is not at the table; here that table has no seats.
 */
function tableSeatsOf(
  campaigns: ReturnType<typeof createFakeCampaignStore>,
  characters: ReturnType<typeof createFakeCharacterStore>,
): Services['seats'] {
  const seats = createFakeSeatStore({ campaigns, characters }).as('ana');
  return {
    ...seats,
    list: async (campaignId) => {
      const listed = await seats.list(campaignId);
      return !listed.ok && listed.error === 'forbidden' ? { ok: true, value: [] } : listed;
    },
  };
}

export function renderApp(path: string, setup: Setup = {}) {
  const auth = setup.auth ?? createFakeAuth({ 'ana@example.com': 'secret123' });
  const account = setup.account ?? createFakeAccount();
  const compendium = setup.compendium ?? createFakeCompendium();
  const profiles = setup.profiles ?? createFakeProfiles();
  const files = createFakeAssetGatewayStore();
  const campaignStore = createFakeCampaignStore();
  const characterStore = createFakeCharacterStore();
  const services: Services = {
    auth,
    account,
    characters: setup.characters ?? characterStore.as('ana'),
    campaigns: setup.campaigns ?? campaignStore.as('ana'),
    seats: setup.seats ?? tableSeatsOf(campaignStore, characterStore),
    homebrew: setup.homebrew ?? createFakeHomebrew(),
    dossiers: setup.dossiers ?? createFakeDossierStore({ campaigns: campaignStore }).as('ana'),
    towns: setup.towns ?? createFakeTowns(),
    maps: setup.maps ?? createFakeMapStore().as('ana'),
    dice: setup.dice ?? createFakeDiceStore().as('ana'),
    gameLog: setup.gameLog ?? createFakeGameLog().as('ana'),
    board: setup.board ?? createFakeBoard(board()).as('ana'),
    tableEvents: setup.tableEvents ?? createFakeTableEvents(),
    turn: setup.turn ?? createFakeTurn(),
    combat: setup.combat ?? createFakeCombat(),
    sessions: setup.sessions ?? createFakeSessions(),
    ending: setup.ending ?? createUnconfiguredEnding(),
    rest: setup.rest ?? createFakeRest({ failure: 'unavailable' }),
    ambient: setup.ambient ?? createContentAmbientLibrary(),
    movement: setup.movement ?? srdMovement,
    combatRules: setup.combatRules ?? srdCombat,
    gm: setup.gm ?? createFakeGm(),
    feedback: setup.feedback ?? createFakeFeedback(),
    recorder: setup.recorder ?? createRecorder({ now: () => new Date() }),
    copilot: setup.copilot ?? createFakeCopilot(),
    writer: setup.writer ?? createFakeWriterStore({ campaigns: campaignStore }).as('ana'),
    companions:
      setup.companions ?? createFakeCompanionStore({ campaigns: campaignStore }).as('ana'),
    assets: setup.assets ?? files.as('ana'),
    uploads: setup.uploads ?? createFakeUploads(files, 'ana'),
    compendium,
    profiles,
    random: setup.random ?? createFakeRandom(),
    sound: setup.sound ?? createFakeSound(),
    illustrations: createContentIllustrations(),
    effectSettings: setup.effectSettings ?? createEffectSettings(() => localStorage),
    features: { accounts: true, googleSignIn: false, ...setup.features },
  };
  history.replaceState(null, '', path);
  const view = render(
    <ServicesProvider services={services}>
      <App extraRoutes={setup.extraRoutes ?? []} />
    </ServicesProvider>,
  );
  return { auth, account, compendium, profiles, files, view };
}
