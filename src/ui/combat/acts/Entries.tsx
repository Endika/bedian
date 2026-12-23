import {
  CUSTOM_ATTACK,
  CUSTOM_SAVE,
  NO_ENTRIES,
  NO_STAT_BLOCK,
  STAT_BLOCK_FAILED,
  STAT_BLOCK_LOADING,
} from '../../../application/combat/combatTexts';
import { type EntryChoice, entryAttacks, entrySaves } from '../../../application/combat/gmActs';
import type { StatBlock } from '../useStatBlock';
import { ListButton, Notice } from './fields';

const NOTICES = {
  loading: STAT_BLOCK_LOADING,
  failed: STAT_BLOCK_FAILED,
  none: NO_STAT_BLOCK,
  ready: NO_ENTRIES,
} as const;

/** The entries of the stat block of the creature, and the way to make one up. */
export function Entries({
  kind,
  stat,
  onEntry,
  onCustom,
}: {
  kind: 'attack' | 'save';
  stat: StatBlock;
  onEntry(entry: EntryChoice): void;
  onCustom(): void;
}) {
  const { monster, abilities, damageTypes, state } = stat;
  const attacks = kind === 'attack';
  const entries =
    monster === null
      ? []
      : attacks
        ? entryAttacks(monster, damageTypes)
        : entrySaves(monster, abilities, damageTypes);
  return (
    <>
      {entries.length === 0 ? <Notice>{NOTICES[state]}</Notice> : null}
      <ul class="token-menu-acts-list">
        {entries.map((entry) => (
          <ListButton key={entry.id} onClick={() => onEntry(entry)}>
            {entry.label}
          </ListButton>
        ))}
        <ListButton onClick={onCustom}>{attacks ? CUSTOM_ATTACK : CUSTOM_SAVE}</ListButton>
      </ul>
    </>
  );
}
