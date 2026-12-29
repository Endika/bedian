import { expect, test } from 'vitest';
import { accountErrorMessage } from '../../../src/application/account/messages';
import { feedbackErrorMessage, KIND_LABELS } from '../../../src/application/feedback/messages';

test('names each kind of message', () => {
  expect(KIND_LABELS).toStrictEqual({
    bug: 'Algo falla',
    idea: 'Tengo una idea',
    praise: 'Me ha gustado',
  });
});

test('tells apart a day with too many messages from any other failure', () => {
  expect(feedbackErrorMessage('too_many')).toBe(
    'Hoy ya has mandado muchos mensajes. Guarda este y mándalo mañana.',
  );
  expect(feedbackErrorMessage('network')).toBe(accountErrorMessage('network'));
});
