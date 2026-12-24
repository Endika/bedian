import { type OriginFeat, originFeats } from '../../../application/character/wizard/origin';
import {
  cantripsFromOthers,
  classSpellOptions,
  featSpellOptions,
  resolveDraft,
} from '../../../application/character/wizard/spells';
import { nameOf, spellCastingTime, spellSubtitle } from '../../../application/compendium/format';
import { compareNames } from '../../../application/compendium/normalize';
import type { RuleProfile, Spell } from '../../../domain/rules/RuleProfile';
import { RichText } from '../compendium/RichText';
import { type ChoiceOption, MultiChoice, Notice } from './controls';
import { FEAT_SOURCES, type StepProps } from './stepProps';

export function spellOptions(
  spells: readonly Spell[],
  profile: RuleProfile,
  held: readonly string[],
): ChoiceOption[] {
  return [...spells].sort(compareNames).map((spell) => ({
    id: spell.id,
    label: spell.name,
    note: held.includes(spell.id) ? 'Ya lo conoces' : undefined,
    detail: `${spellSubtitle(spell, nameOf(profile.spellSchools, spell.school))} · ${spellCastingTime(spell)} · ${spell.range}`,
    extra: (
      <details class="wz-more">
        <summary>Leer {spell.name}</summary>
        <RichText text={spell.description} />
      </details>
    ),
  }));
}

function FeatSpells({ feat, profile, draft, dispatch }: StepProps & { readonly feat: OriginFeat }) {
  const found = featSpellOptions(feat, profile);
  const title = feat.feat.name;
  if (found === null) {
    return (
      <Notice>Elige primero la lista de conjuros de «{title}» en el paso de competencias.</Notice>
    );
  }
  const { source } = feat;
  const { cantrips, spells, spec } = found;
  const held = cantripsFromOthers(draft, profile, source);
  return (
    <>
      <MultiChoice
        legend={`Trucos de «${title}» ${FEAT_SOURCES[source]}`}
        name={`feat-${source}-cantrips`}
        hint="Truco: conjuro que se lanza sin gastar espacios."
        options={spellOptions(cantrips, profile, held)}
        selected={feat.draft.cantripIds}
        max={spec.cantrips}
        counter="Trucos elegidos"
        onToggle={(id) => dispatch({ type: 'toggle-feat-pick', source, field: 'cantripIds', id })}
      />
      <MultiChoice
        legend={`Conjuro de «${title}» ${FEAT_SOURCES[source]}`}
        name={`feat-${source}-spells`}
        hint="Un conjuro de nivel 1."
        options={spellOptions(spells, profile, [])}
        selected={feat.draft.spellIds}
        max={spec.spells}
        counter="Conjuros elegidos"
        onToggle={(id) => dispatch({ type: 'toggle-feat-pick', source, field: 'spellIds', id })}
      />
    </>
  );
}

export function SpellsStep(props: StepProps) {
  const { profile, draft, dispatch } = props;
  const resolved = resolveDraft(draft, profile);
  const options = resolved === null ? null : classSpellOptions(resolved, profile);
  const feats = originFeats(draft, profile).filter(
    ({ spec }) => spec !== null && spec.kind === 'spells',
  );
  return (
    <>
      {options === null ? null : (
        <>
          {options.limits.cantrips === 0 ? null : (
            <MultiChoice
              legend="Trucos"
              name="cantrips"
              hint="Los trucos de tu clase se lanzan sin gastar espacios de conjuro."
              options={spellOptions(
                options.cantrips,
                profile,
                cantripsFromOthers(draft, profile, 'class'),
              )}
              selected={draft.spells.cantripIds}
              max={options.limits.cantrips}
              counter="Trucos elegidos"
              onToggle={(id) => dispatch({ type: 'toggle-spell', list: 'cantripIds', id })}
            />
          )}
          {options.limits.spellbook === null ? null : (
            <MultiChoice
              legend="Libro de conjuros"
              name="spellbook"
              hint="Los conjuros que anotas en tu libro; de ellos prepararás cada día algunos."
              options={spellOptions(options.spells, profile, [])}
              selected={draft.spells.spellbookIds}
              max={options.limits.spellbook}
              counter="Conjuros anotados"
              onToggle={(id) => dispatch({ type: 'toggle-spell', list: 'spellbookIds', id })}
            />
          )}
          <MultiChoice
            legend="Conjuros preparados"
            name="prepared"
            hint={
              options.limits.spellbook === null
                ? 'Los conjuros de nivel 1 que tienes listos.'
                : 'Elige entre los conjuros de tu libro.'
            }
            options={spellOptions(
              options.limits.spellbook === null
                ? options.spells
                : options.spells.filter(({ id }) => draft.spells.spellbookIds.includes(id)),
              profile,
              [],
            )}
            selected={draft.spells.preparedIds}
            max={options.limits.prepared}
            counter="Conjuros preparados"
            onToggle={(id) => dispatch({ type: 'toggle-spell', list: 'preparedIds', id })}
          />
        </>
      )}
      {feats.map((feat) => (
        <FeatSpells key={feat.source} {...props} feat={feat} />
      ))}
    </>
  );
}
