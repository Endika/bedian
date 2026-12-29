import { cleanup, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { createEffectSettings } from '../../../src/application/effects/effectSettings';
import { createRecorder } from '../../../src/application/feedback/recorder';
import type { Services } from '../../../src/application/services';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createContentAmbientLibrary } from '../../../src/infrastructure/ambient/contentAmbientLibrary';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';
import {
  createUnconfiguredCompanions,
  createUnconfiguredDossiers,
  createUnconfiguredEnding,
  createUnconfiguredHomebrew,
  createUnconfiguredSeats,
  createUnconfiguredTowns,
  createUnconfiguredWriter,
} from '../../../src/infrastructure/unconfigured';
import { ProfileProvider, useProfile } from '../../../src/ui/auth/ProfileProvider';
import { SessionProvider, useSession } from '../../../src/ui/auth/SessionProvider';
import { ServicesProvider, useServices } from '../../../src/ui/services/ServicesProvider';
import { createFakeAccount } from '../../fakes/fakeAccount';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeBoard } from '../../fakes/fakeBoard';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeCombat } from '../../fakes/fakeCombatGateway';
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeCopilot } from '../../fakes/fakeCopilot';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { createFakeFeedback } from '../../fakes/fakeFeedback';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeGm } from '../../fakes/fakeGm';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { createFakeProfiles, createFakeRandom } from '../../fakes/fakeProfiles';
import { createFakeRest } from '../../fakes/fakeRest';
import { createFakeSessions } from '../../fakes/fakeSessions';
import { createFakeSound, noStorage } from '../../fakes/fakeSound';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { createFakeTurn } from '../../fakes/fakeTurn';
import { createFakeUploads } from '../../fakes/fakeUploads';
import { board } from '../../server/board/boardFixtures';

afterEach(cleanup);

function Probe() {
  const name = useProfile().displayName;
  const session = useSession();
  return (
    <p>
      {session?.email ?? 'nadie'}:{name ?? 'sin nombre'}
    </p>
  );
}

test('useServices fails loudly outside the provider', () => {
  function Broken() {
    useServices();
    return null;
  }
  expect(() => render(<Broken />)).toThrow('ServicesProvider is missing');
});

test('the profile context is inert without its provider', () => {
  function Setter() {
    useProfile().setDisplayName('x');
    useProfile().setDieColor('rose');
    return (
      <p>
        {String(useProfile().displayName)}:{String(useProfile().dieColor)}
      </p>
    );
  }
  render(<Setter />);
  expect(screen.getByText('null:null')).toBeTruthy();
});

test('a profile answer that arrives after unmounting is ignored', async () => {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  let answer = () => {};
  const account = {
    ...createFakeAccount(),
    getProfile: () =>
      new Promise<never>((resolve) => {
        answer = () =>
          resolve({ ok: true, profile: { displayName: 'tarde', createdAt: 'x' } } as never);
      }),
  };
  const files = createFakeAssetGatewayStore();
  const services: Services = {
    auth,
    account,
    characters: createFakeCharacterStore().as('ana'),
    campaigns: createFakeCampaignStore().as('ana'),
    seats: createUnconfiguredSeats(),
    homebrew: createUnconfiguredHomebrew(),
    dossiers: createUnconfiguredDossiers(),
    towns: createUnconfiguredTowns(),
    maps: createFakeMapStore().as('ana'),
    dice: createFakeDiceStore().as('ana'),
    gameLog: createFakeGameLog().as('ana'),
    board: createFakeBoard(board()).as('ana'),
    tableEvents: createFakeTableEvents(),
    turn: createFakeTurn(),
    combat: createFakeCombat(),
    sessions: createFakeSessions(),
    ending: createUnconfiguredEnding(),
    rest: createFakeRest(),
    ambient: createContentAmbientLibrary(),
    movement: srdMovement,
    combatRules: srdCombat,
    gm: createFakeGm(),
    feedback: createFakeFeedback(),
    recorder: createRecorder({ now: () => new Date() }),
    copilot: createFakeCopilot(),
    writer: createUnconfiguredWriter(),
    companions: createUnconfiguredCompanions(),
    assets: files.as('ana'),
    uploads: createFakeUploads(files, 'ana'),
    compendium: createFakeCompendium(),
    profiles: createFakeProfiles(),
    random: createFakeRandom(),
    sound: createFakeSound(),
    illustrations: createContentIllustrations(),
    effectSettings: createEffectSettings(noStorage),
    features: { accounts: true, googleSignIn: false },
  };
  const view = render(
    <ServicesProvider services={services}>
      <SessionProvider>
        <ProfileProvider>
          <Probe />
        </ProfileProvider>
      </SessionProvider>
    </ServicesProvider>,
  );
  expect(screen.getByText('ana@example.com:sin nombre')).toBeTruthy();
  view.unmount();
  answer();
  await waitFor(() => expect(document.body.textContent).toBe(''));
});

test('the profile is cleared when the session ends', async () => {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const files = createFakeAssetGatewayStore();
  const services: Services = {
    auth,
    account: createFakeAccount(),
    characters: createFakeCharacterStore().as('ana'),
    campaigns: createFakeCampaignStore().as('ana'),
    seats: createUnconfiguredSeats(),
    homebrew: createUnconfiguredHomebrew(),
    dossiers: createUnconfiguredDossiers(),
    towns: createUnconfiguredTowns(),
    maps: createFakeMapStore().as('ana'),
    dice: createFakeDiceStore().as('ana'),
    gameLog: createFakeGameLog().as('ana'),
    board: createFakeBoard(board()).as('ana'),
    tableEvents: createFakeTableEvents(),
    turn: createFakeTurn(),
    combat: createFakeCombat(),
    sessions: createFakeSessions(),
    ending: createUnconfiguredEnding(),
    rest: createFakeRest(),
    ambient: createContentAmbientLibrary(),
    movement: srdMovement,
    combatRules: srdCombat,
    gm: createFakeGm(),
    feedback: createFakeFeedback(),
    recorder: createRecorder({ now: () => new Date() }),
    copilot: createFakeCopilot(),
    writer: createUnconfiguredWriter(),
    companions: createUnconfiguredCompanions(),
    assets: files.as('ana'),
    uploads: createFakeUploads(files, 'ana'),
    compendium: createFakeCompendium(),
    profiles: createFakeProfiles(),
    random: createFakeRandom(),
    sound: createFakeSound(),
    illustrations: createContentIllustrations(),
    effectSettings: createEffectSettings(noStorage),
    features: { accounts: true, googleSignIn: false },
  };
  render(
    <ServicesProvider services={services}>
      <SessionProvider>
        <ProfileProvider>
          <Probe />
        </ProfileProvider>
      </SessionProvider>
    </ServicesProvider>,
  );
  await screen.findByText('ana@example.com:ana');
  await auth.signOut();
  await screen.findByText('nadie:sin nombre');
});
