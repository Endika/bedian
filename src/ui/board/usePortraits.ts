import { useEffect, useRef, useState } from 'preact/hooks';
import { stockAddress } from '../../application/assets/portraitFace';
import { signMany } from '../../application/assets/signMany';
import { useServices } from '../services/ServicesProvider';

export type Portraits = ReadonlyMap<string, HTMLImageElement>;

const NONE: Portraits = new Map();

/** Keyed by `faceKey`. A token shows its initial until its portrait loads. Stock portraits are app files, so not signed. */
export function usePortraits(assetIds: readonly (string | null)[]): Portraits {
  const { assets, illustrations } = useServices();
  const [loaded, setLoaded] = useState<Portraits>(NONE);
  const asked = useRef(new Set<string>());
  const wanted = [...new Set(assetIds.filter((id): id is string => id !== null))].sort();
  const key = wanted.join(',');
  useEffect(() => {
    const fresh = wanted.filter((id) => !asked.current.has(id));
    for (const id of fresh) asked.current.add(id);
    const load = (id: string, url: string) => {
      const image = new Image();
      image.onload = () => setLoaded((before) => new Map(before).set(id, image));
      image.src = url;
    };
    const stored: string[] = [];
    for (const id of fresh) {
      const address = stockAddress(id, illustrations);
      if (address === null) stored.push(id);
      else load(id, address);
    }
    if (stored.length === 0) return;
    signMany(assets, stored).then((urls) => {
      for (const [id, url] of Object.entries(urls)) load(id, url);
    });
  }, [assets, illustrations, key]);
  return loaded;
}
