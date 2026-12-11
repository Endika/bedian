import { describe, expect, test } from 'vitest';
import { issueMessage } from '../../../../src/application/character/wizard/issueMessages';
import type { WizardIssueCode } from '../../../../src/application/character/wizard/validate';
import { profile } from './wizardHarness';

const say = (code: WizardIssueCode, expected: number | undefined) =>
  issueMessage(
    { code, subject: 'x', severity: 'error', ...(expected === undefined ? {} : { expected }) },
    profile,
    null,
  );

describe('the messages that count what was expected', () => {
  const TABLE: readonly (readonly [WizardIssueCode, string, string, string])[] = [
    [
      'language-count-mismatch',
      'Las lenguas se cuentan con los dedos: debes elegir exactamente 1 idioma.',
      'Las lenguas se cuentan con los dedos: debes elegir exactamente 2 idiomas.',
      'Las lenguas se cuentan con los dedos: debes elegir el número que se pide de idiomas.',
    ],
    [
      'skill-count-mismatch',
      'Las habilidades no salen a cuenta: debes elegir exactamente 1 habilidad de tu clase.',
      'Las habilidades no salen a cuenta: debes elegir exactamente 2 habilidades de tu clase.',
      'Las habilidades no salen a cuenta: debes elegir el número que se pide de habilidades de tu clase.',
    ],
    [
      'expertise-count-mismatch',
      'La pericia espera a quien la lleve: elige exactamente 1 habilidad para dominarla.',
      'La pericia espera a quien la lleve: elige exactamente 2 habilidades para dominarla.',
      'La pericia espera a quien la lleve: elige el número que se pide de habilidades para dominarla.',
    ],
    [
      'tool-count-mismatch',
      'El cinturón de herramientas no cuadra: debes elegir exactamente 1 herramienta.',
      'El cinturón de herramientas no cuadra: debes elegir exactamente 2 herramientas.',
      'El cinturón de herramientas no cuadra: debes elegir el número que se pide de herramientas.',
    ],
    [
      'weapon-mastery-count-mismatch',
      'El armero no sabe qué darte: elige exactamente 1 arma para tu maestría.',
      'El armero no sabe qué darte: elige exactamente 2 armas para tu maestría.',
      'El armero no sabe qué darte: elige el número que se pide de armas para tu maestría.',
    ],
    [
      'cantrip-count-mismatch',
      'Los trucos no salen a cuenta: tu clase conoce exactamente 1 truco.',
      'Los trucos no salen a cuenta: tu clase conoce exactamente 2 trucos.',
      'Los trucos no salen a cuenta: tu clase conoce el número que se pide de trucos.',
    ],
    [
      'prepared-count-mismatch',
      'Los conjuros preparados no cuadran: tu clase prepara exactamente 1 conjuro.',
      'Los conjuros preparados no cuadran: tu clase prepara exactamente 2 conjuros.',
      'Los conjuros preparados no cuadran: tu clase prepara el número que se pide de conjuros.',
    ],
    [
      'spellbook-size-mismatch',
      'Al libro de conjuros le faltan o le sobran páginas: debe tener exactamente 1 conjuro.',
      'Al libro de conjuros le faltan o le sobran páginas: debe tener exactamente 2 conjuros.',
      'Al libro de conjuros le faltan o le sobran páginas: debe tener el número que se pide de conjuros.',
    ],
  ];

  test.each(TABLE)('%s', (code, one, many, unknown) => {
    expect(say(code, 1)).toBe(one);
    expect(say(code, 2)).toBe(many);
    expect(say(code, undefined)).toBe(unknown);
  });
});
