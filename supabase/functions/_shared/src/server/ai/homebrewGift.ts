// Generated from src/server/ai/homebrewGift.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HomebrewItem, HomebrewOrigin } from '../../domain/character/Homebrew.ts';
import type { HomebrewPolicy } from '../../domain/mechanics/HomebrewPolicy.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

/** Who an item is made for. */
export type GiftRecipient = {
  readonly name: string;
  readonly level: number;
  readonly profileId: string;
  readonly campaignTitle: string;
};

export type GiftStore = {
  /** A character that plays in the campaign, or null. */
  recipient(campaignId: string, characterId: string): Promise<GiftRecipient | null>;
  /** Leaves the item for the owner of the character, accepted at the table; the same item twice is one gift. */
  give(
    campaignId: string,
    characterId: string,
    item: HomebrewItem,
  ): Promise<'given' | 'too_many_gifts'>;
};

/** Reads the item a call asks to make, or says why there is none. */
export type ReadHomebrewCall = (
  args: ToolCall['args'],
  profile: RuleProfile,
  policy: HomebrewPolicy,
  level: number,
  made: { readonly id: string; readonly today: string; readonly origin: HomebrewOrigin },
) =>
  | { readonly ok: true; readonly item: HomebrewItem }
  | { readonly ok: false; readonly code: string; readonly detail: string };

export type HomebrewGiftDeps = {
  readonly readCall: ReadHomebrewCall;
  readonly gifts: GiftStore;
  readonly profiles: { load(profileId: string): Promise<RuleProfile | null> };
  homebrewFor: ByProfile<HomebrewPolicy>;
  clock: { now(): Date };
};

export type GiveHomebrew = (
  context: ToolContext,
  call: ToolCall,
  itemId: string,
) => Promise<ToolResult>;

/** Makes the item a call of the game master describes and leaves it for the player to take from their sheet. */
export const createHomebrewGift =
  (deps: HomebrewGiftDeps): GiveHomebrew =>
  async ({ campaignId }, call, itemId) => {
    const characterId = call.args.characterId as string;
    const recipient = await deps.gifts.recipient(campaignId, characterId);
    if (recipient === null) return fail(call, 'character_not_found');
    const policy = deps.homebrewFor(recipient.profileId);
    const profile = await deps.profiles.load(recipient.profileId);
    if (policy === null || profile === null) return fail(call, 'unavailable');
    const read = deps.readCall(call.args, profile, policy, recipient.level, {
      id: itemId,
      today: deps.clock.now().toISOString().slice(0, 10),
      origin: { kind: 'campaign', campaignId, campaignName: recipient.campaignTitle },
    });
    if (!read.ok) return fail(call, read.code, {}, read.detail);
    const given = await deps.gifts.give(campaignId, characterId, read.item);
    return given === 'given'
      ? succeed(call, { item: read.item.name, character: recipient.name })
      : fail(call, given);
  };
