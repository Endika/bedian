import { withBase } from '../../application/navigation/paths';
import { useSessionState } from '../auth/SessionProvider';
import '../layout/actions.css';
import './home.css';

export function Home() {
  const { session, ready } = useSessionState();

  return (
    <div class="home">
      <section aria-labelledby="home-title">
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

      <section aria-labelledby="home-what">
        <h2 id="home-what">Qué es Bedian</h2>
        <ul class="home-points">
          <li>Crónicas sueltas ambientadas en Eriodor, listas para jugar en una tarde.</li>
          <li>Un máster IA que narra, interpreta a los personajes no jugables y arbitra.</li>
          <li>Reglas del SRD 5.2: fichas, tiradas y combates sin papeleo.</li>
        </ul>
      </section>

      <section aria-labelledby="home-example">
        <h2 id="home-example">Un turno de ejemplo</h2>
        <figure class="turn">
          <p class="turn-line">
            <span class="turn-who">Máster</span>
            La puerta de la cripta cede con un quejido. Al fondo, una vela arde sola sobre el altar.
            ¿Qué hacéis?
          </p>
          <p class="turn-line">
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
          <figcaption>Así se verá una partida. Ejemplo ilustrativo.</figcaption>
        </figure>
      </section>
    </div>
  );
}
