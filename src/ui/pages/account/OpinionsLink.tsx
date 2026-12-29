import { useEffect, useState } from 'preact/hooks';
import { withBase } from '../../../application/navigation/paths';
import { useServices } from '../../services/ServicesProvider';

/** Only for whoever the server says reads them. */
export function OpinionsLink() {
  const { feedback } = useServices();
  const [reader, setReader] = useState(false);

  useEffect(() => {
    void feedback.isReader().then((answer) => setReader(answer.ok && answer.value));
  }, [feedback]);

  return reader ? (
    <section class="section" aria-labelledby="opinions-heading">
      <h2 id="opinions-heading">Opiniones</h2>
      <p>
        <a href={withBase('/opiniones')}>Lo que ha escrito la gente que juega</a>
      </p>
    </section>
  ) : null;
}
