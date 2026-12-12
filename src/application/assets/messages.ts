import { NETWORK_MESSAGE } from '../auth/messages';
import type { AssetError } from './AssetGateway';
import type { CompressError } from './compressImage';

const STUCK = 'El baúl se ha atascado: no se ha podido guardar el fichero. Inténtalo de nuevo.';

const ASSET_MESSAGES: Record<AssetError, string> = {
  invalid_request: STUCK,
  unsupported_type: 'Ese pergamino no es de los que aceptamos: sube una imagen JPEG, PNG o WebP.',
  too_large: 'Ese fichero pesa demasiado para el baúl: prueba con una imagen más pequeña.',
  quota_exceeded: 'El baúl está lleno: borra algún fichero antes de guardar otro.',
  not_found: 'Ese fichero se ha perdido entre los pergaminos: vuelve a subirlo.',
  not_uploaded: 'El fichero no ha llegado a la biblioteca: inténtalo de nuevo.',
  rejected:
    'El guardián de la biblioteca no ha reconocido ese fichero como imagen: prueba con otra.',
  network: NETWORK_MESSAGE,
  unknown: STUCK,
};

const COMPRESS_MESSAGES: Record<CompressError, string> = {
  too_heavy: 'Ese fichero es un tomo demasiado pesado: elige una imagen de menos de 25 MB.',
  unsupported_type: ASSET_MESSAGES.unsupported_type,
  unreadable: 'No se ha podido leer esa imagen: puede estar dañada. Prueba con otra.',
  too_many_pixels:
    'Esa imagen es tan grande que no cabe sobre la mesa: usa una de menos de 40 megapíxeles.',
  too_big: 'Ni encogiéndola cabe en el baúl: prueba con una imagen más sencilla.',
  encoder_failed: 'El copista no ha podido preparar la imagen: inténtalo de nuevo.',
};

export const assetErrorMessage = (error: AssetError): string => ASSET_MESSAGES[error];

export const compressErrorMessage = (error: CompressError): string => COMPRESS_MESSAGES[error];
