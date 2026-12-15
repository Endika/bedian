// Generated from src/application/character/wizard/issueMessages.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GrammaticalGender } from '../../../domain/character/Character.ts';
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { nameOfSubject } from './names.ts';
import type { WizardIssue, WizardIssueCode } from './validate.ts';

/** What a message needs: the name of what the problem is about and the number it should have had. */
interface Parts {
  /** The name of the subject, in the gender of the character. */
  readonly name: string;
  /** The same name, for what does not follow the gender, such as the list of a class. */
  readonly plain: string;
  readonly subject: string;
  readonly expected: number | undefined;
}

type Message = (parts: Parts) => string;

const fixed =
  (text: string): Message =>
  () =>
    text;

/** "exactamente 1 truco", "exactamente 2 trucos"; without a number, "el número que se pide de trucos". */
const counted = (amount: number | undefined, one: string, many: string): string =>
  amount === undefined
    ? `el número que se pide de ${many}`
    : `exactamente ${amount} ${amount === 1 ? one : many}`;

const named =
  (text: (name: string) => string): Message =>
  ({ name }) =>
    text(name);

/** For what the wizard never produces: only a profile that changed under a draft, or a corrupt one, gets here. */
const BROKEN_DRAFT =
  'La tinta se ha corrido: este borrador ya no encaja con las reglas. Revisa los pasos marcados o empieza de nuevo.';

const broken = fixed(BROKEN_DRAFT);

/** The subject of the problem of a feat that a class feature asks for and was not picked. */
const FEAT_REQUEST = 'feats';

/** What a feat counts when its picks do not add up, by the subject the rules give: singular and plural. */
const FEAT_PICKS: Readonly<Record<string, readonly [string, string]>> = {
  cantrips: ['truco', 'trucos'],
  spells: ['conjuro', 'conjuros'],
  proficiencies: ['competencia', 'competencias'],
};

/** One message for each code: a role-playing image, then, after the colon, what happened and what to do. */
const MESSAGES: Readonly<Record<WizardIssueCode, Message>> = {
  'no-class': fixed('El cartel de reclutamiento sigue vacío: elige una clase.'),
  'unknown-species': fixed('La cuna sigue vacía: elige una especie.'),
  'unknown-background': fixed('Falta el pasado en la crónica: elige un trasfondo.'),
  'invalid-level': broken,
  'unknown-class': broken,
  'unknown-subclass': broken,
  'duplicate-class': broken,
  'not-level-one': broken,
  'subclass-before-its-level': broken,
  'subclass-not-offered': broken,
  'subclass-required': broken,
  'unknown-species-choice': named(
    (name) => `La herencia no reconoce «${name}»: vuelve a elegir esa opción de tu especie.`,
  ),
  'species-choice-missing': named(
    (name) => `La herencia espera tu firma: falta elegir «${name}» en tu especie.`,
  ),
  'alignment-not-offered': named(
    (name) => `Ese camino no está en el mapa: «${name}» no es un alineamiento válido. Elige otro.`,
  ),
  'unknown-language': named(
    (name) => `Nadie en la taberna habla «${name}»: elige un idioma de la lista.`,
  ),
  'language-count-mismatch': ({ expected }) =>
    `Las lenguas se cuentan con los dedos: debes elegir ${counted(expected, 'idioma', 'idiomas')}.`,
  'language-not-offered': named(
    (name) => `«${name}» no es un idioma que puedas aprender ahora: elige otro de la lista.`,
  ),
  'language-redundant': named(
    (name) => `Ya conoces «${name}»: elige otro idioma para no gastar la elección.`,
  ),
  'standard-array-not-assigned': fixed(
    'Los números siguen sueltos sobre la mesa: asigna cada puntuación de la lista a una característica, sin repetir.',
  ),
  'point-buy-score-out-of-range': named(
    (name) =>
      `Esa cifra no sale en la tabla de precios: «${name}» queda fuera del rango de la compra por puntos.`,
  ),
  'point-buy-over-budget': ({ subject, expected }) =>
    `La bolsa se ha quedado corta: has gastado ${subject} puntos y solo tienes ${expected}. Baja alguna característica.`,
  'rolled-dice-invalid': broken,
  'rolled-scores-mismatch': fixed(
    'Los dados no cuadran con las cifras: reparte los resultados de tu tirada sin cambiarlos.',
  ),
  'background-increase-not-offered': named(
    (name) => `Tu trasfondo no entrena «${name}»: elige una de las características que ofrece.`,
  ),
  'background-increase-invalid': fixed(
    'El trasfondo reparte +2 y +1, o +1 a las tres: completa el reparto con características distintas.',
  ),
  'ability-score-above-maximum': named(
    (name) => `Ni los dioses pasan de 20: «${name}» se pasaría del máximo. Elige otro reparto.`,
  ),
  'unknown-skill': broken,
  'skill-count-mismatch': ({ expected }) =>
    `Las habilidades no salen a cuenta: debes elegir ${counted(expected, 'habilidad', 'habilidades')} de tu clase.`,
  'skill-not-offered': named(
    (name) => `Tu clase no entrena «${name}»: elige otra habilidad de su lista.`,
  ),
  'skill-redundant': named(
    (name) => `Ya dominas «${name}»: elige otra para no desperdiciar la elección.`,
  ),
  'expertise-count-mismatch': ({ expected }) =>
    `La pericia espera a quien la lleve: elige ${counted(expected, 'habilidad', 'habilidades')} para dominarla.`,
  'expertise-not-proficient': named(
    (name) =>
      `La pericia solo mejora lo que ya dominas: «${name}» necesita competencia antes que pericia.`,
  ),
  'expertise-duplicate': named(
    (name) => `La pericia no se acumula: «${name}» está elegida dos veces.`,
  ),
  'tool-count-mismatch': ({ expected }) =>
    `El cinturón de herramientas no cuadra: debes elegir ${counted(expected, 'herramienta', 'herramientas')}.`,
  'tool-not-offered': named(
    (name) => `«${name}» no está en el taller de tu clase: elige otra herramienta de la lista.`,
  ),
  'tool-redundant': named((name) => `Ya sabes usar «${name}»: elige otra herramienta.`),
  'background-tool-mismatch': fixed(
    'Tu trasfondo pide una herramienta de su categoría: elige cuál dominas.',
  ),
  'unknown-class-feature-choice': broken,
  'feature-choice-missing': named(
    (name) => `Un rasgo de tu clase espera decisión: falta elegir «${name}».`,
  ),
  'feature-choice-unexpected': broken,
  'feature-choice-count-mismatch': ({ name, subject, expected }) =>
    subject === FEAT_REQUEST
      ? 'Un rasgo de tu clase espera una dote: elige la que te ofrece, por ejemplo tu estilo de combate.'
      : `Las opciones de «${name}» no salen a cuenta: debes elegir ${counted(expected, 'opción', 'opciones')}.`,
  'feature-option-not-offered': named(
    (name) => `«${name}» no está entre las opciones de tu clase: elige otra.`,
  ),
  'feature-option-duplicate': named(
    (name) => `«${name}» está elegida dos veces: elige opciones distintas.`,
  ),
  'feature-option-prerequisite': named(
    (name) => `«${name}» pide algo que aún no tienes: elige otra opción.`,
  ),
  'unknown-feat': broken,
  'feat-not-offered': named(
    (name) => `«${name}» no es una dote que puedas tomar aquí: elige otra.`,
  ),
  'feat-prerequisite': named(
    (name) => `«${name}» pide requisitos que no cumples: elige otra dote.`,
  ),
  'feat-not-repeatable': named(
    (name) => `«${name}» no se puede tomar dos veces: elige otra dote de origen.`,
  ),
  'feat-source-mismatch': broken,
  'feat-increase-invalid': broken,
  'feat-increase-wasted': named(
    (name) => `Ni los dioses pasan de 20: «${name}» se pasaría del máximo. Elige otro reparto.`,
  ),
  'feat-increase-not-offered': broken,
  'fighting-style-swap-invalid': broken,
  'feat-choices-missing': named((name) => `La dote «${name}» espera tus decisiones: complétalas.`),
  'feat-choices-unexpected': broken,
  'feat-choices-mismatch': broken,
  'feat-choice-not-offered': ({ plain }) =>
    `«${plain}» no está entre las opciones de tu dote: elige otra.`,
  'feat-choice-repeated': ({ plain }) =>
    `Ya usas la lista de «${plain}» en otra dote de origen: elige una lista distinta.`,
  'feat-list-missing': named(
    (name) =>
      `La dote «${name}» no sabe de qué lista de conjuros tomar los suyos: elige una lista.`,
  ),
  'species-ability-missing': fixed(
    'Tu especie lanza conjuros, pero no sabe con qué: elige la característica con la que los lanzas.',
  ),
  'feat-ability-missing': named(
    (name) => `La dote «${name}» no sabe con qué aptitud lanzar: elige una característica.`,
  ),
  'replacement-limit-exceeded': broken,
  'weapon-mastery-count-mismatch': ({ expected }) =>
    `El armero no sabe qué darte: elige ${counted(expected, 'arma', 'armas')} para tu maestría.`,
  'weapon-mastery-not-offered': named(
    (name) => `Tu clase no domina «${name}»: elige otra arma para la maestría.`,
  ),
  'weapon-mastery-duplicate': named(
    (name) => `«${name}» está elegida dos veces: elige armas distintas.`,
  ),
  'weapon-mastery-class-not-held': broken,
  'unknown-item': broken,
  'unknown-currency': broken,
  'several-armors': broken,
  'several-shields': broken,
  'coins-mismatch': broken,
  'purchase-not-sold': named((name) => `El mercader no vende «${name}»: quita esa compra.`),
  'equipment-package-unknown': ({ subject }) =>
    `Tu mochila sigue vacía: elige un paquete de equipo de tu ${subject === 'class' ? 'clase' : 'trasfondo'}.`,
  'equipment-missing': named(
    (name) => `Tu mochila espera una decisión: falta elegir un objeto de «${name}».`,
  ),
  'equipment-not-in-package': broken,
  'equipment-over-budget': fixed('Tu bolsa no da para tanto: devuelve alguna compra.'),
  'unknown-spell': broken,
  'spellbook-not-kept': broken,
  'feat-choice-count-mismatch': ({ subject, expected }) => {
    const [one, many] = FEAT_PICKS[subject] as readonly [string, string];
    return `Tu dote pide ${counted(expected, one, many)}: ni más ni menos.`;
  },
  'cantrip-count-mismatch': ({ expected }) =>
    `Los trucos no salen a cuenta: tu clase conoce ${counted(expected, 'truco', 'trucos')}.`,
  'prepared-count-mismatch': ({ expected }) =>
    `Los conjuros preparados no cuadran: tu clase prepara ${counted(expected, 'conjuro', 'conjuros')}.`,
  'spell-not-on-class-list': named(
    (name) => `«${name}» no está en la lista de tu clase: elige otro conjuro.`,
  ),
  'spell-level-too-high': named(
    (name) => `«${name}» es demasiado poderoso para tu nivel: elige otro conjuro.`,
  ),
  'prepared-spell-not-in-spellbook': named(
    (name) => `«${name}» no está en tu libro de conjuros: prepara solo lo que has anotado.`,
  ),
  'spellbook-size-mismatch': ({ expected }) =>
    `Al libro de conjuros le faltan o le sobran páginas: debe tener ${counted(expected, 'conjuro', 'conjuros')}.`,
  'spellbook-not-allowed': broken,
  'bonus-cantrip-count-mismatch': broken,
  'cantrip-not-a-cantrip': named(
    (name) => `«${name}» no es un truco: elígelo entre los conjuros de nivel 1.`,
  ),
  'prepared-spell-is-cantrip': named(
    (name) => `«${name}» es un truco: elígelo entre los trucos, no entre los conjuros.`,
  ),
  'spell-duplicate': named((name) => `«${name}» está elegido dos veces: elige conjuros distintos.`),
  'cantrip-redundant': named(
    (name) => `Ya conoces el truco «${name}»: elige otro para no gastar la elección.`,
  ),
  'spells-not-allowed': broken,
  'name-missing': fixed('La ficha no tiene a quién llamar: ponle un nombre a tu personaje.'),
  'name-too-long': fixed('El nombre no cabe en el pergamino: acórtalo.'),
  'gender-missing': fixed(
    'Falta saber cómo hablar de tu personaje: elige un tratamiento gramatical.',
  ),
  'personality-too-long': fixed('El diario se desborda: acorta ese texto de personalidad.'),
  'notes-too-long': fixed('El cuaderno se desborda: acorta tus notas.'),
  'hit-points-not-full': broken,
  'hit-point-rolls-at-level-one': broken,
  'xp-out-of-level': broken,
  'max-level': broken,
  'not-enough-xp': broken,
  'multiclass-prerequisite': broken,
  'multiclass-choice-invalid': broken,
  'hit-points-roll-out-of-range': broken,
};

/** The text of an issue for the person, in Spanish and without internals. */
export function issueMessage(
  { code, subject, expected }: WizardIssue,
  profile: RuleProfile,
  gender: GrammaticalGender | null,
): string {
  return MESSAGES[code]({
    name: nameOfSubject(profile, subject, gender),
    plain: nameOfSubject(profile, subject, null),
    subject,
    expected,
  });
}
