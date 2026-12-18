import type { AssetGateway } from './AssetGateway';

/** The most files the server signs in one request. */
export const SIGN_BATCH = 50;

/**
 * The addresses to read these files from, asked in as many requests as it takes. A file the person may not see,
 * or one in a request that failed, has no address: the caller shows what it shows without it.
 */
export async function signMany(
  assets: AssetGateway,
  ids: readonly string[],
): Promise<Record<string, string>> {
  const urls: Record<string, string> = {};
  for (let from = 0; from < ids.length; from += SIGN_BATCH) {
    const signed = await assets.signUrls(ids.slice(from, from + SIGN_BATCH));
    if (signed.ok) Object.assign(urls, signed.value.urls);
  }
  return urls;
}
