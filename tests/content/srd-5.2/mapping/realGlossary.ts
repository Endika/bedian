import json from '../../../../src/content/srd-5.2/glossary.es.json';
import monsters from '../../../../src/content/srd-5.2/glossary.monsters.es.json';
import rules from '../../../../src/content/srd-5.2/glossary.rules.es.json';
import type { Glossary } from '../../../../src/content/srd-5.2/mapping/glossary';

/** The Spanish glossary as it ships, for tests that pin real names. */
export const realGlossary = { ...json, monsters, ...rules } as unknown as Glossary;
