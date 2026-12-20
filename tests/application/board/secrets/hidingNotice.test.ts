import { describe, expect, test } from 'vitest';
import type { HidingCreature, SecretsAnswer } from '../../../../src/application/board/BoardGateway';
import { hidingNotice } from '../../../../src/application/board/secrets/hidingNotice';

const names: Record<string, string> = { t1: 'Ana', t2: 'Ben' };
const labelOf = (id: string) => names[id] ?? '?';

const creature = (name: string, found: string[], missed: string[] = []): HidingCreature => ({
  tokenId: `id-${name}`,
  name,
  dc: 12,
  cells: [0],
  marks: [
    ...found.map((tokenId) => ({ tokenId, score: 12, dc: 12, found: true })),
    ...missed.map((tokenId) => ({ tokenId, score: 3, dc: 12, found: false })),
  ],
});

const gm = (...hiding: HidingCreature[]): SecretsAnswer => ({
  version: 3,
  viewer: 'gm',
  view: 'gm',
  zones: [],
  hiding,
});

const AFTER = 'Puedes revelar la ficha desde Secretos.';

describe('the notice of who noticed a creature that hides', () => {
  test('says who noticed it and where to reveal it, which is never done on its own', () => {
    expect(hidingNotice(gm(creature('Lobo', [])), gm(creature('Lobo', ['t1'])), labelOf)).toBe(
      `Ana ha notado a «Lobo», que se esconde. ${AFTER}`,
    );
  });

  test('says them all with the verb in the plural, each once', () => {
    expect(
      hidingNotice(gm(creature('Lobo', [])), gm(creature('Lobo', ['t1', 't2', 't1'])), labelOf),
    ).toBe(`Ana y Ben han notado a «Lobo», que se esconde. ${AFTER}`);
  });

  test('says each creature on its own, and the way to reveal them once', () => {
    expect(
      hidingNotice(
        gm(creature('Lobo', ['t1']), creature('Oso', [])),
        gm(creature('Lobo', ['t1']), creature('Oso', ['t2'])),
        labelOf,
      ),
    ).toBe(`Ben ha notado a «Oso», que se esconde. ${AFTER}`);
    expect(
      hidingNotice(
        gm(creature('Lobo', []), creature('Oso', [])),
        gm(creature('Lobo', ['t1']), creature('Oso', ['t2'])),
        labelOf,
      ),
    ).toBe(
      `Ana ha notado a «Lobo», que se esconde. Ben ha notado a «Oso», que se esconde. ${AFTER}`,
    );
  });

  test('is told for the one who noticed since, not for who had noticed it, nor for who missed', () => {
    expect(
      hidingNotice(gm(creature('Lobo', ['t1'])), gm(creature('Lobo', ['t1', 't2'])), labelOf),
    ).toBe(`Ben ha notado a «Lobo», que se esconde. ${AFTER}`);
    expect(
      hidingNotice(gm(creature('Lobo', [])), gm(creature('Lobo', [], ['t1'])), labelOf),
    ).toBeNull();
  });

  test('is the same token noticing another creature that is told, not the same creature again', () => {
    expect(
      hidingNotice(
        gm(creature('Lobo', ['t1'])),
        gm(creature('Lobo', ['t1']), creature('Oso', ['t1'])),
        labelOf,
      ),
    ).toBe(`Ana ha notado a «Oso», que se esconde. ${AFTER}`);
  });

  test('is nothing when nothing is new, with no earlier answer, with a creature that came with no marks, or for a view that is not the master’s', () => {
    expect(
      hidingNotice(gm(creature('Lobo', ['t1'])), gm(creature('Lobo', ['t1'])), labelOf),
    ).toBeNull();
    expect(hidingNotice(null, gm(creature('Lobo', ['t1'])), labelOf)).toBeNull();
    expect(hidingNotice(gm(), gm(creature('Lobo', [])), labelOf)).toBeNull();
    const plain: SecretsAnswer = { version: 3, viewer: 'gm', view: 'gm', zones: [] };
    expect(hidingNotice(plain, plain, labelOf)).toBeNull();
    expect(hidingNotice(plain, gm(creature('Lobo', ['t1'])), labelOf)).not.toBeNull();
    expect(hidingNotice(gm(creature('Lobo', ['t1'])), plain, labelOf)).toBeNull();
    const found: SecretsAnswer = { version: 3, viewer: 'party', view: 'found', zones: [] };
    expect(hidingNotice(found, gm(creature('Lobo', ['t1'])), labelOf)).toBeNull();
    expect(hidingNotice(gm(creature('Lobo', [])), found, labelOf)).toBeNull();
    const foundWithHiding = { ...found, hiding: [creature('Lobo', ['t1'])] } as SecretsAnswer;
    expect(hidingNotice(gm(creature('Lobo', [])), foundWithHiding, labelOf)).toBeNull();
  });

  test('is told for who noticed it now after missing it before', () => {
    expect(
      hidingNotice(gm(creature('Lobo', [], ['t1'])), gm(creature('Lobo', ['t1'])), labelOf),
    ).toBe(`Ana ha notado a «Lobo», que se esconde. ${AFTER}`);
  });
});
