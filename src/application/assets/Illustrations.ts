export interface Illustrations {
  creature(monsterId: string): string | null;
  spell(spellId: string): string | null;
  equipment(itemId: string): string | null;
  magicItem(itemId: string): string | null;
  portrait(name: string): string | null;
  ambient(scriptId: string): string | null;
  readonly people: readonly { readonly id: string; readonly name: string }[];
}
