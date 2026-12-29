import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CampaignSummary } from '../../../application/campaign/CampaignAccess';
import type { GeneratedCompanion } from '../../../application/campaign/companion/CompanionWriter';
import {
  COMPANION_SUGGESTIONS,
  checkConcepts,
  partyLevel,
  readCompanionCount,
  roomForCompanions,
} from '../../../application/campaign/companionTable/companionForm';
import {
  CANCELLED_MESSAGE,
  companionDraftMessage,
  companionSaveMessage,
  LOAD_FAILED_MESSAGE,
  WORKING_MESSAGE,
  WORKING_NOTE,
} from '../../../application/campaign/companionTable/companionMessages';
import { flourishAt } from '../../../application/campaign/dossier/writerMessages';
import { createWriterRun } from '../../../application/campaign/writerRun';
import { MAX_CONCEPT_LENGTH } from '../../../domain/campaign/companion/companionRequest';
import { MAX_CHARACTER_LEVEL } from '../../../domain/campaign/dossier/draftRequest';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import { focusField } from '../../auth/focusField';
import { useLoad } from '../../pages/compendium/useLoad';
import { useServices } from '../../services/ServicesProvider';
import { useSeats } from '../useSeats';
import { CompanionCard } from './CompanionCard';
import '../../auth/forms.css';
import './companions.css';

const HEADING_ID = 'companions-heading';
const LEVELS = Array.from({ length: MAX_CHARACTER_LEVEL }, (_, index) => index + 1);

type Phase = 'form' | 'working' | 'review';

type PlannerProps = {
  campaignId: string;
  profile: RuleProfile;
  level: number;
  room: number;
  onSaved(): void;
};

function CompanionPlanner({ campaignId, profile, level: groupLevel, room, onSaved }: PlannerProps) {
  const { companions } = useServices();
  const run = useMemo(
    () =>
      createWriterRun((input: { concept: string; level: number }) =>
        companions.draft({ campaignId, ...input }),
      ),
    [companions, campaignId],
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const [concepts, setConcepts] = useState<readonly string[]>(['']);
  const [phase, setPhase] = useState<Phase>('form');
  const [total, setTotal] = useState(0);
  const [drafted, setDrafted] = useState<GeneratedCompanion | null>(null);
  const [issue, setIssue] = useState<{ index: number; message: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState<readonly string[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [count, setCount] = useState('1');
  // Null follows the group, whose level may still change.
  const [chosenLevel, setChosenLevel] = useState<number | null>(null);
  const level = chosenLevel ?? groupLevel;

  useEffect(() => () => run.cancel(), [run]);

  useEffect(() => {
    if (phase === 'working') {
      const timer = setInterval(() => setSeconds((now) => now + 1), 1000);
      return () => clearInterval(timer);
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== 'form') heading.current?.focus();
  }, [phase]);

  const setTexts = (next: readonly string[]) => {
    setIssue(null);
    setConcepts(next);
  };

  const changeCount = (text: string) => {
    setCount(text);
    const size = readCompanionCount(text, room);
    setTexts(Array.from({ length: size }, (_, index) => concepts[index] ?? ''));
  };

  const draft = async (concept: string) => {
    setFailure(null);
    setCancelled(false);
    setSeconds(0);
    setPhase('working');
    const outcome = await run.start({ concept, level });
    if (outcome === null || outcome.kind === 'ignored') return;
    if (outcome.kind === 'done') {
      setDrafted(outcome.value);
      setPhase('review');
    } else {
      setFailure(companionDraftMessage(outcome.failure));
      setPhase('form');
    }
  };

  const submit = (event: Event) => {
    event.preventDefault();
    if (run.busy || phase !== 'form' || concepts.length === 0) return;
    const checked = checkConcepts(concepts);
    if (!checked.ok) {
      setIssue(checked.issue);
      focusField(`companion-concept-${checked.issue.index}`);
      return;
    }
    setAdded([]);
    setTotal(checked.value.length);
    draft(checked.value[0] as string);
  };

  const accept = async () => {
    if (saving || drafted === null) return;
    setSaving(true);
    const saved = await companions.save(campaignId, drafted);
    setSaving(false);
    if (!saved.ok) {
      setFailure(companionSaveMessage(saved.error));
      return;
    }
    setFailure(null);
    setAdded((names) => [...names, drafted.character.name]);
    setDrafted(null);
    const rest = concepts.slice(1);
    setConcepts(rest);
    onSaved();
    if (rest.length > 0) draft(rest[0] as string);
    else {
      setCount('0');
      setPhase('form');
    }
  };

  const another = () => {
    setDrafted(null);
    draft(concepts[0] as string);
  };

  const leave = () => {
    run.cancel();
    setDrafted(null);
    setPhase('form');
    setCancelled(phase === 'working');
  };

  const message = (index: number) => (issue?.index === index ? issue.message : null);
  const flourish = flourishAt(seconds);
  const position = total - concepts.length + 1;

  if (phase !== 'form') {
    return (
      <div class="companions-flow" aria-busy={phase === 'working'}>
        <h3 ref={heading} tabIndex={-1}>
          {`Compañero ${position} de ${total}`}
        </h3>
        <p class="form-status" role="status">
          {phase === 'working' ? WORKING_MESSAGE : ''}
        </p>
        {phase === 'working' ? (
          <>
            <p class="form-note" aria-hidden="true">
              {flourish}
            </p>
            <p class="form-note">{WORKING_NOTE}</p>
          </>
        ) : null}
        {phase === 'review' && drafted !== null ? (
          <CompanionCard companion={drafted} profile={profile} />
        ) : null}
        {failure ? (
          <p class="form-error" role="alert">
            {failure}
          </p>
        ) : null}
        <div class="companions-actions">
          {phase === 'review' ? (
            <>
              <button
                type="button"
                class="button"
                aria-disabled={saving ? 'true' : undefined}
                onClick={accept}
              >
                Aceptar
              </button>
              <button
                type="button"
                class="button button-quiet"
                aria-disabled={saving ? 'true' : undefined}
                onClick={() => (saving ? undefined : another())}
              >
                Otra idea
              </button>
            </>
          ) : null}
          <button type="button" class="button button-quiet" onClick={leave}>
            {phase === 'working' ? 'Cancelar la espera' : 'Descartar'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form class="form companions-form" noValidate onSubmit={submit}>
      <div class="field">
        <label for="companion-count">¿Cuántos compañeros quieres sumar?</label>
        <small id="companion-count-hint" class="form-note">
          De 0 a {room}.
        </small>
        <input
          id="companion-count"
          type="number"
          inputMode="numeric"
          min={0}
          max={room}
          value={count}
          aria-describedby="companion-count-hint"
          onInput={(event) => changeCount(event.currentTarget.value)}
        />
      </div>
      <div class="field">
        <label for="companion-level">¿A qué nivel empiezan?</label>
        <small id="companion-level-hint" class="form-note">
          El nivel del grupo es {groupLevel}.
        </small>
        <select
          id="companion-level"
          value={level}
          aria-describedby="companion-level-hint"
          onChange={(event) => setChosenLevel(Number(event.currentTarget.value))}
        >
          {LEVELS.map((option) => (
            <option key={option} value={option}>
              {`Nivel ${option}`}
            </option>
          ))}
        </select>
      </div>
      {concepts.map((concept, index) => (
        <div class="field" key={index}>
          <label for={`companion-concept-${index}`}>{`Idea del compañero ${index + 1}`}</label>
          <small id={`companion-concept-${index}-hint`} class="form-note">
            Hasta {MAX_CONCEPT_LENGTH} caracteres. Lleva {[...concept].length}.
          </small>
          <textarea
            id={`companion-concept-${index}`}
            rows={2}
            maxLength={MAX_CONCEPT_LENGTH}
            value={concept}
            autocomplete="off"
            aria-required="true"
            aria-invalid={message(index) ? 'true' : undefined}
            aria-describedby={`companion-concept-${index}-hint${message(index) ? ` companion-concept-${index}-error` : ''}`}
            onInput={(event) =>
              setTexts(
                concepts.map((text, at) => (at === index ? event.currentTarget.value : text)),
              )
            }
          />
          {message(index) ? (
            <p id={`companion-concept-${index}-error`} class="field-error">
              {message(index)}
            </p>
          ) : null}
          <fieldset class="companions-ideas">
            <legend>¿Sin ideas? Prueba con una:</legend>
            {COMPANION_SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                class="button button-quiet"
                onClick={() =>
                  setTexts(concepts.map((current, at) => (at === index ? text : current)))
                }
              >
                {text}
              </button>
            ))}
          </fieldset>
        </div>
      ))}
      <div class="companions-notices">
        <p class="form-status" role="status">
          {cancelled
            ? CANCELLED_MESSAGE
            : added.length > 0
              ? `Se han sumado a la mesa: ${added.join(', ')}.`
              : ''}
        </p>
        {failure ? (
          <p class="form-error" role="alert">
            {failure}
          </p>
        ) : null}
      </div>
      <div class="companions-actions">
        <button
          class="button"
          type="submit"
          aria-disabled={concepts.length === 0 ? 'true' : undefined}
        >
          Preparar compañeros
        </button>
      </div>
    </form>
  );
}

/** Nothing is saved until the game master accepts a draft. */
export function CompanionsSection({
  campaign,
  changed,
  onSeatsChanged,
}: {
  readonly campaign: CampaignSummary;
  /** Changes when somebody sits down or leaves, which changes the level of the party. */
  readonly changed: number;
  onSeatsChanged(): void;
}) {
  const { campaigns, characters, profiles, seats: api } = useServices();
  const { state: seatsState, reload } = useSeats(api, campaign.id, changed);
  const { state } = useLoad(async () => {
    const [settings, mine, profile] = await Promise.all([
      campaigns.getSettings(campaign.id),
      characters.list(),
      profiles.load(),
    ]);
    return { settings, mine, profile };
  }, [campaigns, characters, profiles, campaign.id]);

  if (campaign.role !== 'gm' || state.status === 'loading') return null;
  if (state.status === 'failed' || !state.data.settings.ok) {
    return (
      <section class="section" aria-labelledby={HEADING_ID}>
        <h2 id={HEADING_ID}>Compañeros IA</h2>
        <p class="form-error" role="alert">
          {LOAD_FAILED_MESSAGE}
        </p>
      </section>
    );
  }
  if (state.data.settings.value.gmMode === 'humano') return null;

  const seats = seatsState.status === 'ready' ? seatsState.seats : [];
  const room = roomForCompanions(seats);
  const level = partyLevel(seats, state.data.mine.ok ? state.data.mine.value.characters : []);
  return (
    <section class="section companions" aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID}>Compañeros IA</h2>
      <p>
        Dale a tu mesa de uno a tres compañeros que juegue la IA. Los ves antes de aceptarlos y nada
        se guarda sin tu visto bueno.
      </p>
      {seatsState.status === 'loading' ? (
        <p class="form-note" role="status">
          Mirando quién se sienta a la mesa…
        </p>
      ) : room === 0 ? (
        <p class="form-note">La mesa ya tiene sus tres compañeros: no caben más.</p>
      ) : (
        <CompanionPlanner
          campaignId={campaign.id}
          profile={state.data.profile}
          level={level}
          room={room}
          onSaved={() => {
            reload();
            onSeatsChanged();
          }}
        />
      )}
    </section>
  );
}
