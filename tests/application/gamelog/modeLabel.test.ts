import { expect, test } from 'vitest';
import { gmModeLabel } from '../../../src/application/gamelog/modeLabel';

test.each([
  ['ia', 'A partir de aquí dirige la IA'],
  ['copiloto', 'A partir de aquí dirige quien hace de máster, con la IA de copiloto'],
  ['humano', 'A partir de aquí dirige quien hace de máster'],
] as const)('says who runs the game in %s mode', (mode, text) => {
  expect(gmModeLabel(mode)).toBe(text);
});
