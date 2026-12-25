import { expect, test } from 'vitest';
import { type AwardContent, awardText } from '../../../src/application/gamelog/awardText';

const told = (line: Partial<AwardContent>) =>
  awardText({ who: ['Dorna'], of: 'item', what: 'Llave', amount: 1, ...line });

test('tells what one character gets or gives up', () => {
  expect(told({ of: 'coins', what: 'po', amount: 50 })).toBe('Dorna recibe 50 po.');
  expect(told({ of: 'coins', what: 'po', amount: -40 })).toBe('Dorna paga 40 po.');
  expect(told({})).toBe('Dorna recibe: Llave.');
  expect(told({ amount: 3 })).toBe('Dorna recibe: Llave (×3).');
  expect(told({ amount: -1 })).toBe('Dorna ya no lleva: Llave.');
  expect(told({ of: 'spell', what: 'Escudo', amount: 2 })).toBe(
    'Dorna lanza Escudo con un espacio de nivel 2.',
  );
  expect(told({ of: 'free-spell', what: 'Escudo', amount: 1 })).toBe(
    'Dorna lanza Escudo sin gastar un espacio.',
  );
  expect(told({ of: 'slots', what: 'Recuperación arcana', amount: 2 })).toBe(
    'Dorna recupera parte de su magia con Recuperación arcana.',
  );
  expect(told({ of: 'sorcery', what: 'Conjuro sutil', amount: -1 })).toBe(
    'Dorna gasta 1 punto de hechicería: Conjuro sutil.',
  );
  expect(told({ of: 'sorcery', what: 'espacio de nivel 2', amount: 2 })).toBe(
    'Dorna gana 2 puntos de hechicería: espacio de nivel 2.',
  );
  expect(told({ of: 'xp', what: '', amount: 300 })).toBe('Dorna gana 300 PX.');
});

test('and what several do', () => {
  const who = ['Dorna', 'Fermín', 'Iris'];
  expect(told({ who, of: 'xp', amount: 300 })).toBe('Dorna, Fermín e Iris ganan 300 PX.');
  expect(told({ who, of: 'coins', what: 'po', amount: 5 })).toBe(
    'Dorna, Fermín e Iris reciben 5 po.',
  );
  expect(told({ who, of: 'coins', what: 'po', amount: -5 })).toBe(
    'Dorna, Fermín e Iris pagan 5 po.',
  );
  expect(told({ who })).toBe('Dorna, Fermín e Iris reciben: Llave.');
  expect(told({ who, amount: -2 })).toBe('Dorna, Fermín e Iris ya no llevan: Llave (×2).');
});
