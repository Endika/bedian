import { withBase } from '../navigation/paths';

const STOCK = 'stock:';

/** What picks the picture of a face: the file of its own portrait, or else its stock portrait. */
export type PortraitFace = {
  portraitAssetId?: string | null | undefined;
  defaultPortrait?: string | null | undefined;
};

/** The key a face is loaded and looked up by; null when it has no picture at all. An own portrait always wins. */
export const faceKey = ({ portraitAssetId, defaultPortrait }: PortraitFace): string | null =>
  portraitAssetId ?? (defaultPortrait ? `${STOCK}${defaultPortrait}` : null);

/** The address of the file of a stock portrait, by its name. */
export const stockUrl = (name: string): string => withBase(`/portraits/${name}.webp`);

/** The address of the stock portrait a key stands for, or null when the key is of an own portrait. */
export const stockAddress = (key: string): string | null =>
  key.startsWith(STOCK) ? stockUrl(key.slice(STOCK.length)) : null;
