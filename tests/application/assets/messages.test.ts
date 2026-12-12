import { expect, test } from 'vitest';
import type { AssetError } from '../../../src/application/assets/AssetGateway';
import type { CompressError } from '../../../src/application/assets/compressImage';
import { assetErrorMessage, compressErrorMessage } from '../../../src/application/assets/messages';
import { NETWORK_MESSAGE } from '../../../src/application/auth/messages';

const STUCK = 'El baúl se ha atascado: no se ha podido guardar el fichero. Inténtalo de nuevo.';

test('every asset error has its message, and the odd ones share the stuck chest', () => {
  const errors: AssetError[] = [
    'invalid_request',
    'unsupported_type',
    'too_large',
    'quota_exceeded',
    'not_found',
    'not_uploaded',
    'rejected',
    'network',
    'unknown',
  ];
  expect(
    Object.fromEntries(errors.map((error) => [error, assetErrorMessage(error)])),
  ).toStrictEqual({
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
  });
});

test('every compression error has its message', () => {
  const errors: CompressError[] = [
    'too_heavy',
    'unsupported_type',
    'unreadable',
    'too_many_pixels',
    'too_big',
    'encoder_failed',
  ];
  expect(
    Object.fromEntries(errors.map((error) => [error, compressErrorMessage(error)])),
  ).toStrictEqual({
    too_heavy: 'Ese fichero es un tomo demasiado pesado: elige una imagen de menos de 25 MB.',
    unsupported_type: 'Ese pergamino no es de los que aceptamos: sube una imagen JPEG, PNG o WebP.',
    unreadable: 'No se ha podido leer esa imagen: puede estar dañada. Prueba con otra.',
    too_many_pixels:
      'Esa imagen es tan grande que no cabe sobre la mesa: usa una de menos de 40 megapíxeles.',
    too_big: 'Ni encogiéndola cabe en el baúl: prueba con una imagen más sencilla.',
    encoder_failed: 'El copista no ha podido preparar la imagen: inténtalo de nuevo.',
  });
});
