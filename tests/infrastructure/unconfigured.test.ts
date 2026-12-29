import { expect, test } from 'vitest';
import { ONE_NIGHT, ORDINARY_DAY } from '../../src/application/rest/RestGateway';
import { DEFAULT_TABLE_SETTINGS } from '../../src/domain/campaign/tableSettings';
import {
  createUnconfiguredAccount,
  createUnconfiguredAssets,
  createUnconfiguredAuth,
  createUnconfiguredBoard,
  createUnconfiguredCampaigns,
  createUnconfiguredCharacters,
  createUnconfiguredCombat,
  createUnconfiguredCopilot,
  createUnconfiguredDice,
  createUnconfiguredDossiers,
  createUnconfiguredEnding,
  createUnconfiguredFeedback,
  createUnconfiguredGameLog,
  createUnconfiguredGm,
  createUnconfiguredHomebrew,
  createUnconfiguredMaps,
  createUnconfiguredRest,
  createUnconfiguredSeats,
  createUnconfiguredSessions,
  createUnconfiguredTableEvents,
  createUnconfiguredTowns,
  createUnconfiguredTurn,
  createUnconfiguredWriter,
} from '../../src/infrastructure/unconfigured';

test('the auth adapter answers network and reports no session', async () => {
  const auth = createUnconfiguredAuth();
  const network = { ok: false, error: 'network' };
  expect(await auth.signIn('a', 'b')).toStrictEqual(network);
  expect(await auth.signUp('a', 'b')).toStrictEqual(network);
  await expect(auth.signInWithGoogle()).resolves.toBeUndefined();
  await expect(auth.signOut()).resolves.toBeUndefined();
  expect(await auth.requestPasswordReset('a')).toStrictEqual(network);
  expect(await auth.updatePassword('b')).toStrictEqual(network);

  const seen: unknown[] = [];
  const stop = auth.onSessionChange((s) => seen.push(s));
  expect(seen).toStrictEqual([null]);
  expect(stop()).toBeUndefined();
});

test('the account adapter answers network to everything', async () => {
  const account = createUnconfiguredAccount();
  const network = { ok: false, error: 'network' };
  expect(await account.getProfile('u')).toStrictEqual(network);
  expect(await account.updateDisplayName('u', 'n')).toStrictEqual(network);
  expect(await account.updateDieColor('u', 'azure')).toStrictEqual(network);
  expect(await account.deleteOwnAccount()).toStrictEqual(network);
  expect(await account.exportOwnData()).toStrictEqual(network);
});

test('the characters adapter answers network to everything', async () => {
  const characters = createUnconfiguredCharacters();
  const network = { ok: false, error: 'network' };
  expect(await characters.list()).toStrictEqual(network);
  expect(await characters.exportAll()).toStrictEqual(network);
  expect(await characters.get('c')).toStrictEqual(network);
  expect(await characters.getInParty('c')).toStrictEqual(network);
  expect(await characters.portrait('c')).toStrictEqual(network);
  expect(await characters.setPortrait('c', null)).toStrictEqual(network);
  expect(await characters.create({} as never, 'p')).toStrictEqual(network);
  expect(await characters.update({} as never, 'v')).toStrictEqual(network);
  expect(await characters.delete('c')).toStrictEqual(network);
});

test('the campaigns adapter answers network to everything', async () => {
  const campaigns = createUnconfiguredCampaigns();
  const network = { ok: false, error: 'network' };
  expect(await campaigns.create('t')).toStrictEqual(network);
  expect(await campaigns.listMine()).toStrictEqual(network);
  expect(await campaigns.ensureSandbox('p')).toStrictEqual(network);
  expect(await campaigns.getSettings('c')).toStrictEqual(network);
  expect(await campaigns.setPhysicalDice('c', true)).toStrictEqual(network);
  expect(await campaigns.setTableSettings('c', DEFAULT_TABLE_SETTINGS)).toStrictEqual(network);
  expect(await campaigns.deleteCampaign('c')).toStrictEqual(network);
  expect(await campaigns.leaveCampaign('c')).toStrictEqual(network);
  expect(await campaigns.exportAll()).toStrictEqual(network);
});

test('the maps adapter answers network to everything', async () => {
  const maps = createUnconfiguredMaps();
  const network = { ok: false, error: 'network' };
  expect(await maps.list()).toStrictEqual(network);
  expect(await maps.exportAll()).toStrictEqual(network);
  expect(await maps.outline()).toStrictEqual(network);
  expect(await maps.get('m')).toStrictEqual(network);
  expect(await maps.create({} as never)).toStrictEqual(network);
  expect(await maps.update({} as never, 'v')).toStrictEqual(network);
  expect(await maps.delete('m')).toStrictEqual(network);
});

test('the dice adapter answers network to everything', async () => {
  const dice = createUnconfiguredDice();
  const network = { ok: false, error: 'network' };
  expect(await dice.roll({} as never)).toStrictEqual(network);
  expect(await dice.reveal('r')).toStrictEqual(network);
  expect(await dice.readSecret('r')).toStrictEqual(network);
  expect(await dice.listTable('c')).toStrictEqual(network);
  expect(await dice.tableDieColors('c')).toStrictEqual(network);
  expect(await dice.exportMine()).toStrictEqual(network);
  expect(await dice.exportSecretsMine()).toStrictEqual(network);
});

test('the game log adapter answers network to everything', async () => {
  const log = createUnconfiguredGameLog();
  const network = { ok: false, error: 'network' };
  expect(await log.say({} as never)).toStrictEqual(network);
  expect(await log.latest('c')).toStrictEqual(network);
  expect(await log.older('c', 1)).toStrictEqual(network);
  expect(await log.newer('c', 1)).toStrictEqual(network);
  expect(await log.exportMine()).toStrictEqual(network);
  expect(await log.exportSessions()).toStrictEqual(network);
  expect(await log.exportWear()).toStrictEqual(network);
});

test('the copilot adapter has no AI, and answers network to the rest', async () => {
  const copilot = createUnconfiguredCopilot();
  const network = { ok: false, error: 'network' };
  const noAi = { ok: false, error: 'not_configured' };
  expect(await copilot.ask({} as never)).toStrictEqual(noAi);
  expect(await copilot.approve({} as never)).toStrictEqual(noAi);
  expect(await copilot.discard('p')).toStrictEqual(noAi);
  expect(await copilot.pending('c')).toStrictEqual(network);
  expect(await copilot.exportMine()).toStrictEqual(network);
});

test('the board adapter answers network to everything', async () => {
  const board = createUnconfiguredBoard();
  const network = { ok: false, error: 'network' };
  expect(await board.move({} as never)).toStrictEqual(network);
  expect(await board.door({} as never)).toStrictEqual(network);
  expect(await board.edges({} as never)).toStrictEqual(network);
  expect(await board.search({} as never)).toStrictEqual(network);
  expect(await board.fog({} as never)).toStrictEqual(network);
  expect(await board.viewAs({} as never)).toStrictEqual(network);
  expect(await board.secrets({} as never)).toStrictEqual(network);
  expect(await board.secretAct({} as never)).toStrictEqual(network);
  expect(await board.create({} as never)).toStrictEqual(network);
  expect(await board.place({} as never)).toStrictEqual(network);
  expect(await board.placeMany({} as never)).toStrictEqual(network);
  expect(await board.activate('b')).toStrictEqual(network);
  expect(await board.deleteBoard({ id: 'b' })).toStrictEqual(network);
  expect(await board.goToMap('c', 'm')).toStrictEqual(network);
  expect(await board.transfer('b', 3)).toStrictEqual(network);
  expect(await board.gather('b', 3)).toStrictEqual(network);
  expect(await board.remove({} as never)).toStrictEqual(network);
  expect(await board.patch({} as never)).toStrictEqual(network);
  expect(await board.copy({} as never)).toStrictEqual(network);
  expect(await board.disguise({} as never)).toStrictEqual(network);
  expect(await board.reveal({} as never)).toStrictEqual(network);
  expect(await board.setBars({} as never)).toStrictEqual(network);
  expect(await board.setBorder({} as never)).toStrictEqual(network);
  expect(await board.setNoticeDc({} as never)).toStrictEqual(network);
  expect(await board.ambient({} as never)).toStrictEqual(network);
  expect(await board.route({} as never)).toStrictEqual(network);
  expect(await board.setRoute({} as never)).toStrictEqual(network);
  expect(await board.removeCopies({} as never)).toStrictEqual(network);
  expect(await board.listBoards('c')).toStrictEqual(network);
});

test('the assets adapter answers network to everything', async () => {
  const assets = createUnconfiguredAssets();
  const network = { ok: false, error: 'network' };
  expect(await assets.requestUpload({} as never)).toStrictEqual(network);
  expect(await assets.confirmUpload('f')).toStrictEqual(network);
  expect(await assets.signUrls(['f'])).toStrictEqual(network);
  expect(await assets.tidy(['f'])).toStrictEqual(network);
  expect(await assets.exportMine()).toStrictEqual(network);
});

test('the game master adapter says there is no AI', async () => {
  const gm = createUnconfiguredGm();
  const noAi = { ok: false, error: 'not_configured' };
  expect(await gm.takeTurn({} as never)).toStrictEqual(noAi);
  expect(await gm.openStory('c')).toStrictEqual(noAi);
  expect(await gm.tellArrival('c', 1)).toStrictEqual(noAi);
  expect(await gm.allowance()).toStrictEqual(noAi);
});

test('the campaign writer adapter says there is no AI', async () => {
  const writer = createUnconfiguredWriter();
  const noAi = { ok: false, error: 'not_configured' };
  expect(await writer.draft({} as never)).toStrictEqual(noAi);
  expect(await writer.draftMap({} as never)).toStrictEqual(noAi);
  expect(await writer.draftTown({} as never)).toStrictEqual(noAi);
});

test('the seats adapter answers network to everything', async () => {
  const seats = createUnconfiguredSeats();
  const network = { ok: false, error: 'network' };
  expect(await seats.list('c')).toStrictEqual(network);
  expect(await seats.addSeat('c', 'player')).toStrictEqual(network);
  expect(await seats.removeSeat('s')).toStrictEqual(network);
  expect(await seats.createInvite('s')).toStrictEqual(network);
  expect(await seats.acceptInvite('t')).toStrictEqual(network);
  expect(await seats.assignCharacter('s', 'c')).toStrictEqual(network);
  expect(await seats.pickCharacter('s', 'c')).toStrictEqual(network);
  expect(await seats.unassignCharacter('s', 'c')).toStrictEqual(network);
  expect(await seats.setPrincipal('s', 'c')).toStrictEqual(network);
  expect(await seats.healArrival('s', 'c', 1)).toStrictEqual(network);
  expect(await seats.listCastable('c')).toStrictEqual(network);
  expect(await seats.takeSeat('s')).toStrictEqual(network);
  expect(await seats.leaveSeat('s')).toStrictEqual(network);
  expect(await seats.releaseSeat('s')).toStrictEqual(network);
  expect(await seats.exportMine()).toStrictEqual(network);
});

test('the dossiers adapter answers network to everything', async () => {
  const dossiers = createUnconfiguredDossiers();
  const network = { ok: false, error: 'network' };
  expect(await dossiers.load('c')).toStrictEqual(network);
  expect(await dossiers.save('c', {} as never, 0)).toStrictEqual(network);
  expect(await dossiers.exportMine()).toStrictEqual(network);
  expect(await dossiers.currentScene('c')).toStrictEqual(network);
  expect(await dossiers.setCurrentScene('c', null)).toStrictEqual(network);
});

test('the table events adapter hears nothing and has nothing to stop', () => {
  const stop = createUnconfiguredTableEvents().watch('c1', () => {
    throw new Error('heard');
  });
  expect(stop()).toBeUndefined();
});

test('the turn adapter answers network to everything', async () => {
  const turn = createUnconfiguredTurn();
  const network = { ok: false, error: 'network' };
  expect(await turn.read('c')).toStrictEqual(network);
  expect(await turn.advance('c')).toStrictEqual(network);
  expect(await turn.endGmAnswer('c', 1)).toStrictEqual(network);
  expect(await turn.retry('c')).toStrictEqual(network);
});

test('the combat adapter answers network to everything', async () => {
  const combat = createUnconfiguredCombat();
  const network = { ok: false, error: 'network' };
  const turn = { campaignId: 'c', requestKey: 'k', round: 1, position: 1 };
  expect(await combat.view('c', 'gm')).toStrictEqual(network);
  expect(
    await combat.start({ campaignId: 'c', requestKey: 'k', tokenIds: [], surprised: [] }),
  ).toStrictEqual(network);
  expect(await combat.endTurn(turn)).toStrictEqual(network);
  expect(
    await combat.act({
      campaignId: 'c',
      requestKey: 'k',
      tokenId: 't',
      act: { kind: 'action', action: 'dash' },
    }),
  ).toStrictEqual(network);
  expect(await combat.end('c')).toStrictEqual(network);
  expect(await combat.holdReaction({ campaignId: 'c', tokenId: 't', hold: true })).toStrictEqual(
    network,
  );
});

test('the rest adapter answers network to everything', async () => {
  const rest = createUnconfiguredRest();
  const network = { ok: false, error: 'network' };
  expect(await rest.day('c')).toStrictEqual(network);
  expect(await rest.preview('c', null, ORDINARY_DAY, ONE_NIGHT)).toStrictEqual(network);
  expect(await rest.setNeeds('c', 'count')).toStrictEqual(network);
  expect(await rest.setSleepSaves('c', true)).toStrictEqual(network);
  expect(
    await rest.apply({
      campaignId: 'c',
      requestKey: 'k',
      day: 1,
      characterIds: null,
      kind: 'long',
      days: 1,
      interrupted: false,
      conditions: ORDINARY_DAY,
      confirmDeaths: false,
    }),
  ).toStrictEqual(network);
  expect(await rest.hitDice('c', 'p')).toStrictEqual(network);
  expect(
    await rest.spend({ campaignId: 'c', characterId: 'p', requestKey: 'k', sides: 8 }),
  ).toStrictEqual(network);
  expect(await rest.cast({} as never)).toStrictEqual({ ok: false, error: 'network' });
});

test('the sessions adapter answers network to everything', async () => {
  const sessions = createUnconfiguredSessions();
  const network = { ok: false, error: 'network' };
  expect(await sessions.list('c')).toStrictEqual(network);
  expect(await sessions.closeIdle('c')).toStrictEqual(network);
  expect(await sessions.start('c')).toStrictEqual(network);
  expect(await sessions.end('c')).toStrictEqual(network);
  expect(await sessions.summarise('c', 1, false)).toStrictEqual(network);
  expect(await sessions.gmSummary('c', 1)).toStrictEqual(network);
  expect(await sessions.editSummary('c', 1, { summary: 'a', summaryGm: 'b' })).toStrictEqual(
    network,
  );
});

test('the homebrew items answer network', async () => {
  const homebrew = createUnconfiguredHomebrew();
  const network = { ok: false, error: 'network' };
  expect(await homebrew.list('c')).toStrictEqual(network);
  expect(await homebrew.rule('c', {} as never)).toStrictEqual(network);
  expect(await homebrew.grant('c', 'k', {} as never)).toStrictEqual(network);
  expect(await homebrew.waiting('k')).toStrictEqual(network);
  expect(await homebrew.close('g')).toStrictEqual(network);
});

test('the end of an adventure answers network', async () => {
  const ending = createUnconfiguredEnding();
  const network = { ok: false, error: 'network' };
  expect(await ending.read('c')).toStrictEqual(network);
  expect(await ending.end('c', 100)).toStrictEqual(network);
});

test('the people of the places answer network', async () => {
  const towns = createUnconfiguredTowns();
  const network = { ok: false, error: 'network' };
  expect(await towns.load('c', 'p')).toStrictEqual(network);
  expect(await towns.save('c', 'p', { people: [], talks: [] })).toStrictEqual(network);
  expect(await towns.exportMine()).toStrictEqual(network);
});

test('who lives on a board answers network', async () => {
  const towns = createUnconfiguredTowns();
  const network = { ok: false, error: 'network' };
  expect(await towns.everybody('c')).toStrictEqual(network);
  expect(await towns.onBoard('b')).toStrictEqual(network);
});

test('the feedback adapter answers network', async () => {
  const feedback = createUnconfiguredFeedback();
  const network = { ok: false, error: 'network' };
  expect(await feedback.send('bug', 'x', null)).toStrictEqual(network);
  expect(await feedback.isReader()).toStrictEqual(network);
  expect(await feedback.list()).toStrictEqual(network);
  expect(await feedback.settle('id', true)).toStrictEqual(network);
  expect(await feedback.remove('id')).toStrictEqual(network);
  expect(await feedback.exportMine()).toStrictEqual(network);
});
