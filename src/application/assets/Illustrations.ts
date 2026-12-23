/** The pictures that ship with the app. Each address is null for what has no picture of its own. */
export interface Illustrations {
  creature(monsterId: string): string | null;
  spell(spellId: string): string | null;
  equipment(itemId: string): string | null;
  /** By the name of a stock portrait: an adventurer, one of the people or an illustrated creature. */
  portrait(name: string): string | null;
  readonly people: readonly { readonly id: string; readonly name: string }[];
}
