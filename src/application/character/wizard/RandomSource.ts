/** The only place the wizard asks for chance: the seed of its dice and the id of the new character. */
export type RandomSource = {
  seed(): number;
  /** An id the character store accepts. */
  characterId(): string;
};
