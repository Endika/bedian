import { useEffect, useRef, useState } from 'preact/hooks';
import { signMany } from '../../application/assets/signMany';
import { useServices } from '../services/ServicesProvider';

type Loaded = ReadonlyMap<string, HTMLImageElement>;

const NONE: Loaded = new Map();

/**
 * The portraits of the tokens of the board as they load: each file is asked for once, and a token whose portrait
 * has not arrived, or cannot be read, shows its initial until it does.
 */
export function usePortraits(assetIds: readonly (string | null)[]): Loaded {
  const { assets } = useServices();
  const [loaded, setLoaded] = useState<Loaded>(NONE);
  const asked = useRef(new Set<string>());
  const wanted = [...new Set(assetIds.filter((id): id is string => id !== null))].sort();
  const key = wanted.join(',');
  useEffect(() => {
    const fresh = wanted.filter((id) => !asked.current.has(id));
    for (const id of fresh) asked.current.add(id);
    if (fresh.length === 0) return;
    signMany(assets, fresh).then((urls) => {
      for (const [id, url] of Object.entries(urls)) {
        const image = new Image();
        image.onload = () => setLoaded((before) => new Map(before).set(id, image));
        image.src = url;
      }
    });
  }, [assets, key]);
  return loaded;
}
