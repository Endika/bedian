/** The wizard's only source of chance. */
export type RandomSource = {
  seed(): number;
  characterId(): string;
};
