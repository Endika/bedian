import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  outOfDate,
  renderShared,
  SHARED_SOURCES,
  SHARED_TARGET,
  syncShared,
  withExtensions,
} from '../../scripts/sync-functions-shared.mjs';

const REAL_ROOT = path.resolve(import.meta.dirname, '../..');

describe('the committed copies of the shared code', () => {
  // Mutation instruments the sources in its sandbox, so only the real tree can be compared.
  test.skipIf(process.env.MUTATION_RUN)('are exactly what the sync would write', () => {
    expect(outOfDate(REAL_ROOT)).toStrictEqual([]);
  });

  test('cover the board and dice domains, the rules and the SRD data, the CSPRNG, the AI ledger and contract with its Bedrock adapter, the scene, the server code and the stores', () => {
    expect(Object.keys(renderShared(REAL_ROOT)).sort()).toStrictEqual([
      'src/application/ai/GameMasterAI.ts',
      'src/application/ai/TextModel.ts',
      'src/application/ai/buildContext.ts',
      'src/application/ai/companionDraft.ts',
      'src/application/ai/companionInstructions.ts',
      'src/application/ai/companionPrompt.ts',
      'src/application/ai/dossierCompletion.ts',
      'src/application/ai/dossierCompletionPrompt.ts',
      'src/application/ai/dossierDraft.ts',
      'src/application/ai/dossierPrompt.ts',
      'src/application/ai/gmInstructions.ts',
      'src/application/ai/gmTools.ts',
      'src/application/ai/homebrewCall.ts',
      'src/application/ai/mapDraft.ts',
      'src/application/ai/mapPrompt.ts',
      'src/application/ai/narration.ts',
      'src/application/ai/proposals.ts',
      'src/application/ai/readJson.ts',
      'src/application/ai/renderAmbient.ts',
      'src/application/ai/renderCombat.ts',
      'src/application/ai/renderContext.ts',
      'src/application/ai/renderGround.ts',
      'src/application/ai/sessionSummary.ts',
      'src/application/ai/sessionSummaryPrompt.ts',
      'src/application/ai/sessionTranscript.ts',
      'src/application/ai/tokenEstimate.ts',
      'src/application/board/MapRepository.ts',
      'src/application/board/editor/blankMap.ts',
      'src/application/board/editor/entities.ts',
      'src/application/board/fogCodec.ts',
      'src/application/board/generated/buildMap.ts',
      'src/application/board/generated/mapJson.ts',
      'src/application/board/mapCodec.ts',
      'src/application/campaign/CampaignSeats.ts',
      'src/application/campaign/companion/CompanionWriter.ts',
      'src/application/campaign/companion/companionJson.ts',
      'src/application/campaign/dossier/CampaignWriter.ts',
      'src/application/character/CharacterRepository.ts',
      'src/application/character/characterDto.ts',
      'src/application/character/companion/buildCompanion.ts',
      'src/application/character/homebrewDto.ts',
      'src/application/character/levelUp/autoLevel.ts',
      'src/application/character/levelUp/increases.ts',
      'src/application/character/levelUp/plan.ts',
      'src/application/character/levelUp/requests.ts',
      'src/application/character/levelUp/rollSeed.ts',
      'src/application/character/levelUp/state.ts',
      'src/application/character/schema.ts',
      'src/application/character/sheet/homebrew.ts',
      'src/application/character/sheet/homebrewDraft.ts',
      'src/application/character/wizard/ProfileSource.ts',
      'src/application/character/wizard/RandomSource.ts',
      'src/application/character/wizard/abilities.ts',
      'src/application/character/wizard/autofill.ts',
      'src/application/character/wizard/books.ts',
      'src/application/character/wizard/build.ts',
      'src/application/character/wizard/catalogue.ts',
      'src/application/character/wizard/classChoices.ts',
      'src/application/character/wizard/cleared.ts',
      'src/application/character/wizard/draft.ts',
      'src/application/character/wizard/draftStorage.ts',
      'src/application/character/wizard/equipment.ts',
      'src/application/character/wizard/issueMessages.ts',
      'src/application/character/wizard/names.ts',
      'src/application/character/wizard/origin.ts',
      'src/application/character/wizard/preview.ts',
      'src/application/character/wizard/reducer.ts',
      'src/application/character/wizard/spells.ts',
      'src/application/character/wizard/steps.ts',
      'src/application/character/wizard/summary.ts',
      'src/application/character/wizard/validate.ts',
      'src/application/compendium/CompendiumRepository.ts',
      'src/application/compendium/categories.ts',
      'src/application/compendium/classInfo.ts',
      'src/application/compendium/classTable.ts',
      'src/application/compendium/criteria.ts',
      'src/application/compendium/equipment.ts',
      'src/application/compendium/format.ts',
      'src/application/compendium/listings.ts',
      'src/application/compendium/loadListing.ts',
      'src/application/compendium/messages.ts',
      'src/application/compendium/normalize.ts',
      'src/application/compendium/required.ts',
      'src/application/compendium/richText.ts',
      'src/application/compendium/rules.ts',
      'src/application/compendium/spellLinks.ts',
      'src/application/compendium/spellcastingClasses.ts',
      'src/application/dice/RollMessage.ts',
      'src/application/gamelog/GameEvent.ts',
      'src/application/gamelog/combatEvents.ts',
      'src/application/gamelog/combatLabels.ts',
      'src/application/gamelog/combatLines.ts',
      'src/application/gamelog/readers.ts',
      'src/application/rest/RestGateway.ts',
      'src/application/rest/restTexts.ts',
      'src/composition/composeGm.ts',
      'src/content/ambient/index.ts',
      'src/content/ambient/scripts.es.json',
      'src/content/creatures/images.ts',
      'src/content/people/portraits.ts',
      'src/content/srd-5.2/abilities.json',
      'src/content/srd-5.2/backgrounds.json',
      'src/content/srd-5.2/classes.json',
      'src/content/srd-5.2/currencies.json',
      'src/content/srd-5.2/effects.json',
      'src/content/srd-5.2/equipment.json',
      'src/content/srd-5.2/feats.json',
      'src/content/srd-5.2/game-tables.json',
      'src/content/srd-5.2/index.ts',
      'src/content/srd-5.2/languages.json',
      'src/content/srd-5.2/magic-item-tables.json',
      'src/content/srd-5.2/magic-items.json',
      'src/content/srd-5.2/monster-index.json',
      'src/content/srd-5.2/monsters-1.json',
      'src/content/srd-5.2/monsters-2.json',
      'src/content/srd-5.2/monsters-3.json',
      'src/content/srd-5.2/monsters-4.json',
      'src/content/srd-5.2/poisons.json',
      'src/content/srd-5.2/profile.json',
      'src/content/srd-5.2/rules.json',
      'src/content/srd-5.2/skills.json',
      'src/content/srd-5.2/species.json',
      'src/content/srd-5.2/spells.json',
      'src/content/srd-5.2/terms.json',
      'src/content/srd-5.2/xp.json',
      'src/domain/ai/CostLedger.ts',
      'src/domain/ambient/AmbientScript.ts',
      'src/domain/ambient/patrolRoute.ts',
      'src/domain/ambient/planWalks.ts',
      'src/domain/assets/imageHeader.ts',
      'src/domain/board/BoardToken.ts',
      'src/domain/board/GridMap.ts',
      'src/domain/board/GridMapError.ts',
      'src/domain/board/MoveError.ts',
      'src/domain/board/TokenTraits.ts',
      'src/domain/board/areaCells.ts',
      'src/domain/board/arrivalPlan.ts',
      'src/domain/board/assertGridMap.ts',
      'src/domain/board/boardName.ts',
      'src/domain/board/cleanText.ts',
      'src/domain/board/clues.ts',
      'src/domain/board/copyCells.ts',
      'src/domain/board/coverPortrait.ts',
      'src/domain/board/creaturePortrait.ts',
      'src/domain/board/doors.ts',
      'src/domain/board/edgeChanges.ts',
      'src/domain/board/edgeShapes.ts',
      'src/domain/board/edges.ts',
      'src/domain/board/encounter/placeFoes.ts',
      'src/domain/board/findPath.ts',
      'src/domain/board/findPathNear.ts',
      'src/domain/board/fog/FogMemory.ts',
      'src/domain/board/fog/brush.ts',
      'src/domain/board/footprint.ts',
      'src/domain/board/formation.ts',
      'src/domain/board/gridLine.ts',
      'src/domain/board/groundRows.ts',
      'src/domain/board/hitPoints.ts',
      'src/domain/board/lights.ts',
      'src/domain/board/moveStep.ts',
      'src/domain/board/openGround.ts',
      'src/domain/board/pastePlan.ts',
      'src/domain/board/plan/RoomPlan.ts',
      'src/domain/board/plan/furnishRooms.ts',
      'src/domain/board/plan/mapRequest.ts',
      'src/domain/board/plan/parseRoomPlan.ts',
      'src/domain/board/plan/placeSecrets.ts',
      'src/domain/board/plan/roomMaterial.ts',
      'src/domain/board/plan/sharedWall.ts',
      'src/domain/board/privacy.ts',
      'src/domain/board/propCatalog.ts',
      'src/domain/board/props.ts',
      'src/domain/board/secrets/hidingCreatures.ts',
      'src/domain/board/secrets/noticeAlong.ts',
      'src/domain/board/secrets/revealFoundDoors.ts',
      'src/domain/board/secrets/srdTraps.ts',
      'src/domain/board/secrets/walkSecrets.ts',
      'src/domain/board/secrets/zoneEntries.ts',
      'src/domain/board/tokenBars.ts',
      'src/domain/board/tokenConditions.ts',
      'src/domain/board/tokenLabel.ts',
      'src/domain/board/traps.ts',
      'src/domain/board/validateMove.ts',
      'src/domain/board/visibility/computeVisibility.ts',
      'src/domain/board/visibility/lightLevels.ts',
      'src/domain/board/visibility/opacity.ts',
      'src/domain/board/visibility/shadowcast.ts',
      'src/domain/board/vitalStatus.ts',
      'src/domain/campaign/barColors.ts',
      'src/domain/campaign/companion/companionRequest.ts',
      'src/domain/campaign/distanceUnit.ts',
      'src/domain/campaign/dossier/Dossier.ts',
      'src/domain/campaign/dossier/dossierGaps.ts',
      'src/domain/campaign/dossier/draftRequest.ts',
      'src/domain/campaign/dossier/fillDossier.ts',
      'src/domain/campaign/dossier/foeText.ts',
      'src/domain/campaign/dossier/linkLegacyDossier.ts',
      'src/domain/campaign/dossier/parseDossier.ts',
      'src/domain/campaign/proposal/proposalRequest.ts',
      'src/domain/campaign/replyLength.ts',
      'src/domain/campaign/sessionRequest.ts',
      'src/domain/campaign/tableSettings.ts',
      'src/domain/campaign/turn/turnRequest.ts',
      'src/domain/character/Advancement.ts',
      'src/domain/character/Character.ts',
      'src/domain/character/CharacterRulesError.ts',
      'src/domain/character/DerivedStats.ts',
      'src/domain/character/Homebrew.ts',
      'src/domain/character/ValidationIssue.ts',
      'src/domain/character/abilityScoreGeneration.ts',
      'src/domain/character/companionPersonality.ts',
      'src/domain/character/creation.ts',
      'src/domain/character/defaultPortrait.ts',
      'src/domain/character/deriveStats.ts',
      'src/domain/character/levelUp.ts',
      'src/domain/combat/CombatBrief.ts',
      'src/domain/dice/DiceSpec.ts',
      'src/domain/dice/DiceSpecError.ts',
      'src/domain/dice/RollOutcome.ts',
      'src/domain/dice/commitment.ts',
      'src/domain/dice/evaluateSpec.ts',
      'src/domain/dice/outcomeFromFaces.ts',
      'src/domain/dice/parseDiceSpec.ts',
      'src/domain/dice/plainDamage.ts',
      'src/domain/dice/rollDice.ts',
      'src/domain/gamelog/message.ts',
      'src/domain/mechanics/AdvancementPolicy.ts',
      'src/domain/mechanics/CombatPolicy.ts',
      'src/domain/mechanics/DerivationPolicy.ts',
      'src/domain/mechanics/HomebrewPolicy.ts',
      'src/domain/mechanics/MechanicsError.ts',
      'src/domain/mechanics/MechanicsRegistry.ts',
      'src/domain/mechanics/MovementPolicy.ts',
      'src/domain/mechanics/NeedsPolicy.ts',
      'src/domain/mechanics/PerceptionPolicy.ts',
      'src/domain/mechanics/RestPolicy.ts',
      'src/domain/mechanics/SheetLayout.ts',
      'src/domain/mechanics/VisionPolicy.ts',
      'src/domain/mechanics/dayCost.ts',
      'src/domain/mechanics/homebrewAtTable.ts',
      'src/domain/mechanics/homebrewHealing.ts',
      'src/domain/mechanics/mechanicsIds.ts',
      'src/domain/mechanics/srd/abilityScores.ts',
      'src/domain/mechanics/srd/armorClass.ts',
      'src/domain/mechanics/srd/attempt.ts',
      'src/domain/mechanics/srd/classAdvancement.ts',
      'src/domain/mechanics/srd/combatStats.ts',
      'src/domain/mechanics/srd/creationAbilities.ts',
      'src/domain/mechanics/srd/creationChoices.ts',
      'src/domain/mechanics/srd/creationEquipment.ts',
      'src/domain/mechanics/srd/creationProficiencies.ts',
      'src/domain/mechanics/srd/creationRedundancy.ts',
      'src/domain/mechanics/srd/effects.ts',
      'src/domain/mechanics/srd/featChoices.ts',
      'src/domain/mechanics/srd/featPicks.ts',
      'src/domain/mechanics/srd/featureRequests.ts',
      'src/domain/mechanics/srd/hitPoints.ts',
      'src/domain/mechanics/srd/levelUpApply.ts',
      'src/domain/mechanics/srd/levelUpOptions.ts',
      'src/domain/mechanics/srd/multiclass.ts',
      'src/domain/mechanics/srd/proficiencies.ts',
      'src/domain/mechanics/srd/replacements.ts',
      'src/domain/mechanics/srd/resolveCharacter.ts',
      'src/domain/mechanics/srd/restFacts.ts',
      'src/domain/mechanics/srd/sheetHitPoints.ts',
      'src/domain/mechanics/srd/skillBonuses.ts',
      'src/domain/mechanics/srd/skillOffers.ts',
      'src/domain/mechanics/srd/skills.ts',
      'src/domain/mechanics/srd/speed.ts',
      'src/domain/mechanics/srd/spellRules.ts',
      'src/domain/mechanics/srd/spellcasting.ts',
      'src/domain/mechanics/srd/srdAdvancement.ts',
      'src/domain/mechanics/srd/srdCombat.ts',
      'src/domain/mechanics/srd/srdCreation.ts',
      'src/domain/mechanics/srd/srdDerivation.ts',
      'src/domain/mechanics/srd/srdHomebrew.ts',
      'src/domain/mechanics/srd/srdMovement.ts',
      'src/domain/mechanics/srd/srdNeeds.ts',
      'src/domain/mechanics/srd/srdPerception.ts',
      'src/domain/mechanics/srd/srdRest.ts',
      'src/domain/mechanics/srd/srdSheetFacts.ts',
      'src/domain/mechanics/srd/srdSheetLayout.ts',
      'src/domain/mechanics/srd/srdVision.ts',
      'src/domain/mechanics/srd/subclassSpells.ts',
      'src/domain/mechanics/srd/tokenTraits.ts',
      'src/domain/mechanics/srd/weaponAttacks.ts',
      'src/domain/mechanics/srd/weaponMasteries.ts',
      'src/domain/rules/ProfileError.ts',
      'src/domain/rules/RuleProfile.ts',
      'src/domain/rules/abilityModifier.ts',
      'src/domain/rules/assertGameTables.ts',
      'src/domain/rules/grants.ts',
      'src/domain/rules/resolveProfile.ts',
      'src/domain/shared/Rng.ts',
      'src/domain/shared/hexColor.ts',
      'src/domain/shared/lists.ts',
      'src/domain/shared/seedOf.ts',
      'src/domain/shared/seededRng.ts',
      'src/domain/shared/trimSpaces.ts',
      'src/domain/shared/units.ts',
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
      'src/infrastructure/character/srdProfileSource.ts',
      'src/infrastructure/character/srdRuleProfiles.ts',
      'src/infrastructure/compendium/srdCreatureSource.ts',
      'src/infrastructure/r2/r2ObjectStorage.ts',
      'src/infrastructure/random/cryptoRng.ts',
      'src/infrastructure/supabase/aiCast.ts',
      'src/infrastructure/supabase/characterSheet.ts',
      'src/infrastructure/supabase/combatRows.ts',
      'src/infrastructure/supabase/markJson.ts',
      'src/infrastructure/supabase/restSetup.ts',
      'src/infrastructure/supabase/serverAiLedger.ts',
      'src/infrastructure/supabase/serverAssetStore.ts',
      'src/infrastructure/supabase/serverBestiary.ts',
      'src/infrastructure/supabase/serverBoardStore.ts',
      'src/infrastructure/supabase/serverCampaignTable.ts',
      'src/infrastructure/supabase/serverCastRoster.ts',
      'src/infrastructure/supabase/serverCombatStore.ts',
      'src/infrastructure/supabase/serverConditions.ts',
      'src/infrastructure/supabase/serverFighters.ts',
      'src/infrastructure/supabase/serverGameLogStore.ts',
      'src/infrastructure/supabase/serverGiftStore.ts',
      'src/infrastructure/supabase/serverHomebrewTables.ts',
      'src/infrastructure/supabase/serverMapLibrary.ts',
      'src/infrastructure/supabase/serverPartyVitals.ts',
      'src/infrastructure/supabase/serverPlaceSource.ts',
      'src/infrastructure/supabase/serverProposalStore.ts',
      'src/infrastructure/supabase/serverRestStore.ts',
      'src/infrastructure/supabase/serverRollStore.ts',
      'src/infrastructure/supabase/serverRoundLog.ts',
      'src/infrastructure/supabase/serverSceneSource.ts',
      'src/infrastructure/supabase/serverSearchStore.ts',
      'src/infrastructure/supabase/serverSessionMemory.ts',
      'src/infrastructure/supabase/serverSessionSummaries.ts',
      'src/infrastructure/supabase/serverSkillBonuses.ts',
      'src/infrastructure/supabase/serverStoryLog.ts',
      'src/infrastructure/supabase/serverTrapStates.ts',
      'src/infrastructure/supabase/serverTurnStore.ts',
      'src/infrastructure/supabase/tableSettingsRow.ts',
      'src/infrastructure/supabase/tokenRow.ts',
      'src/infrastructure/supabase/trapRows.ts',
      'src/server/ai/bedrockEnv.ts',
      'src/server/ai/budget.ts',
      'src/server/ai/combatToolRunner.ts',
      'src/server/ai/combatantToolRunner.ts',
      'src/server/ai/companionDraftBody.ts',
      'src/server/ai/companionDraftHandler.ts',
      'src/server/ai/companionDraftPorts.ts',
      'src/server/ai/companionPorts.ts',
      'src/server/ai/companionToolRunner.ts',
      'src/server/ai/companionTurnHandler.ts',
      'src/server/ai/companionVoice.ts',
      'src/server/ai/dossierBody.ts',
      'src/server/ai/dossierHandler.ts',
      'src/server/ai/dossierPorts.ts',
      'src/server/ai/gmAccess.ts',
      'src/server/ai/gmBody.ts',
      'src/server/ai/gmHttp.ts',
      'src/server/ai/gmPorts.ts',
      'src/server/ai/gmToolRunner.ts',
      'src/server/ai/gmTurnHandler.ts',
      'src/server/ai/homebrewGift.ts',
      'src/server/ai/mapDraftBody.ts',
      'src/server/ai/mapDraftHandler.ts',
      'src/server/ai/mapDraftPorts.ts',
      'src/server/ai/meteredModel.ts',
      'src/server/ai/placeTravel.ts',
      'src/server/ai/ports.ts',
      'src/server/ai/proposalBody.ts',
      'src/server/ai/proposalHandler.ts',
      'src/server/ai/proposalNames.ts',
      'src/server/ai/proposalPorts.ts',
      'src/server/ai/toolResult.ts',
      'src/server/ai/turnLoop.ts',
      'src/server/ai/turnShape.ts',
      'src/server/assets/assetsHttp.ts',
      'src/server/assets/body.ts',
      'src/server/assets/cleanup.ts',
      'src/server/assets/confirmUploadHandler.ts',
      'src/server/assets/deleteAccountHandler.ts',
      'src/server/assets/env.ts',
      'src/server/assets/ports.ts',
      'src/server/assets/probe.ts',
      'src/server/assets/rules.ts',
      'src/server/assets/s3Presign.ts',
      'src/server/assets/signUrlsHandler.ts',
      'src/server/assets/tidyHandler.ts',
      'src/server/assets/uploadUrlHandler.ts',
      'src/server/auth.ts',
      'src/server/aws/sigv4.ts',
      'src/server/board/activateHandler.ts',
      'src/server/board/aiFound.ts',
      'src/server/board/ambientHandler.ts',
      'src/server/board/ambientWalk.ts',
      'src/server/board/arrivalAtCentre.ts',
      'src/server/board/barsHandler.ts',
      'src/server/board/betterMarks.ts',
      'src/server/board/boardBody.ts',
      'src/server/board/boardHttp.ts',
      'src/server/board/borderHandler.ts',
      'src/server/board/castTokens.ts',
      'src/server/board/copyHandler.ts',
      'src/server/board/createHandler.ts',
      'src/server/board/disguiseHandler.ts',
      'src/server/board/doorHandler.ts',
      'src/server/board/edgesHandler.ts',
      'src/server/board/fogHandler.ts',
      'src/server/board/gatherHandler.ts',
      'src/server/board/gmBoard.ts',
      'src/server/board/goToMapHandler.ts',
      'src/server/board/moveHandler.ts',
      'src/server/board/newTokens.ts',
      'src/server/board/noticeDcHandler.ts',
      'src/server/board/patchHandler.ts',
      'src/server/board/placeHandler.ts',
      'src/server/board/placeManyHandler.ts',
      'src/server/board/playerView.ts',
      'src/server/board/ports.ts',
      'src/server/board/removeCopiesHandler.ts',
      'src/server/board/removeHandler.ts',
      'src/server/board/revealHandler.ts',
      'src/server/board/routeHandler.ts',
      'src/server/board/searchHandler.ts',
      'src/server/board/secretActHandler.ts',
      'src/server/board/secretsHandler.ts',
      'src/server/board/sheetHitPoints.ts',
      'src/server/board/sight.ts',
      'src/server/board/startingHp.ts',
      'src/server/board/tokenControl.ts',
      'src/server/board/transferHandler.ts',
      'src/server/board/trapFinish.ts',
      'src/server/board/trapPlay.ts',
      'src/server/board/viewHandler.ts',
      'src/server/combat/actBody.ts',
      'src/server/combat/actContext.ts',
      'src/server/combat/actHandler.ts',
      'src/server/combat/actionPlan.ts',
      'src/server/combat/aiCombat.ts',
      'src/server/combat/attackDice.ts',
      'src/server/combat/attackPlan.ts',
      'src/server/combat/boardTurns.ts',
      'src/server/combat/combatBody.ts',
      'src/server/combat/combatHttp.ts',
      'src/server/combat/combatLog.ts',
      'src/server/combat/combatRoller.ts',
      'src/server/combat/damage.ts',
      'src/server/combat/economy.ts',
      'src/server/combat/effectHandler.ts',
      'src/server/combat/effectPlan.ts',
      'src/server/combat/endHandler.ts',
      'src/server/combat/endTurnHandler.ts',
      'src/server/combat/holdHandler.ts',
      'src/server/combat/inCombat.ts',
      'src/server/combat/initiative.ts',
      'src/server/combat/joinCombat.ts',
      'src/server/combat/opportunity.ts',
      'src/server/combat/ports.ts',
      'src/server/combat/reach.ts',
      'src/server/combat/reactors.ts',
      'src/server/combat/savePlan.ts',
      'src/server/combat/saveResolution.ts',
      'src/server/combat/sceneReader.ts',
      'src/server/combat/standing.ts',
      'src/server/combat/startHandler.ts',
      'src/server/combat/turnFlow.ts',
      'src/server/combat/turnOrder.ts',
      'src/server/combat/uuidFromKey.ts',
      'src/server/combat/viewHandler.ts',
      'src/server/dice/ports.ts',
      'src/server/dice/revealHandler.ts',
      'src/server/dice/rollBody.ts',
      'src/server/dice/rollHandler.ts',
      'src/server/dice/rollHttp.ts',
      'src/server/env.ts',
      'src/server/gamelog/gameLogHttp.ts',
      'src/server/gamelog/messageBody.ts',
      'src/server/gamelog/messageHandler.ts',
      'src/server/gamelog/ports.ts',
      'src/server/gamelog/rollEvents.ts',
      'src/server/http.ts',
      'src/server/ids.ts',
      'src/server/record.ts',
      'src/server/rest/journey.ts',
      'src/server/rest/needsPlan.ts',
      'src/server/rest/ports.ts',
      'src/server/rest/restApply.ts',
      'src/server/rest/restBody.ts',
      'src/server/rest/restCompanions.ts',
      'src/server/rest/restHandler.ts',
      'src/server/rest/restHttp.ts',
      'src/server/rest/restPlan.ts',
      'src/server/rest/restPreview.ts',
      'src/server/rest/restTable.ts',
      'src/server/session/ports.ts',
      'src/server/session/summaryBody.ts',
      'src/server/session/summaryHandler.ts',
      'src/server/turn/advanceBody.ts',
      'src/server/turn/advanceHandler.ts',
      'src/server/turn/openStoryBody.ts',
      'src/server/turn/openStoryHandler.ts',
      'src/server/turn/stepEvents.ts',
      'src/server/turn/turnPorts.ts',
    ]);
    expect(SHARED_SOURCES).toContain('src/server');
    expect(SHARED_TARGET).toBe('supabase/functions/_shared');
  });

  test('only ever import files that are copied too', () => {
    const copied = new Set(Object.keys(renderShared(REAL_ROOT)));
    for (const [file, content] of Object.entries(renderShared(REAL_ROOT))) {
      for (const [, specifier] of content.matchAll(/\bfrom\s+'(\.{1,2}\/[^']+)'/g)) {
        const target = path.posix.normalize(
          path.posix.join(path.posix.dirname(file), specifier as string),
        );
        expect([file, target, copied.has(target)]).toStrictEqual([file, target, true]);
      }
    }
  });
});

describe('withExtensions', () => {
  test('adds .ts to relative imports and exports, keeping the quotes and the rest', () => {
    const source = [
      "import { a } from './a';",
      "import type { B } from '../b/c';",
      "export { d } from '../../d';",
      "import e from './e.ts';",
      "import { f } from 'npm:f';",
      "import { g } from '@scope/g';",
      'const text = "from \'./not-an-import\'";',
    ].join('\n');
    expect(withExtensions(source)).toBe(
      [
        "import { a } from './a.ts';",
        "import type { B } from '../b/c.ts';",
        "export { d } from '../../d.ts';",
        "import e from './e.ts';",
        "import { f } from 'npm:f';",
        "import { g } from '@scope/g';",
        'const text = "from \'./not-an-import\'";',
      ].join('\n'),
    );
  });

  test('also rewrites imports for side effects and dynamic imports', () => {
    expect(
      withExtensions("import './x';\nconst m = await import('./y');\nawait import('npm:z');"),
    ).toBe("import './x.ts';\nconst m = await import('./y.ts');\nawait import('npm:z');");
  });

  test('keeps the extension of an import of data, and its attributes', () => {
    const source = "const m = import('./x.json', { with: { type: 'json' } });";
    expect(withExtensions(source)).toBe(source);
  });

  test('adds .ts to a name with .ts or .json only in the middle', () => {
    expect(withExtensions("import { a } from './rows.tsv';")).toBe(
      "import { a } from './rows.tsv.ts';",
    );
  });

  test('leaves alone what only looks like an import in the middle of a line', () => {
    const source = [
      "// see import { a } from './a'",
      "// see export { d } from './d'",
      "// see import './x'",
    ].join('\n');
    expect(withExtensions(source)).toBe(source);
  });

  test('copes with any spacing after from, import and import(', () => {
    expect(
      withExtensions("export { a } from  './a';\nimport  './x';\nconst m = import(\n  './y');"),
    ).toBe("export { a } from  './a.ts';\nimport  './x.ts';\nconst m = import(\n  './y.ts');");
  });

  test('rewrites parent folders and names of any length in every kind of import', () => {
    expect(
      withExtensions(
        "import { a } from '../abc';\nimport '../xyz';\nconst m = import('../yz');\nconst n = import('./yz');\nimport './xyz';",
      ),
    ).toBe(
      "import { a } from '../abc.ts';\nimport '../xyz.ts';\nconst m = import('../yz.ts');\nconst n = import('./yz.ts');\nimport './xyz.ts';",
    );
  });

  test('handles imports that span several lines', () => {
    expect(withExtensions("import {\n  a,\n  b,\n} from './x';")).toBe(
      "import {\n  a,\n  b,\n} from './x.ts';",
    );
  });
});

const isFile = (entry: string) => /\.(ts|json)$/.test(entry);

describe('syncShared', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'sync-'));
    const write = (file: string, content: string) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    };
    write('src/application/ai/GameMasterAI.ts', 'export const a = 1;\n');
    write('src/application/ai/gmTools.ts', 'export const t = 1;\n');
    write('src/application/ai/narration.ts', 'export const n = 1;\n');
    write('src/application/ai/renderAmbient.ts', 'export const r = 1;\n');
    write('src/content/ambient/index.ts', 'export const a = 1;\n');
    write('src/content/ambient/scripts.es.json', '[]\n');
    write('src/content/creatures/images.ts', 'export const i = 1;\n');
    write('src/content/people/portraits.ts', 'export const p = 1;\n');
    write('src/domain/ambient/x.ts', 'export const x = 1;\n');
    write('src/application/ai/GmGateway.ts', 'export const client = 1;\n');
    write('src/application/board/MapRepository.ts', 'export const r = 1;\n');
    write('src/application/board/fogCodec.ts', 'export const f = 1;\n');
    write('src/application/board/mapCodec.ts', 'export const c = 1;\n');
    write('src/application/board/other.ts', 'export const o = 1;\n');
    write('src/application/character/schema.ts', 'export const s = 1;\n');
    write('src/composition/composeGm.ts', 'export const compose = 1;\n');
    write('src/infrastructure/supabase/serverBoardStore.ts', 'export const b = 1;\n');
    write('src/domain/board/g.ts', 'export const g = 1;\n');
    write('src/domain/mechanics/MovementPolicy.ts', 'export type M = 1;\n');
    write('src/domain/mechanics/VisionPolicy.ts', 'export type V = 1;\n');
    write('src/domain/mechanics/srd/srdMovement.ts', 'export const m = 1;\n');
    write('src/domain/mechanics/srd/srdVision.ts', 'export const v = 1;\n');
    write('src/domain/mechanics/Other.ts', 'export const o = 1;\n');
    write('src/domain/ai/l.ts', 'export const l = 1;\n');
    write('src/domain/campaign/dossier/d.ts', 'export const d = 1;\n');
    write('src/domain/campaign/proposal/p.ts', 'export const p = 1;\n');
    write('src/domain/campaign/turn/t.ts', 'export const t = 1;\n');
    write('src/application/board/generated/x.ts', 'export const x = 1;\n');
    write('src/application/campaign/companion/x.ts', 'export const x = 1;\n');
    write('src/application/character/companion/x.ts', 'export const x = 1;\n');
    write('src/application/character/levelUp/x.ts', 'export const x = 1;\n');
    write('src/application/character/wizard/x.ts', 'export const x = 1;\n');
    write('src/application/compendium/x.ts', 'export const x = 1;\n');
    write('src/domain/campaign/companion/x.ts', 'export const x = 1;\n');
    write('src/domain/assets/h.ts', 'export const h = 1;\n');
    write('src/domain/dice/a.ts', "import { b } from './b';\n");
    write('src/domain/dice/deep/b.ts', 'export const b = 1;\n');
    write('src/domain/shared/Rng.ts', 'export type Rng = 1;\n');
    write('src/domain/shared/lists.ts', 'export const sum = 1;\n');
    write('src/domain/shared/other.ts', 'export const other = 1;\n');
    write('src/infrastructure/ai/jsonShape.ts', 'export const j = 1;\n');
    write('src/infrastructure/ai/narrationReply.ts', 'export const n = 1;\n');
    write('src/infrastructure/ai/toolSchema.ts', 'export const ts = 1;\n');
    write('src/infrastructure/ai/scriptedGameMaster.ts', 'export const g = 1;\n');
    write('src/infrastructure/ai/unavailableGameMaster.ts', 'export const u = 1;\n');
    write('src/infrastructure/ai/bedrockGameMaster.ts', 'export const bedrock = 1;\n');
    write('src/infrastructure/ai/localGameMaster.ts', 'export const local = 1;\n');
    write('src/infrastructure/supabase/serverAiLedger.ts', 'export const l = 1;\n');
    write('src/infrastructure/r2/r2ObjectStorage.ts', 'export const r = 1;\n');
    write('src/infrastructure/supabase/serverAssetStore.ts', 'export const a = 1;\n');
    write('src/infrastructure/random/cryptoRng.ts', 'export const c = 1;\n');
    write('src/infrastructure/supabase/serverRollStore.ts', 'export const s = 1;\n');
    write('src/infrastructure/supabase/tokenRow.ts', 'export const row = 1;\n');
    write('src/server/dice/x.ts', 'export const x = 1;\n');
    write('src/domain/character/c.ts', 'export const c = 1;\n');
    write('src/domain/combat/c.ts', 'export const c = 1;\n');
    write('src/domain/rules/r.ts', 'export const r = 1;\n');
    for (const file of SHARED_SOURCES.filter(isFile)) {
      if (!existsSync(path.join(root, file))) {
        write(file, file.endsWith('.json') ? '{ "data": 1 }\n' : 'export const s = 1;\n');
      }
    }
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const everyCopy = () => Object.keys(renderShared(root));
  const copy = (file: string) => readFileSync(path.join(root, SHARED_TARGET, file), 'utf-8');

  test('writes every copy with a header that says where it came from and how to refresh it', () => {
    const changed = syncShared(root);
    expect(changed).toStrictEqual(everyCopy());
    expect(changed).toEqual(expect.arrayContaining(SHARED_SOURCES.filter(isFile)));
    expect(copy('src/domain/dice/a.ts')).toBe(
      "// Generated from src/domain/dice/a.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.\nimport { b } from './b.ts';\n",
    );
    expect(copy('src/domain/dice/deep/b.ts')).toContain('export const b = 1;');
    expect(() => copy('src/domain/shared/other.ts')).toThrow();
    expect(() => copy('src/infrastructure/ai/localGameMaster.ts')).toThrow();
    expect(() => copy('src/application/ai/GmGateway.ts')).toThrow();
  });

  test('copies the data as it is, without a header, as JSON has no comments', () => {
    syncShared(root);
    expect(copy('src/content/srd-5.2/classes.json')).toBe('{ "data": 1 }\n');
  });

  test('changes nothing the second time', () => {
    syncShared(root);
    expect(syncShared(root)).toStrictEqual([]);
    expect(outOfDate(root)).toStrictEqual([]);
  });

  test('rewrites a copy that was edited and reports it', () => {
    syncShared(root);
    writeFileSync(path.join(root, SHARED_TARGET, 'src/server/dice/x.ts'), 'tampered');
    expect(outOfDate(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(syncShared(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(copy('src/server/dice/x.ts')).toContain('export const x = 1;');
  });

  test('reports a source that has no copy yet', () => {
    expect(outOfDate(root)).toStrictEqual(everyCopy());
  });

  test('removes a copy whose source is gone, and says so', () => {
    syncShared(root);
    rmSync(path.join(root, 'src/server/dice/x.ts'));
    expect(outOfDate(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(syncShared(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(() => copy('src/server/dice/x.ts')).toThrow();
  });

  test('has nothing to remove when the target does not exist', () => {
    expect(outOfDate(root)).toStrictEqual(everyCopy());
    expect(syncShared(root)).toStrictEqual(everyCopy());
  });
});
