export type ImageSource = {
  size: number;
  head(length: number): Promise<Uint8Array>;
  all(): Promise<Uint8Array>;
};

export type OutputType = 'image/webp' | 'image/jpeg';

export type EncodedImage = {
  bytes: Uint8Array;
  /** A browser that cannot write WebP answers PNG. */
  type: string;
};

export type DecodedImage = {
  width: number;
  height: number;
  encode(type: OutputType, quality: number): Promise<EncodedImage>;
  close(): void;
};

export type ImageEncoder = {
  decode(source: ImageSource, width: number, height: number): Promise<DecodedImage>;
};
