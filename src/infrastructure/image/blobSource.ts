import type { ImageSource } from '../../application/assets/ImageEncoder';

const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());

/** A picked file as the compression reads it: its size without reading it, and its bytes only when asked. */
export const blobSource = (blob: Blob): ImageSource => ({
  size: blob.size,
  head: (length) => bytesOf(blob.slice(0, length)),
  all: () => bytesOf(blob),
});
