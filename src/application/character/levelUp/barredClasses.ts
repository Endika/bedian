import type { BarredClass, UnmetPrerequisite } from '../../../domain/character/Advancement';
import { abilityName } from '../../../domain/mechanics/abilityNames';

const and = new Intl.ListFormat('es');
const or = new Intl.ListFormat('es', { type: 'disjunction' });

const needs = ({ match, minimum, scores }: UnmetPrerequisite): string => {
  const asked = scores.map(({ abilityId }) => `${abilityName(abilityId)} ${minimum}`);
  const has = and.format(scores.map(({ score }) => `${score}`));
  return `${(match === 'all' ? and : or).format(asked)}, y tienes ${has}.`;
};

/** `nameOf` gives the name of a class it has already. */
export const whyBarred = (
  { classId, unmet }: BarredClass,
  nameOf: (classId: string) => string,
): string =>
  unmet
    .map((one) =>
      one.classId === classId
        ? `Necesitas ${needs(one)}`
        : `Para sumar otra clase a ${nameOf(one.classId)} necesitas ${needs(one)}`,
    )
    .join(' ');
