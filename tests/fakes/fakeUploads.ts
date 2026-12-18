import type { PortraitCrop } from '../../src/application/assets/cropPortrait';
import type { ImageEncoder } from '../../src/application/assets/ImageEncoder';
import type { PutObject } from '../../src/application/assets/uploadImage';
import type { Services } from '../../src/application/services';
import type { FakeAssetGatewayStore } from './fakeAssetGateway';

const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** A WebP header followed by filler: what the server's check reads at the start of a file. */
const webpBytes = (length = 1000): Uint8Array => {
  const bytes = new Uint8Array(length);
  bytes.set([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')]);
  return bytes;
};

/** The header of a PNG of the given size: what the check of a picked file reads at the start. */
const pngBytes = (side: number): Uint8Array =>
  new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...be32(13),
    ...ascii('IHDR'),
    ...be32(side),
    ...be32(side),
    8,
    6,
    0,
    0,
    0,
  ]);

export type FakeUploads = Services['uploads'] & {
  /** Each call of `put`, as the url and the headers it was given. */
  sent: { url: string; headers: Readonly<Record<string, string>>; bytes: number }[];
  /** Each crop the portrait cutter was asked for. */
  cuts: PortraitCrop[];
  /** Makes the next `put` fail, once. */
  failNextPut(): void;
  /** Makes the next cut fail, once. */
  failNextCut(): void;
};

/** An encoder that decodes anything at the size asked and writes `webpBytes`, and a `put` that stores the file as the bucket would. */
export function createFakeUploads(gateway: FakeAssetGatewayStore, userId: string): FakeUploads {
  const sent: FakeUploads['sent'] = [];
  const cuts: PortraitCrop[] = [];
  let failing = false;
  let failingCut = false;
  const encoder: ImageEncoder = {
    async decode(_source, width, height) {
      return {
        width,
        height,
        encode: async () => ({ bytes: webpBytes(), type: 'image/webp' }),
        close: () => {},
      };
    },
  };
  const put: PutObject = async (url, headers, bytes) => {
    sent.push({ url, headers, bytes: bytes.length });
    if (failing) {
      failing = false;
      return false;
    }
    const key = new URL(url).pathname.slice(1);
    const id = key.split('/').pop()?.split('.')[0] as string;
    gateway.upload(userId, id, bytes, headers['Content-Type'] as string);
    return true;
  };
  const cut: FakeUploads['cut'] = async (_image, crop) => {
    cuts.push(crop);
    if (failingCut) {
      failingCut = false;
      return null;
    }
    return new Blob([pngBytes(crop.size) as BlobPart], { type: 'image/png' });
  };
  return {
    encoder,
    put,
    cut,
    sent,
    cuts,
    failNextPut() {
      failing = true;
    },
    failNextCut() {
      failingCut = true;
    },
  };
}
