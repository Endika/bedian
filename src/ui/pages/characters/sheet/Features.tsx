import { RichText } from '../../compendium/RichText';
import type { BlockProps } from './blocks';

export function Features({ model }: BlockProps) {
  return (
    <section class="sheet-block" aria-labelledby="sheet-features">
      <h2 id="sheet-features">Rasgos</h2>
      {model.features.map((group) => (
        <div key={group.id} class="sheet-feature-group">
          <h3>{group.title}</h3>
          {group.features.map((feature) => (
            <details key={feature.id} class="sheet-more">
              <summary>{feature.name}</summary>
              <RichText text={feature.description} />
            </details>
          ))}
        </div>
      ))}
    </section>
  );
}
