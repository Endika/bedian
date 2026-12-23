import { useState } from 'preact/hooks';
import { ownDataFile } from '../../../application/account/exportFile';
import { EXPORT_FILE_NAME } from '../../../application/account/rules';
import { downloadJson } from '../../account/downloadJson';
import { useServices } from '../../services/ServicesProvider';

export function DownloadData() {
  const services = useServices();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setError(null);
    setBusy(true);
    const file = await ownDataFile(services);
    setBusy(false);
    if (file.ok) downloadJson(EXPORT_FILE_NAME, file.text);
    else setError(file.message);
  };

  return (
    <section class="section" aria-labelledby="data-heading">
      <h2 id="data-heading">Tus datos</h2>
      <p>Descarga un archivo con tu email y tu perfil.</p>
      <div role="alert">{error ? <p class="form-error">{error}</p> : null}</div>
      <button class="button" type="button" disabled={busy} onClick={download}>
        Descargar mis datos
      </button>
    </section>
  );
}
