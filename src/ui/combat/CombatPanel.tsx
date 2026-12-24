import { useEffect, useRef } from 'preact/hooks';
import { faceKey } from '../../application/assets/portraitFace';
import type { CombatView } from '../../application/combat/CombatGateway';
import { combatRows } from '../../application/combat/combatRows';
import {
  COMBAT_TITLE,
  INITIATIVE_LABEL,
  roundText,
  YOU_MARK,
} from '../../application/combat/combatTexts';
import type { Speakers } from '../../application/table/speakers';
import type { BoardToken } from '../../domain/board/BoardToken';
import { usePortraits } from '../board/usePortraits';
import { scrollToShow } from './keepInView';
import './combat.css';

type Props = {
  combat: CombatView;
  /** The tokens of the board the person looks at, which tell what the combat does not: hit points, conditions and portraits. */
  tokens: readonly BoardToken[];
  /** Whether the person looks as the game master, who reads everyone's numbers. */
  whole: boolean;
  speakers: Speakers;
};

/** The order of a combat: the round, who has the turn, and how each creature stands, as far as the person is told. */
export function CombatPanel({ combat, tokens, whole, speakers }: Props) {
  const rows = combatRows(combat, tokens, whole);
  const portraits = usePortraits(rows.map(faceKey));
  const list = useRef<HTMLOListElement>(null);
  const current = combat.entries.find((entry) => entry.current)?.position;

  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('[aria-current]');
    if (!box || !row) return;
    box.scrollTop = scrollToShow(box.scrollTop, box.clientHeight, row.offsetTop, row.offsetHeight);
    box.scrollLeft = scrollToShow(box.scrollLeft, box.clientWidth, row.offsetLeft, row.offsetWidth);
  }, [current, combat.round]);

  return (
    <section class="combat-panel" aria-labelledby="combat-title">
      <h2 id="combat-title" class="combat-title">
        {COMBAT_TITLE} <span class="combat-round">{roundText(combat.round)}</span>
      </h2>
      <ol class="combat-order" ref={list}>
        {rows.map(({ entry, name, initial, tokenId, hp, badges, ...face }) => {
          const key = faceKey(face);
          const image = key === null ? undefined : portraits.get(key);
          const tint = tokenId === null ? 'gm' : speakers.ofToken(tokenId).tint;
          return (
            <li
              key={entry.position}
              class="combat-row"
              aria-current={entry.current ? 'step' : undefined}
              data-side={entry.side ?? 'unseen'}
            >
              <span class="combat-portrait" data-tint={tint} aria-hidden="true">
                {image ? <img src={image.src} alt="" /> : initial}
              </span>
              <span class="combat-who">
                <strong class="combat-name">{name}</strong>
                {entry.mine && entry.controller !== 'companion' ? (
                  <small class="combat-you"> {YOU_MARK}</small>
                ) : null}
                {hp ? (
                  <span class="combat-hp" data-state={hp.state}>
                    {hp.fill === null ? null : (
                      <span class="combat-hp-bar" aria-hidden="true">
                        <span class="combat-hp-fill" style={{ width: `${hp.fill * 100}%` }} />
                      </span>
                    )}
                    <span class="combat-hp-word">
                      {hp.numbers === null ? (
                        hp.word
                      ) : (
                        <>
                          <span class="combat-hp-state">{hp.word} · </span>
                          {hp.numbers}
                        </>
                      )}
                    </span>
                  </span>
                ) : null}
                {badges.length === 0 ? null : (
                  <ul class="combat-conditions">
                    {badges.map((badge) => (
                      <li key={badge.name} class="combat-condition">
                        <span aria-hidden="true">{badge.code}</span>
                        <span class="visually-hidden">{badge.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </span>
              {entry.initiative === null ? null : (
                <span class="combat-initiative">
                  <span class="visually-hidden">{INITIATIVE_LABEL} </span>
                  {entry.initiative}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
