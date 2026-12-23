import type { BoardToken } from '../../domain/board/BoardToken';
import type { Illustrations } from './Illustrations';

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

/** The address of the stock portrait a key stands for, or null when the key is of an own portrait. */
export const stockAddress = (
  key: string,
  illustrations: Pick<Illustrations, 'portrait'>,
): string | null =>
  key.startsWith(STOCK) ? illustrations.portrait(key.slice(STOCK.length)) : null;
