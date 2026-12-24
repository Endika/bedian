import { mapErrorMessage } from '../board/messages';
import { dossierErrorMessage } from '../campaign/dossier/dossierMessages';
import { campaignErrorMessage } from '../campaign/messages';
import { seatErrorMessage } from '../campaign/seatMessages';
import { characterErrorMessage } from '../character/messages';
import { diceErrorMessage } from '../dice/messages';
import type { Services } from '../services';
import { accountErrorMessage } from './messages';

export type OwnDataSources = Pick<
  Services,
  | 'account'
  | 'assets'
  | 'campaigns'
  | 'characters'
  | 'copilot'
  | 'dice'
  | 'dossiers'
  | 'gameLog'
  | 'maps'
  | 'seats'
  | 'towns'
>;

type Read<T, E> = { ok: true; value: T } | { ok: false; error: E };
type Told = { ok: true; value: unknown } | { ok: false; message: string };

const part =
  <T, E>(ask: (from: OwnDataSources) => Promise<Read<T, E>>, messageOf: (error: E) => string) =>
  async (from: OwnDataSources): Promise<Told> => {
    const read = await ask(from);
    return read.ok ? read : { ok: false, message: messageOf(read.error) };
  };

/** What the file holds besides the account, by its name in it and in its order. */
const PARTS: Readonly<Record<string, (from: OwnDataSources) => Promise<Told>>> = {
  characters: part(({ characters }) => characters.exportAll(), characterErrorMessage),
  campaigns: part(({ campaigns }) => campaigns.exportAll(), campaignErrorMessage),
  seats: part(({ seats }) => seats.exportMine(), seatErrorMessage),
  dossiers: part(({ dossiers }) => dossiers.exportMine(), dossierErrorMessage),
  townsfolk: part(({ towns }) => towns.exportMine(), accountErrorMessage),
  maps: part(({ maps }) => maps.exportAll(), mapErrorMessage),
  rolls: part(({ dice }) => dice.exportMine(), diceErrorMessage),
  rollSecrets: part(({ dice }) => dice.exportSecretsMine(), diceErrorMessage),
  assets: part(({ assets }) => assets.exportMine(), accountErrorMessage),
  copilot: part(({ copilot }) => copilot.exportMine(), accountErrorMessage),
  gameEvents: part(({ gameLog }) => gameLog.exportMine(), accountErrorMessage),
  gameSessions: part(({ gameLog }) => gameLog.exportSessions(), accountErrorMessage),
  characterWear: part(({ gameLog }) => gameLog.exportWear(), accountErrorMessage),
};

/** The file with all that is kept of the person, or why it cannot be made: a file with a part missing is never given. */
export async function ownDataFile(
  from: OwnDataSources,
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const own = await from.account.exportOwnData();
  if (!own.ok) return { ok: false, message: accountErrorMessage(own.error) };
  const file: Record<string, unknown> = { ...own.data };
  for (const [name, read] of Object.entries(PARTS)) {
    const told = await read(from);
    if (!told.ok) return told;
    file[name] = told.value;
  }
  return { ok: true, text: JSON.stringify(file, null, 2) };
}
