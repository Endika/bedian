import type { AiAllowance } from '../../domain/ai/allowance';
import { MAX_FILES, MAX_TOTAL_BYTES } from '../../domain/assets/quota';
import type { OwnAsset } from '../assets/AssetGateway';

const megabytes = (bytes: number): string =>
  new Intl.NumberFormat('es', { maximumFractionDigits: 1 }).format(bytes / 1_000_000);

export type StorageUse = { bytes: number; text: string };

export function storageUse(files: readonly Pick<OwnAsset, 'bytes'>[]): StorageUse {
  const bytes = files.reduce((total, file) => total + file.bytes, 0);
  return {
    bytes,
    text: `${megabytes(bytes)} MB de ${megabytes(MAX_TOTAL_BYTES)} MB · ${files.length} de ${MAX_FILES} imágenes`,
  };
}

export const AI_MONTH_SPENT_MESSAGE =
  'Este mes ya se ha gastado lo previsto para la IA entre todas las partidas. Vuelve el mes que viene.';

/** In the time zone of the person unless told another. */
export function allowanceText({ spentPercent, renewsAt }: AiAllowance, timeZone?: string): string {
  const at = new Intl.DateTimeFormat('es', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(renewsAt));
  return `${spentPercent === 100 ? 'Has gastado todo lo de hoy' : `Has gastado un ${spentPercent} %`} · se renueva a las ${at}`;
}
