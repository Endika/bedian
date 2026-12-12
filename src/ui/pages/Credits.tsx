import { CREATURE_ICON_IDS } from '../../application/assets/creatureIcon';
import { ICON_LICENSE, iconPageUrl, icons } from '../../content/icons';
import { PageHeader } from '../layout/PageHeader';
import './credits.css';

export function Credits() {
  return (
    <div class="prose">
      <PageHeader
        title="Créditos"
        lead="Las imágenes y los textos de otras personas que hacen posible Bedian."
      />

      <h2>Iconos de criaturas</h2>
      <p>
        Los iconos de los tokens vienen de <a href="https://game-icons.net">game-icons.net</a> y se
        usan con la licencia <a href={ICON_LICENSE.url}>{ICON_LICENSE.name}</a> (Creative Commons
        Atribución 3.0). Pueden verse teñidos de otro color; su forma no cambia.
      </p>
      <ul class="credits-list">
        {CREATURE_ICON_IDS.map((id) => {
          const icon = icons[id];
          return (
            <li key={id}>
              <img src={icon.src} alt="" width="40" height="40" />
              <span>
                <strong>{icon.label}</strong>: <a href={iconPageUrl(icon)}>{icon.name}</a>, de{' '}
                <a href={icon.author.url}>{icon.author.name}</a>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
