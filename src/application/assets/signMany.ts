import type { AssetGateway } from './AssetGateway';

const SIGN_BATCH = 50;

/** A file the person may not see, or in a failed request, gets no address. */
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
