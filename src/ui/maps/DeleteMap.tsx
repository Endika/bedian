import { useEffect, useState } from 'preact/hooks';
import { CHECKING_MAP_USE_MESSAGE, mapUseNote } from '../../application/campaign/dossier/mapUse';
import { useServices } from '../services/ServicesProvider';
import { ConfirmBar } from './ConfirmBar';

type Props = { mapId: string; mapName: string; onConfirm(): void; onCancel(): void };

export function DeleteMap({ mapId, mapName, onConfirm, onCancel }: Props) {
  const { campaigns, dossiers } = useServices();
  const [note, setNote] = useState<string | null>(CHECKING_MAP_USE_MESSAGE);
  useEffect(() => {
    void mapUseNote(campaigns, dossiers, mapId).then(setNote);
  }, [campaigns, dossiers, mapId]);
  return (
    <ConfirmBar
      question={`¿Borrar «${mapName}»? No hay vuelta atrás: el plano se pierde para siempre.`}
      note={note}
      confirmLabel="Sí, borrar"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
