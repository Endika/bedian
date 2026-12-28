import { useEffect, useState } from 'preact/hooks';
import { accountErrorMessage } from '../../../application/account/messages';
import {
  AI_MONTH_SPENT_MESSAGE,
  allowanceText,
  type StorageUse,
  storageUse,
} from '../../../application/account/usage';
import { MAP_LIMIT } from '../../../application/board/MapRepository';
import type { AiAllowance } from '../../../domain/ai/allowance';
import { MAX_TOTAL_BYTES } from '../../../domain/assets/quota';
import { useServices } from '../../services/ServicesProvider';
import './usage.css';

type Read<T> = { value: T } | { error: string } | null;

type Answer<T> = { ok: true; value: T } | { ok: false; error: string };

const readOf = <T, U>(answer: Answer<T>, read: (value: T) => U): Read<U> =>
  answer.ok ? { value: read(answer.value) } : { error: accountErrorMessage(answer.error) };

type RowProps = { label: string; text: string; value: number; max: number };

const Row = ({ label, text, value, max }: RowProps) => (
  <p class="usage-row">
    <strong>{label}</strong>
    <span>{text}</span>
    <progress aria-label={label} max={max} value={value} />
  </p>
);

const Waiting = ({ label, read }: { label: string; read: { error: string } | null }) => (
  <p class="usage-row">
    <strong>{label}</strong>
    <span>{read ? read.error : 'Mirando…'}</span>
  </p>
);

const IMAGES = 'Imágenes';
const MAPS = 'Mapas';
const AI = 'Máster con IA, hoy';

export function Usage() {
  const { assets, maps, gm } = useServices();
  const [images, setImages] = useState<Read<StorageUse>>(null);
  const [mapCount, setMapCount] = useState<Read<number>>(null);
  const [ai, setAi] = useState<Read<AiAllowance>>(null);
  const [withAi, setWithAi] = useState(true);

  useEffect(() => {
    void assets.exportMine().then((answer) => setImages(readOf(answer, storageUse)));
    void maps.outline().then((answer) => setMapCount(readOf(answer, ({ total }) => total)));
    void gm.allowance().then((answer) => {
      if (!answer.ok && answer.error === 'not_configured') setWithAi(false);
      else setAi(readOf(answer, (spent) => spent));
    });
  }, [assets, maps, gm]);

  return (
    <section class="section" aria-labelledby="usage-heading">
      <h2 id="usage-heading">Tu consumo</h2>
      {images && 'value' in images ? (
        <Row
          label={IMAGES}
          text={images.value.text}
          value={images.value.bytes}
          max={MAX_TOTAL_BYTES}
        />
      ) : (
        <Waiting label={IMAGES} read={images} />
      )}
      {mapCount && 'value' in mapCount ? (
        <Row
          label={MAPS}
          text={`${mapCount.value} de ${MAP_LIMIT}`}
          value={mapCount.value}
          max={MAP_LIMIT}
        />
      ) : (
        <Waiting label={MAPS} read={mapCount} />
      )}
      {!withAi ? null : ai && 'value' in ai ? (
        <Row
          label={AI}
          text={ai.value.monthSpent ? AI_MONTH_SPENT_MESSAGE : allowanceText(ai.value)}
          value={ai.value.monthSpent ? 100 : ai.value.spentPercent}
          max={100}
        />
      ) : (
        <Waiting label={AI} read={ai} />
      )}
    </section>
  );
}
