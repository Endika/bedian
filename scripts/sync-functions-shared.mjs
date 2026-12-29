import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The SRD data that `src/content/srd-5.2/index.ts` imports: the game master reads the rules of a campaign from it. */
export const SRD_DATA = [
  'abilities',
  'backgrounds',
  'classes',
  'currencies',
  'effects',
  'equipment',
  'feats',
  'game-tables',
  'languages',
  'magic-item-tables',
  'magic-items',
  'monster-index',
  'monsters-1',
  'monsters-2',
  'monsters-3',
  'monsters-4',
  'poisons',
  'profile',
  'rules',
  'skills',
  'species',
  'spells',
  'terms',
  'xp',
].map((name) => `src/content/srd-5.2/${name}.json`);

/** What the Edge Functions share with the web app: whole folders and single files under `src`. */
export const SHARED_SOURCES = [
  'src/application/ai/GameMasterAI.ts',
  'src/application/ai/SceneView.ts',
  'src/application/ai/TextModel.ts',
  'src/application/ai/awardCall.ts',
  'src/application/ai/buildContext.ts',
  'src/application/ai/companionDraft.ts',
  'src/application/ai/companionInstructions.ts',
  'src/application/ai/companionPrompt.ts',
  'src/application/ai/creatureCalled.ts',
  'src/application/ai/dossierCompletion.ts',
  'src/application/ai/dossierCompletionPrompt.ts',
  'src/application/ai/dossierDraft.ts',
  'src/application/ai/dossierPrompt.ts',
  'src/application/ai/gmInstructions.ts',
  'src/application/ai/combatTools.ts',
  'src/application/ai/gmTools.ts',
  'src/application/ai/homebrewCall.ts',
  'src/application/ai/mapDraft.ts',
  'src/application/ai/mapPrompt.ts',
  'src/application/ai/narration.ts',
  'src/application/ai/partyTools.ts',
  'src/application/ai/proposals.ts',
  'src/application/ai/readJson.ts',
  'src/application/ai/readTownAnswer.ts',
  'src/application/ai/renderAmbient.ts',
  'src/application/ai/renderCombat.ts',
  'src/application/ai/creatureTongue.ts',
  'src/application/ai/promptText.ts',
  'src/application/ai/renderDossier.ts',
  'src/application/ai/renderObjects.ts',
  'src/application/ai/renderParty.ts',
  'src/application/ai/renderRolls.ts',
  'src/application/ai/renderRules.ts',
  'src/application/ai/renderScene.ts',
  'src/application/ai/renderTableSettings.ts',
  'src/application/ai/renderTurns.ts',
  'src/application/ai/renderChasms.ts',
  'src/application/ai/renderDoors.ts',
  'src/application/ai/renderFound.ts',
  'src/application/ai/renderGround.ts',
  'src/application/ai/renderRooms.ts',
  'src/application/ai/sceneTools.ts',
  'src/application/ai/sessionNotes.ts',
  'src/application/ai/sessionSummary.ts',
  'src/application/ai/sessionSummaryPrompt.ts',
  'src/application/ai/sessionTranscript.ts',
  'src/application/ai/tableTools.ts',
  'src/application/ai/tokenEstimate.ts',
  'src/application/ai/toolSpec.ts',
  'src/application/ai/townDraft.ts',
  'src/application/ai/townPrompt.ts',
  'src/application/ai/validateToolCall.ts',
  'src/application/board/MapRepository.ts',
  'src/application/board/editor/blankMap.ts',
  'src/application/board/editor/entities.ts',
  'src/application/board/fogCodec.ts',
  'src/application/board/generated',
  'src/application/board/mapCodec.ts',
  'src/application/campaign/CampaignSeats.ts',
  'src/application/campaign/companion',
  'src/application/campaign/dossier/CampaignWriter.ts',
  'src/application/character/CharacterRepository.ts',
  'src/application/character/award.ts',
  'src/application/character/castSpell.ts',
  'src/application/character/directSpell.ts',
  'src/application/character/metamagic.ts',
  'src/application/character/spellOrder.ts',
  'src/application/character/spentMagic.ts',
  'src/application/character/characterDto.ts',
  'src/application/character/companion',
  'src/application/character/homebrewDto.ts',
  'src/application/character/sheet/edits.ts',
  'src/application/character/sheet/homebrew.ts',
  'src/application/character/sheet/homebrewDraft.ts',
  'src/application/character/levelUp',
  'src/application/character/wizard',
  'src/application/compendium',
  'src/application/dice/RollMessage.ts',
  'src/application/gamelog/GameEvent.ts',
  'src/application/gamelog/awardText.ts',
  'src/application/gamelog/combatEvents.ts',
  'src/application/gamelog/combatLabels.ts',
  'src/application/gamelog/combatLines.ts',
  'src/application/gamelog/readers.ts',
  'src/application/rest/RestGateway.ts',
  'src/application/rest/restTexts.ts',
  'src/application/shared/functionRoutes.ts',
  'src/application/shared/lists.ts',
  'src/application/shared/plural.ts',
  'src/composition',
  'src/content/ambient',
  'src/content/creatures',
  'src/content/people',
  'src/content/srd-5.2/index.ts',
  ...SRD_DATA,
  'src/domain/ai',
  'src/domain/ambient',
  'src/domain/ambient/Town.ts',
  'src/domain/ambient/placeTown.ts',
  'src/domain/assets',
  'src/domain/board',
  'src/domain/campaign/barColors.ts',
  'src/domain/campaign/companion',
  'src/domain/campaign/distanceUnit.ts',
  'src/domain/campaign/dossier',
  'src/domain/campaign/proposal',
  'src/domain/campaign/gmDoing.ts',
  'src/domain/campaign/replyLength.ts',
  'src/domain/campaign/sessionRequest.ts',
  'src/domain/campaign/tableSettings.ts',
  'src/domain/campaign/turn',
  'src/domain/character',
  'src/domain/combat',
  'src/domain/dice',
  'src/domain/gamelog/award.ts',
  'src/domain/gamelog/message.ts',
  'src/domain/mechanics',
  'src/domain/rules',
  'src/domain/shared/Rng.ts',
  'src/domain/shared/clamp.ts',
  'src/domain/shared/hexColor.ts',
  'src/domain/shared/lists.ts',
  'src/domain/shared/seededRng.ts',
  'src/domain/shared/seedOf.ts',
  'src/domain/shared/trimSpaces.ts',
  'src/domain/shared/units.ts',
  'src/domain/shared/schema.ts',
  'src/domain/shared/uuid.ts',
  'src/infrastructure/ai/bedrockConverse.ts',
  'src/infrastructure/ai/bedrockGameMaster.ts',
  'src/infrastructure/ai/bedrockTextModel.ts',
  'src/infrastructure/ai/jsonShape.ts',
  'src/infrastructure/ai/narrationReply.ts',
  'src/infrastructure/ai/scriptedGameMaster.ts',
  'src/infrastructure/ai/toolSchema.ts',
  'src/infrastructure/ai/unavailableGameMaster.ts',
  'src/infrastructure/ai/unavailableTextModel.ts',
  'src/infrastructure/compendium/srdCreatureSource.ts',
  'src/infrastructure/character/srdProfileSource.ts',
  'src/infrastructure/character/srdRuleProfiles.ts',
  'src/infrastructure/r2/r2ObjectStorage.ts',
  'src/infrastructure/random/cryptoRng.ts',
  'src/infrastructure/supabase/serverAwardStore.ts',
  'src/infrastructure/supabase/serverTownsfolk.ts',
  'src/infrastructure/telemetry/posthogCapture.ts',
  'src/infrastructure/telemetry/posthogTelemetry.ts',
  'src/infrastructure/supabase/characterSheet.ts',
  'src/infrastructure/supabase/serverAiLedger.ts',
  'src/infrastructure/supabase/serverAssetStore.ts',
  'src/infrastructure/supabase/serverBestiary.ts',
  'src/infrastructure/supabase/boardReply.ts',
  'src/infrastructure/supabase/serverBoardCreator.ts',
  'src/infrastructure/supabase/serverBoardStore.ts',
  'src/infrastructure/supabase/serverCampaignAccess.ts',
  'src/infrastructure/supabase/serverCampaignBoards.ts',
  'src/infrastructure/supabase/serverWalkStore.ts',
  'src/infrastructure/supabase/serverCampaignTable.ts',
  'src/infrastructure/supabase/serverCastRoster.ts',
  'src/infrastructure/supabase/combatRows.ts',
  'src/infrastructure/supabase/markJson.ts',
  'src/infrastructure/supabase/serverCombatStore.ts',
  'src/infrastructure/supabase/serverConditions.ts',
  'src/infrastructure/supabase/serverConcentrations.ts',
  'src/infrastructure/supabase/serverLastingEffects.ts',
  'src/infrastructure/supabase/serverFighters.ts',
  'src/infrastructure/supabase/serverHomebrewTables.ts',
  'src/infrastructure/supabase/serverGameLogStore.ts',
  'src/infrastructure/supabase/serverSessionResumer.ts',
  'src/infrastructure/supabase/serverMapLibrary.ts',
  'src/infrastructure/supabase/serverPartyVitals.ts',
  'src/infrastructure/supabase/serverPlaceSource.ts',
  'src/infrastructure/supabase/serverProposalStore.ts',
  'src/infrastructure/supabase/serverRollStore.ts',
  'src/infrastructure/supabase/aiCast.ts',
  'src/infrastructure/supabase/restSetup.ts',
  'src/infrastructure/supabase/serverGiftStore.ts',
  'src/infrastructure/supabase/serverRestStore.ts',
  'src/infrastructure/supabase/serverRoundLog.ts',
  'src/infrastructure/supabase/serverSceneSource.ts',
  'src/infrastructure/supabase/readScene.ts',
  'src/infrastructure/supabase/ruleProfiles.ts',
  'src/infrastructure/supabase/sceneTables.ts',
  'src/infrastructure/supabase/serverSearchStore.ts',
  'src/infrastructure/supabase/serverSessionMemory.ts',
  'src/infrastructure/supabase/serverSessionNotes.ts',
  'src/infrastructure/supabase/serverSessionSummaries.ts',
  'src/infrastructure/supabase/serverSkillBonuses.ts',
  'src/infrastructure/supabase/serverStoryLog.ts',
  'src/infrastructure/supabase/serverTrapStates.ts',
  'src/infrastructure/supabase/serverTurnStore.ts',
  'src/infrastructure/supabase/tableSettingsRow.ts',
  'src/infrastructure/supabase/tokenRow.ts',
  'src/infrastructure/supabase/trapRows.ts',
  'src/server',
  'src/server/ai/townDraftHandler.ts',
  'src/server/board/localScripts.ts',
];

export const SHARED_TARGET = 'supabase/functions/_shared';

const HEADER = (source) =>
  `// Generated from ${source} by scripts/sync-functions-shared.mjs. Do not edit: run \`npm run functions:sync\`.\n`;

function listFiles(directory, root) {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((item) => item.isFile())
    .map((item) => path.relative(root, path.join(item.parentPath, item.name)));
}

const hasExtension = (name) => /\.(ts|json)$/.test(name);

/** Deno wants the extension in relative imports; the web app's imports have none, except for data. */
export function withExtensions(source) {
  const extend = (_, start, specifier, end) =>
    `${start}${hasExtension(specifier) ? specifier : `${specifier}.ts`}${end}`;
  return source
    .replace(/^((?:import|export)\b[^;]*?\bfrom\s+')(\.{1,2}\/[^']*)(')/gm, extend)
    .replace(/^(import\s+')(\.{1,2}\/[^']*)(')/gm, extend)
    .replace(/(\bimport\(\s*')(\.{1,2}\/[^']*)(')/g, extend);
}

/** The files the function folder should hold, as `{ [path under the target]: content }`. */
export function renderShared(root) {
  const rendered = {};
  for (const entry of SHARED_SOURCES) {
    const files = hasExtension(entry) ? [entry] : listFiles(path.join(root, entry), root);
    for (const file of files) {
      const content = readFileSync(path.join(root, file), 'utf-8');
      // Supabase takes 5 MB of source per function, and the indentation of the data alone is 0.7 MB.
      rendered[file] = file.endsWith('.json')
        ? `${JSON.stringify(JSON.parse(content))}\n`
        : HEADER(file) + withExtensions(content);
    }
  }
  return rendered;
}

/** Writes the copies and removes the ones no longer shared. Returns the paths that changed. */
export function syncShared(root) {
  const rendered = renderShared(root);
  const target = path.join(root, SHARED_TARGET);
  const changed = [];
  for (const [file, content] of Object.entries(rendered)) {
    const destination = path.join(target, file);
    if (readFileOrNull(destination) !== content) {
      mkdirSync(path.dirname(destination), { recursive: true });
      writeFileSync(destination, content);
      changed.push(file);
    }
  }
  for (const stale of staleFiles(root, rendered)) {
    rmSync(path.join(target, stale));
    changed.push(stale);
  }
  return changed;
}

/** The paths where the committed copies differ from what `syncShared` would write. */
export function outOfDate(root) {
  const rendered = renderShared(root);
  const target = path.join(root, SHARED_TARGET);
  const differing = Object.entries(rendered)
    .filter(([file, content]) => readFileOrNull(path.join(target, file)) !== content)
    .map(([file]) => file);
  return [...differing, ...staleFiles(root, rendered)];
}

function staleFiles(root, rendered) {
  const target = path.join(root, SHARED_TARGET);
  if (!existsSync(target)) return [];
  return listFiles(target, target).filter((file) => !(file in rendered));
}

function readFileOrNull(file) {
  return existsSync(file) ? readFileSync(file, 'utf-8') : null;
}

/* v8 ignore start */
// Stryker disable all
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const changed = syncShared(root);
  process.stdout.write(
    changed.length === 0 ? 'Already in sync.\n' : `Updated:\n${changed.join('\n')}\n`,
  );
}
// Stryker restore all
/* v8 ignore stop */
