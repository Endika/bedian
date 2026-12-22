import { useEffect, useState } from 'preact/hooks';
import { withBase } from '../../application/navigation/paths';
import { useSessionState } from '../auth/SessionProvider';
import '../layout/actions.css';
import { Icon } from '../layout/icons';
import './home.css';

const FEATURES = [
  {
    icon: 'group',
    title: 'Crónicas sueltas',
    text: 'Crónicas sueltas ambientadas en Eriodor, listas para jugar en una tarde.',
  },
  {
    icon: 'master',
    title: 'Máster IA',
    text: 'Un máster IA que narra, interpreta a los personajes no jugables y arbitra.',
  },
  {
    icon: 'rules',
    title: 'Reglas SRD 5.2',
    text: 'Reglas del SRD 5.2: fichas, tiradas y combates sin papeleo.',
  },
] as const;

/** The room the played example takes, while it loads. */
function ExampleSpace() {
  return (
    <figure class="turn">
      <div class="showcase-board" />
      <figcaption>Ejemplo ilustrativo.</figcaption>
    </figure>
  );
}

/** The example as text, which stands in for the played one when it cannot load. */
function ExampleTurn() {
  return (
    <figure class="turn">
      <p class="turn-line turn-master">
        <span class="turn-who">Máster</span>
        La puerta de la cripta cede con un quejido. Al fondo, una vela arde sola sobre el altar.
        ¿Qué hacéis?
      </p>
      <p class="turn-line turn-you">
        <span class="turn-who">Tú</span>
        Me acerco despacio y busco con la mirada cualquier cosa fuera de lugar.
      </p>
      <p class="turn-roll">
        <span class="d20" aria-hidden="true">
          <span class="d20-face">17</span>
        </span>
        <span>
          Percepción: d20 (14) + 3 = 17 contra CD 15. <strong>Éxito.</strong>
        </span>
      </p>
      <figcaption>Ejemplo ilustrativo.</figcaption>
    </figure>
  );
}

type Played = typeof import('../showcase/Showcase').Showcase;

/** The played example, once it has loaded: undefined until then, and null when it cannot be. */
function useShowcase(): Played | null | undefined {
  const [showcase, setShowcase] = useState<{ part: Played | null }>();
  useEffect(() => {
    import('../showcase/Showcase')
      .then(
        (module) => module.Showcase,
        () => null,
      )
      .then((part) => setShowcase({ part }));
  }, []);
  return showcase?.part;
}

export function Home() {
  const { session, ready } = useSessionState();
  const Showcase = useShowcase();

  return (
    <div class="home">
      <div class="hero">
        <section class="hero-copy" aria-labelledby="home-title">
          <h1 id="home-title">Bedian</h1>
          <p class="home-tagline">Crónicas de Eriodor</p>
          <p class="home-lead">
            Aventuras de rol en el reino de Eriodor, para las personas aventureras de Bedian. Un
            máster con inteligencia artificial narra, tú decides, y los dados tienen la última
            palabra.
          </p>
          {ready && (
            <div class="home-actions">
              {!session && (
                <a class="cta" href={withBase('/entrar')}>
                  Entrar
                </a>
              )}
              <a class={session ? 'cta' : 'cta cta-quiet'} href={withBase('/catalogo')}>
                Ver catálogo
              </a>
            </div>
          )}
        </section>

        <section class="hero-turn" aria-labelledby="home-example">
          <h2 id="home-example">Así se juega</h2>
          {Showcase === undefined ? <ExampleSpace /> : Showcase ? <Showcase /> : <ExampleTurn />}
        </section>
      </div>

      <section class="features" aria-labelledby="home-what">
        <h2 id="home-what">Qué es Bedian</h2>
        <ul class="feature-list">
          {FEATURES.map((feature) => (
            <li key={feature.title} class="feature">
              <span class="feature-icon">
                <Icon name={feature.icon} size={26} />
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
