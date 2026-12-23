import { useSandbox } from '../../campaign/useSandbox';
import { TableHeader } from '../TableHeader';
import { Seat } from './Seat';

/** The test table of the person, which has to be opened before there is a campaign to sit at. */
export function SandboxSeat({ userId }: { userId: string }) {
  const { campaignId, error } = useSandbox();
  if (campaignId && !error) {
    return <Seat campaignId={campaignId} settingsPath="/mesa/ajustes" userId={userId} quick />;
  }
  return (
    <>
      <TableHeader campaignId={null} campaignRole={null} gmMode={null} />
      <p class="panel" role={error ? 'alert' : 'status'}>
        {error || 'Preparando la mesa…'}
      </p>
    </>
  );
}
