import type { SheetTarget } from '../../application/board/table/sheetTarget';
import { monsterTypeLine } from '../../application/compendium/format';
import { LoadedCharacter } from '../pages/characters/sheet/LoadedCharacter';
import { SheetView } from '../pages/characters/sheet/SheetView';
import { LoadedItem } from '../pages/compendium/Detail';
import { StatBlock } from '../pages/compendium/MonsterDetail';
import { useServices } from '../services/ServicesProvider';

type Props = {
  target: SheetTarget;
  /** What the person can go back to: their own sheet, or nothing but closing this one. */
  back: { label: string; run(): void } | null;
};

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
export function SheetPanel({ target, back }: Props) {
  return (
    <div class="table-sheet-body">
      {back ? (
        <button type="button" class="button button-quiet table-sheet-back" onClick={back.run}>
          {back.label}
        </button>
      ) : null}
      {target.kind === 'character' ? (
        <LoadedCharacter
          key={target.characterId}
          id={target.characterId}
          title={target.label}
          source={target.own ? 'own' : 'party'}
        >
          {(opened) => <SheetView {...opened} mode={target.own ? 'table' : 'viewing'} />}
        </LoadedCharacter>
      ) : null}
      {target.kind === 'monster' ? (
        <MonsterSheet key={target.monsterId} monsterId={target.monsterId} label={target.label} />
      ) : null}
      {target.kind === 'card' ? (
        <article class="sheet">
          <header class="sheet-header">
            <h2>{target.label}</h2>
          </header>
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
