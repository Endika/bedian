import { useMemo, useRef, useState } from 'preact/hooks';
import type { SheetTarget } from '../../application/board/table/sheetTarget';
import { campaignNameOf, loadHomebrewTable } from '../../application/campaign/homebrewTable';
import { monsterTypeLine } from '../../application/compendium/format';
import { changesSheets, isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { LoadedCharacter } from '../pages/characters/sheet/LoadedCharacter';
import { SheetView } from '../pages/characters/sheet/SheetView';
import { LoadedItem } from '../pages/compendium/Detail';
import { StatBlock } from '../pages/compendium/MonsterDetail';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import { GiveHomebrew } from './GiveHomebrew';
import { RestBlock } from './RestBlock';
import { useCasting } from './useCasting';

type Props = {
  target: SheetTarget;
  /** What the person can go back to: their own sheet, or nothing but closing this one. */
  back: { label: string; run(): void } | null;
  /** The table whose days end with a rest that changes the sheets. */
  campaignId: string;
  /** Whether the table rests, and so its characters have hit dice to spend: the quick game has no days. */
  rests: boolean;
  /** Whether an AI runs or advises the table, so that its people may ask it for a rest. */
  asksRests?: boolean;
  /** Told when a sheet is saved from here. */
  onSaved?: ((updatedAt: string) => void) | undefined;
};

const RESTED_NOTE =
  'La ficha ha cambiado en la partida, pero tienes cambios sin guardar. Guárdalos o recarga la ficha para ver lo nuevo.';
const RELOAD = 'Recargar la ficha';
/** What stands for the name of the campaign when it cannot be read. */
const NAMELESS = 'Esta campaña';
const NO_RULINGS =
  'No he podido comprobar qué creaciones cuentan en esta mesa: la ficha las muestra todas como válidas.';

/**
 * A character's sheet that is read again when the day of the table ends and when the game changes it (a blow, a cure),
 * unless it holds changes that are not saved: those are never replaced unasked.
 */
function RestedSheet({
  campaignId,
  rests,
  asksRests,
  target,
  onSaved,
}: {
  campaignId: string;
  rests: boolean;
  asksRests: boolean;
  target: Extract<SheetTarget, { kind: 'character' }>;
  onSaved: ((updatedAt: string) => void) | undefined;
}) {
  const services = useServices();
  const [revision, setRevision] = useState(0);
  const [behind, setBehind] = useState(false);
  const dirty = useRef(false);
  /** The newest version the sheet has shown or saved. */
  const known = useRef('');
  const knows = (updatedAt: string) => {
    if (updatedAt > known.current) known.current = updatedAt;
  };
  const rested = () => {
    if (dirty.current) setBehind(true);
    else setRevision((count) => count + 1);
  };
  useLiveRefresh(campaignId, isNoticeOf('days'), rested);
  const casting = useCasting(campaignId, target.characterId, rested);
  const played = async () => {
    const { characters } = services;
    const found = await (target.own
      ? characters.get(target.characterId)
      : characters.getInParty(target.characterId));
    if (known.current !== '' && found.ok && (found.value?.updatedAt ?? '') > known.current) {
      rested();
    }
  };
  useLiveRefresh(campaignId, changesSheets, () => void played());
  const { state: table } = useLoad(
    () => loadHomebrewTable(services, campaignId, target.characterId),
    [services, campaignId, target.characterId, revision],
  );
  const { state: name } = useLoad(
    () => campaignNameOf(services, campaignId),
    [services, campaignId],
  );
  const campaignName = (name.status === 'ready' && name.data) || NAMELESS;
  const origin = useMemo(
    () => ({ kind: 'campaign', campaignId, campaignName }) as const,
    [campaignId, campaignName],
  );
  return (
    <>
      {rests ? (
        <RestBlock
          campaignId={campaignId}
          characterId={target.characterId}
          onSpent={rested}
          asks={asksRests}
        />
      ) : null}
      <p class={casting.note === null ? 'visually-hidden' : 'compendium-notice'} role="status">
        {casting.note}
      </p>
      {behind ? (
        <div class="compendium-notice" role="status">
          <p>{RESTED_NOTE}</p>
          <button
            type="button"
            class="button button-quiet"
            onClick={() => {
              setBehind(false);
              dirty.current = false;
              setRevision((count) => count + 1);
            }}
          >
            {RELOAD}
          </button>
        </div>
      ) : null}
      <LoadedCharacter
        key={`${target.characterId}:${revision}`}
        id={target.characterId}
        title={target.label}
        source={target.own ? 'own' : 'party'}
      >
        {(opened) => {
          knows(opened.stored.updatedAt);
          return (
            <>
              {table.status === 'failed' && opened.stored.character.homebrew ? (
                <p class="compendium-notice" role="status">
                  {NO_RULINGS}
                </p>
              ) : null}
              {!target.own && table.status === 'ready' && table.data.humanGm ? (
                <GiveHomebrew
                  character={opened.stored.character}
                  profile={opened.profile}
                  origin={origin}
                />
              ) : null}
              <SheetView
                {...opened}
                origin={origin}
                table={table.status === 'ready' ? table.data : null}
                mode={target.own ? 'table' : 'viewing'}
                casting={
                  target.own && table.status === 'ready' && table.data.humanGm ? casting : null
                }
                onSaved={(updatedAt) => {
                  knows(updatedAt);
                  onSaved?.(updatedAt);
                }}
                onDirty={(now) => {
                  dirty.current = now;
                  if (!now) setBehind(false);
                }}
              />
            </>
          );
        }}
      </LoadedCharacter>
    </>
  );
}

function MonsterSheet({ monsterId, label }: { monsterId: string; label: string }) {
  const { compendium } = useServices();
  return (
    <LoadedItem
      load={() => Promise.all([compendium.monster(monsterId), compendium.lookups()] as const)}
      find={([monster]) => monster}
      deps={[monsterId, compendium]}
    >
      {(monster, [, lookups]) => (
        <article class="sheet">
          <header class="sheet-header">
            <h2>{label}</h2>
            <p class="sheet-subtitle">{`${monster.name} · ${monsterTypeLine(monster, lookups)}`}</p>
          </header>
          <div class="statblock">
            <StatBlock monster={monster} lookups={lookups} />
          </div>
        </article>
      )}
    </LoadedItem>
  );
}

/** What «Ver ficha» opens in the table: a character's sheet, a creature's stat block, or what little is known of a token. */
export function SheetPanel({ target, back, campaignId, rests, asksRests = false, onSaved }: Props) {
  return (
    <div class="table-sheet-body">
      {back ? (
        <button type="button" class="button button-quiet table-sheet-back" onClick={back.run}>
          {back.label}
        </button>
      ) : null}
      {target.kind === 'character' ? (
        <RestedSheet
          key={target.characterId}
          campaignId={campaignId}
          rests={rests}
          asksRests={asksRests}
          onSaved={onSaved}
          target={target}
        />
      ) : null}
      {target.kind === 'monster' ? (
        <MonsterSheet key={target.monsterId} monsterId={target.monsterId} label={target.label} />
      ) : null}
      {target.kind === 'card' ? (
        <article class="table-sheet-card">
          <h2>{target.label}</h2>
          <ul class="table-sheet-facts">
            {target.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </article>
      ) : null}
    </div>
  );
}
