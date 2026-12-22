import type { BoardToken } from '../../domain/board/BoardToken';
import { CREATURE_STOCK } from '../../domain/board/creaturePortrait';
import { withBase } from '../navigation/paths';
import { creatureImageUrl } from './creatureImage';

const STOCK = 'stock:';

/** What picks the picture of a face: the file of its own portrait, or else its stock portrait. */
export type PortraitFace = {
  portraitAssetId?: string | null | undefined;
  defaultPortrait?: string | null | undefined;
};

/** The key a face is loaded and looked up by; null when it has no picture at all. An own portrait always wins. */
export const faceKey = ({ portraitAssetId, defaultPortrait }: PortraitFace): string | null =>
  portraitAssetId ?? (defaultPortrait ? `${STOCK}${defaultPortrait}` : null);

/** The key of the picture the group sees of a token: that of its cover where it wears one, never its own. */
export const shownFaceKey = (
  token: PortraitFace & { cover: Pick<NonNullable<BoardToken['cover']>, 'portrait'> | null },
): string | null => faceKey(token.cover ? { defaultPortrait: token.cover.portrait } : token);

/** The address of the file of a stock portrait, by its name. */
export const stockUrl = (name: string): string => withBase(`/portraits/${name}.webp`);

/** The address of the stock portrait a key stands for, or null when the key is of an own portrait. */
export const stockAddress = (key: string): string | null => {
  if (!key.startsWith(STOCK)) return null;
  const name = key.slice(STOCK.length);
  return name.startsWith(CREATURE_STOCK)
    ? creatureImageUrl(name.slice(CREATURE_STOCK.length))
    : stockUrl(name);
};
