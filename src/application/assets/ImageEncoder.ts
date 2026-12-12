/** A file the person picked, read in parts: the size is known before a single byte is read. */
export type ImageSource = {
  size: number;
  /** The first `length` bytes, or the whole file if it is shorter. */
  head(length: number): Promise<Uint8Array>;
  all(): Promise<Uint8Array>;
};

export type OutputType = 'image/webp' | 'image/jpeg';

export type EncodedImage = {
  bytes: Uint8Array;
  /** What the encoder really produced: a browser that cannot write WebP answers PNG. */
  type: string;
};

export type DecodedImage = {
  width: number;
  height: number;
  encode(type: OutputType, quality: number): Promise<EncodedImage>;
  /** Frees the pixels. */
  close(): void;
};

/** Decoding and encoding need the browser, so they stay behind this port. */
export type ImageEncoder = {
  /** Decodes the file already shrunk to `width` × `height`, upright and without its metadata. */
  decode(source: ImageSource, width: number, height: number): Promise<DecodedImage>;
};
