import type { GeneratedCompanion } from '../../../application/campaign/companion/CompanionWriter';
import { companionCard } from '../../../application/campaign/companionTable/companionCard';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';

/** The sheet of a drafted companion in short, and its personality, for the game master to read before accepting it. */
export function CompanionCard({
  companion,
  profile,
}: {
  companion: GeneratedCompanion;
  profile: RuleProfile;
}) {
  const card = companionCard(companion, profile);
  return (
    <article class="companion-card" aria-labelledby="companion-card-name">
      <h4 id="companion-card-name">{card.name}</h4>
      <p class="companion-card-line">{`${card.line} · nivel ${card.level}`}</p>
      <p>
        Puntos de golpe: {card.maxHitPoints}. Clase de armadura: {card.armorClass}.
      </p>
      <ul class="companion-card-abilities" aria-label="Características">
        {card.abilities.map(({ abbreviation, score, modifier }) => (
          <li key={abbreviation}>
            <span>{abbreviation}</span> {score} <small>({modifier})</small>
          </li>
        ))}
      </ul>
      <dl class="companion-card-personality">
        {card.personality.map(({ label, text }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
