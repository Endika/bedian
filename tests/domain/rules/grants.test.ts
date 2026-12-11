import { describe, expect, it } from 'vitest';
import {
  backgroundToolIds,
  classToolIds,
  featureLanguageIds,
} from '../../../src/domain/rules/grants';

describe('classToolIds', () => {
  it('takes the tools a class names and leaves out the categories it lets the person pick from', () => {
    expect(
      classToolIds({
        toolProficiencies: {
          choices: [],
          granted: [{ itemId: 'thieves-tools' }, { categoryId: 'gaming-sets' }, { itemId: 'dice' }],
        },
      }),
    ).toStrictEqual(['thieves-tools', 'dice']);
  });
});

describe('backgroundToolIds', () => {
  it('is the tool the background names, whatever was picked', () => {
    expect(
      backgroundToolIds({ toolProficiency: { itemId: 'smiths-tools' } }, 'dice'),
    ).toStrictEqual(['smiths-tools']);
  });

  it('is the one picked when the background lets the person pick, and none until then', () => {
    const open = { toolProficiency: { categoryId: 'gaming-sets' } };
    expect(backgroundToolIds(open, 'dice')).toStrictEqual(['dice']);
    expect(backgroundToolIds(open, null)).toStrictEqual([]);
  });
});

describe('featureLanguageIds', () => {
  const features = [
    { level: 1, languageIds: ['thieves-cant'] },
    { level: 3, languageIds: ['druidic'] },
    { level: 5, languageIds: ['a', 'b'] },
  ];

  it('takes the languages of the features up to the class level', () => {
    expect(featureLanguageIds(features, 1)).toStrictEqual(['thieves-cant']);
    expect(featureLanguageIds(features, 3)).toStrictEqual(['thieves-cant', 'druidic']);
    expect(featureLanguageIds(features, 5)).toStrictEqual(['thieves-cant', 'druidic', 'a', 'b']);
  });
});
