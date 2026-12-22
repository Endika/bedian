import { useEffect, useState } from 'preact/hooks';
import { assetUrl } from '../../../../application/assets/uploadImage';
import type { HomebrewCard } from '../../../../application/character/sheet/homebrew';
import { useServices } from '../../../services/ServicesProvider';
import { EquipmentImage, SpellImage } from '../../compendium/parts';

/** The picture of a homebrew item: its own, or that of what it is made from while there is none to show. */
export function HomebrewImage({
  baseItemId,
  casting,
  imageAssetId,
}: Pick<HomebrewCard, 'baseItemId' | 'casting' | 'imageAssetId'>) {
  const { assets } = useServices();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    setUrl(null);
    if (imageAssetId === undefined) return;
    let here = true;
    assetUrl(assets, imageAssetId).then((found) => {
      if (here && found.ok) setUrl(found.url);
    });
    return () => {
      here = false;
    };
  }, [assets, imageAssetId]);

  if (url === null) {
    return casting === null ? (
      <EquipmentImage itemId={baseItemId} />
    ) : (
      <SpellImage spellId={baseItemId} />
    );
  }
  return (
    <img
      class="item-image"
      src={url}
      alt=""
      aria-hidden="true"
      width={40}
      height={40}
      onError={() => setUrl(null)}
    />
  );
}
