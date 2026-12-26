import type { BoardToken } from '../../domain/board/BoardToken';
import type { Illustrations } from './Illustrations';

const STOCK = 'stock:';

export type PortraitFace = {
  portraitAssetId?: string | null | undefined;
  defaultPortrait?: string | null | undefined;
};

/** Null with no picture. An own portrait always wins. */
export const faceKey = ({ portraitAssetId, defaultPortrait }: PortraitFace): string | null =>
  portraitAssetId ?? (defaultPortrait ? `${STOCK}${defaultPortrait}` : null);

/** A covered token shows its cover's face, never its own. */
export const shownFaceKey = (
  token: PortraitFace & { cover: Pick<NonNullable<BoardToken['cover']>, 'portrait'> | null },
): string | null => faceKey(token.cover ? { defaultPortrait: token.cover.portrait } : token);

export const stockAddress = (
  key: string,
  illustrations: Pick<Illustrations, 'portrait'>,
): string | null =>
  key.startsWith(STOCK) ? illustrations.portrait(key.slice(STOCK.length)) : null;
