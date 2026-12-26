import type { ImageSource } from './ImageEncoder';

const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());

export const blobSource = (blob: Blob): ImageSource => ({
  size: blob.size,
  head: (length) => bytesOf(blob.slice(0, length)),
  all: () => bytesOf(blob),
});
