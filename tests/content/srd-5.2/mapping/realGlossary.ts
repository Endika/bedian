import json from '../../../../src/content/srd-5.2/glossary.es.json';
import type { Glossary } from '../../../../src/content/srd-5.2/mapping/glossary';

/** The Spanish glossary as it ships, for tests that pin real names. */
export const realGlossary = json as unknown as Glossary;
