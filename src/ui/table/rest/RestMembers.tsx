import type { RestMember, RestPreview } from '../../../application/rest/RestGateway';
import { isSelectable } from '../../../application/rest/restForm';
import {
  dinerText,
  failNote,
  fateText,
  restMemberText,
  sleepDinerText,
} from '../../../application/rest/restTexts';
import type { RestDesk } from './useRest';

export const nameIn =
  ({ members }: RestPreview) =>
  (characterId: string): string =>
    members.find((member) => member.characterId === characterId)?.name ?? '';

/** What the night costs a member: what it eats and drinks, the save it makes and whether it could die. */
function NightCost({ member, preview }: { member: RestMember; preview: RestPreview }) {
  const { needs, sleep } = preview;
  const mine = ({ characterId }: { characterId: string }) => characterId === member.characterId;
  const diner = needs?.mode === 'count' ? needs.diners.find(mine) : undefined;
  const sleeper = sleep?.on ? sleep.diners.find(mine) : undefined;
  // What the night asks says what hunger and thirst do as well, so it is the one to read when there is one.
  const fated = sleeper ?? diner;
  const fate = fated ? fateText(fated.fate) : null;
  const note = diner ? failNote(diner.exhaustion) : null;
  return (
    <>
      {diner ? (
        <span class="rest-need">
          {dinerText(diner, nameIn(preview))}
          {note === null ? '' : ` (${note})`}
        </span>
      ) : null}
      {sleeper?.save ? <span class="rest-need">{sleepDinerText(sleeper.save)}</span> : null}
      {fate === null ? null : <span class="rest-fate">{`${member.name} ${fate}.`}</span>}
    </>
  );
}

/** What the rest does for each one, with the way to leave someone out. */
export function RestMembers({ desk, preview }: { desk: RestDesk; preview: RestPreview }) {
  const { kind, interrupted, full } = desk.asked;
  return (
    <ul class="rest-members">
      {preview.members.map((member) => {
        const id = `rest-${member.characterId}`;
        const can = isSelectable(member, full);
        const isIn = !desk.form.left.has(member.characterId);
        return (
          <li key={member.characterId} class={`rest-member rest-${member.kind}`}>
            <input
              id={id}
              type="checkbox"
              checked={member.chosen && can && isIn}
              disabled={!can || !member.chosen}
              onChange={() => desk.toggle(member.characterId)}
            />
            <label for={id}>
              <strong>{member.name}</strong> {restMemberText(member, kind, interrupted)}
              {full && isIn ? <NightCost member={member} preview={preview} /> : null}
            </label>
          </li>
        );
      })}
    </ul>
  );
}
