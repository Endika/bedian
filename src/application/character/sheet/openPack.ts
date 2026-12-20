import type { Character } from '../../../domain/character/Character';
import type { Item, RuleProfile } from '../../../domain/rules/RuleProfile';
import { catalogueOf } from '../wizard/catalogue';
import { MAX_STACK, withItem } from './edits';

export interface Received {
  readonly name: string;
  readonly quantity: number;
}

export type PackOpening =
  | {
      readonly opened: true;
      readonly character: Character;
      readonly packName: string;
      readonly received: readonly Received[];
    }
  | { readonly opened: false; readonly reason: 'not-a-pack' | 'not-held' }
  | {
      readonly opened: false;
      readonly reason: 'full';
      readonly packName: string;
      readonly itemName: string;
    };

const withOnePackLess = (character: Character, packId: string): Character => ({
  ...character,
  equipment: character.equipment.flatMap((entry) => {
    if (entry.itemId !== packId) return [entry];
    return entry.quantity > 1 ? [{ ...entry, quantity: entry.quantity - 1 }] : [];
  }),
});

/**
 * Opens one pack of a stack: the stack loses a unit, the stack is gone at none, and what the pack holds joins the stacks
 * the character has of it, or starts them. Nothing else changes. If a stack would pass the limit of a stack, nothing opens.
 */
export function openPack(character: Character, profile: RuleProfile, packId: string): PackOpening {
  const catalogue = catalogueOf(profile);
  const pack = catalogue.find(({ id }) => id === packId);
  const contents = pack?.contents ?? [];
  if (contents.length === 0) return { opened: false, reason: 'not-a-pack' };
  if (!character.equipment.some(({ itemId }) => itemId === packId)) {
    return { opened: false, reason: 'not-held' };
  }
  const nameOf = (id: string): string => (catalogue.find((item) => item.id === id) as Item).name;
  let next = withOnePackLess(character, packId);
  for (const { itemId, quantity } of contents) {
    const held = next.equipment.find((entry) => entry.itemId === itemId)?.quantity ?? 0;
    if (held + quantity > MAX_STACK) {
      return {
        opened: false,
        reason: 'full',
        packName: (pack as Item).name,
        itemName: nameOf(itemId),
      };
    }
    next = withItem(next, itemId, quantity);
  }
  return {
    opened: true,
    character: next,
    packName: (pack as Item).name,
    received: contents.map(({ itemId, quantity }) => ({ name: nameOf(itemId), quantity })),
  };
}

/** What the sheet says after trying to open a pack. */
export function openingMessage(opening: PackOpening): string {
  if (opening.opened) {
    const list = opening.received.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ');
    return `Has abierto ${opening.packName}: ${list}.`;
  }
  switch (opening.reason) {
    case 'full':
      return `No se puede abrir ${opening.packName}: tendrías más de ${MAX_STACK} de ${opening.itemName}, el máximo de una pila.`;
    case 'not-held':
      return 'No llevas ese paquete.';
    case 'not-a-pack':
      return 'Ese objeto no se abre.';
  }
}
