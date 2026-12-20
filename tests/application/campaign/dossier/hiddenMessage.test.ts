import { describe, expect, test } from 'vitest';
import { hiddenMessage } from '../../../../src/application/campaign/dossier/hiddenMessage';
import type { Zone, ZoneKind } from '../../../../src/domain/board/GridMap';

const zones = (...kinds: ZoneKind[]): { zones: Zone[] } => ({
  zones: kinds.map((kind, at) => ({
    id: `z${at}`,
    kind,
    name: `Zona ${at}`,
    dc: null,
    skillId: null,
    cells: [at],
  })),
});

describe('what a map says of what it hides', () => {
  test('is that it hides nothing when it has no trap and no secret, whatever else it has', () => {
    expect(hiddenMessage(zones())).toBe('La IA no ha escondido trampas ni secretos en este mapa.');
    expect(hiddenMessage(zones('area', 'trigger', 'area'))).toBe(
      'La IA no ha escondido trampas ni secretos en este mapa.',
    );
  });

  test('counts one in the singular, a trap or a secret', () => {
    expect(hiddenMessage(zones('area', 'trap'))).toBe(
      'El mapa tiene 1 trampa o secreto escondido.',
    );
    expect(hiddenMessage(zones('secret', 'area'))).toBe(
      'El mapa tiene 1 trampa o secreto escondido.',
    );
  });

  test('counts every trap and secret, and only those', () => {
    expect(hiddenMessage(zones('trap', 'secret'))).toBe(
      'El mapa tiene 2 trampas y secretos escondidos.',
    );
    expect(hiddenMessage(zones('area', 'trap', 'trigger', 'secret', 'secret', 'area'))).toBe(
      'El mapa tiene 3 trampas y secretos escondidos.',
    );
  });

  test('says nothing of which ones or where', () => {
    const text = hiddenMessage({
      zones: [{ ...zones('trap').zones[0], name: 'Foso del dragón' } as Zone],
    });
    expect(text).not.toContain('Foso');
    expect(text).not.toContain('dragón');
  });
});
