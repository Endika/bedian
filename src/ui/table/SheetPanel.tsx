import { useRef, useState } from 'preact/hooks';
import type { SheetTarget } from '../../application/board/table/sheetTarget';
import { monsterTypeLine } from '../../application/compendium/format';
import { isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { LoadedCharacter } from '../pages/characters/sheet/LoadedCharacter';
import { SheetView } from '../pages/characters/sheet/SheetView';
import { LoadedItem } from '../pages/compendium/Detail';
import { StatBlock } from '../pages/compendium/MonsterDetail';
import { useServices } from '../services/ServicesProvider';

type Props = {
  target: SheetTarget;
  /** What the person can go back to: their own sheet, or nothing but closing this one. */
  back: { label: string; run(): void } | null;
  /** The table whose days end with a rest that changes the sheets, or null where there are none. */
  campaignId?: string | null;
};

const RESTED_NOTE =
  'La ficha ha cambiado con un descanso, pero tienes cambios sin guardar. Guárdalos o recarga la ficha para ver lo nuevo.';
const RELOAD = 'Recargar la ficha';

/** A character's sheet that is read again when the day of the table ends, unless it holds changes that are not saved: those are never replaced unasked. */
function RestedSheet({
  campaignId,
  target,
}: {
  campaignId: string | null;
  target: Extract<SheetTarget, { kind: 'character' }>;
}) {
  const [revision, setRevision] = useState(0);
  const [behind, setBehind] = useState(false);
  const dirty = useRef(false);
  const rested = () => {
    if (dirty.current) setBehind(true);
    else setRevision((count) => count + 1);
  };
  return (
    <>
      <Watcher campaignId={campaignId} onRest={rested} />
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
        {(opened) => (
          <SheetView
            {...opened}
            mode={target.own ? 'table' : 'viewing'}
            onDirty={(now) => {
              dirty.current = now;
              if (!now) setBehind(false);
            }}
          />
        )}
      </LoadedCharacter>
    </>
  );
}

function Watcher({ campaignId, onRest }: { campaignId: string | null; onRest: () => void }) {
  return campaignId === null ? null : <Listening campaignId={campaignId} onRest={onRest} />;
}

function Listening({ campaignId, onRest }: { campaignId: string; onRest: () => void }) {
  useLiveRefresh(campaignId, isNoticeOf('days'), onRest);
  return null;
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
export function SheetPanel({ target, back, campaignId = null }: Props) {
  return (
    <div class="table-sheet-body">
      {back ? (
        <button type="button" class="button button-quiet table-sheet-back" onClick={back.run}>
          {back.label}
        </button>
      ) : null}
      {target.kind === 'character' ? <RestedSheet campaignId={campaignId} target={target} /> : null}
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
