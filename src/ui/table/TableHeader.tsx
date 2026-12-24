import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import type { BarPlace } from '../../application/campaign/play/sceneBar';
import { SANDBOX_LABEL, summaryTitle } from '../../application/campaign/summary';
import { withBase } from '../../application/navigation/paths';
import {
  FORCE_NEXT_BODY,
  FORCE_NEXT_CANCEL,
  FORCE_NEXT_LABEL,
  FORCE_NEXT_TITLE,
  HELP_TITLE,
  type HeaderItem,
  NEXT_SCENE_LABEL,
  SCENES_LABEL,
  tableHeaderModel,
} from '../../application/table/tableHeaderModel';
import type { GmMode } from '../../domain/campaign/tableSettings';
import { PageHeader } from '../layout/PageHeader';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import { DayControl } from './DayControl';
import { EndAdventure } from './EndAdventure';
import { HeaderMenu, type MenuHandle } from './HeaderMenu';
import { ScenePicker } from './ScenePicker';
import { SessionControl } from './SessionControl';
import { SoundSettings } from './SoundSettings';
import { type SceneDirector, useSceneDirector } from './useSceneDirector';
import './tableHeader.css';

const FALLBACK_TITLE = 'Mesa';

type Props = {
  /** Null for the quick game, which has nothing to manage: its settings are the table's own. */
  campaignId: string | null;
  campaignRole: CampaignRole | null;
  gmMode: GmMode | null;
  /** The boards of the table, to know which map it is on: needed wherever the person directs scenes. */
  boards?: readonly BoardSummary[];
  /** The table went to this board with the group. */
  onArrived?(boardId: string): void;
  /** What the person may do about the table, beside its menu. */
  children?: ComponentChildren;
};

type ViewProps = Omit<Props, 'boards' | 'onArrived'> & { director: SceneDirector | null };

/**
 * The one header of the table: the title of the game, and what its person may do from here. Whoever holds the
 * game master's role (a person, or a person with the AI as copilot) also reads the scene the group is in and can
 * take it to the next; the rest never sees a scene. With the AI as game master nobody reads scenes at all.
 */
export function TableHeader(props: Props) {
  const { boards, onArrived, ...rest } = props;
  const model = tableHeaderModel({
    role: props.campaignRole,
    gmMode: props.gmMode,
    quick: props.campaignId === null,
  });
  return model.scenes || model.help ? (
    <Directed {...props} />
  ) : (
    <HeaderView {...rest} director={null} />
  );
}

function Directed({ boards, onArrived, ...rest }: Props) {
  const director = useSceneDirector({
    campaignId: rest.campaignId as string,
    gmMode: rest.gmMode,
    boards: boards as readonly BoardSummary[],
    onArrived: onArrived as (boardId: string) => void,
  });
  return <HeaderView {...rest} director={director} />;
}

function HeaderView({ campaignId, campaignRole, gmMode, director, children }: ViewProps) {
  const { campaigns } = useServices();
  const { state } = useLoad(
    async () => (campaignId === null ? null : await campaigns.listMine()),
    [campaigns, campaignId],
  );
  const listed = state.status === 'ready' && state.data?.ok ? state.data.value : [];
  const found = listed.find((summary) => summary.id === campaignId);
  const title = campaignId === null ? SANDBOX_LABEL : found ? summaryTitle(found) : FALLBACK_TITLE;
  const model = tableHeaderModel({ role: campaignRole, gmMode, quick: campaignId === null });
  const [listing, setListing] = useState(false);
  const [forcing, setForcing] = useState(false);
  const id = campaignId as string;

  const entries = (menu: MenuHandle): Record<HeaderItem, ComponentChildren> => ({
    scenes:
      menu.open && director ? (
        <li key="None">
          <button
            type="button"
            class="button button-quiet"
            aria-haspopup="dialog"
            onClick={() => {
              menu.close(false);
              setListing(true);
            }}
          >
            {SCENES_LABEL}
          </button>
          {director.bar.encounters.map((encounter) => (
            <button
              key={encounter.id}
              type="button"
              class="button button-quiet"
              disabled={director.pending}
              onClick={() => void director.prepare(director.bar.at as BarPlace, encounter.id)}
            >
              Preparar el encuentro
              <span class={director.bar.encounters.length > 1 ? undefined : 'visually-hidden'}>
                : {encounter.title}
              </span>
            </button>
          ))}
        </li>
      ) : null,
    day: (
      <li key="day">
        <DayControl campaignId={id} isGm={campaignRole === 'gm'} actions={menu.open} />
      </li>
    ),
    session: (
      <li key="session">
        <SessionControl
          campaignId={id}
          isGm={campaignRole === 'gm'}
          aiRuns={gmMode === 'ia'}
          actions={menu.open}
        />
      </li>
    ),
    ending: (
      <li key="ending">
        <EndAdventure campaignId={id} actions={menu.open} onEnded={() => menu.close()} />
      </li>
    ),
    sound: menu.open ? (
      <li key="sound">
        <SoundSettings />
      </li>
    ) : null,
    manage: menu.open ? (
      <li key="manage">
        <a class="button button-quiet" href={withBase(`/campanas/${id}`)}>
          Gestionar la partida
        </a>
      </li>
    ) : null,
  });

  const force = async (director: SceneDirector) => {
    setForcing(false);
    await (director.goNext as () => Promise<void>)();
  };

  return (
    <>
      <div class="table-header">
        <PageHeader title={title} />
        {model.scenes && director ? (
          <p class="table-scene">
            <span class="table-scene-number">
              Escena {director.bar.number} de {director.bar.total}
            </span>
            <span class="table-scene-name">{director.bar.title}</span>
            {director.bar.here || director.bar.group === null ? null : (
              <span class="table-scene-group">El grupo está en: {director.bar.group}</span>
            )}
          </p>
        ) : null}
        <div class="table-header-actions">
          {model.scenes && director?.goNext ? (
            <button
              type="button"
              class="button"
              disabled={director.pending}
              onClick={() => void (director.goNext as () => Promise<void>)()}
            >
              {NEXT_SCENE_LABEL}
            </button>
          ) : null}
          {children}
          {model.menu === null ? null : (
            <HeaderMenu label={model.menu}>
              {(menu) => (
                <>
                  {model.items.map((item) => entries(menu)[item])}
                  {model.help && menu.open && director?.started && director.goNext ? (
                    <li class="table-menu-help">
                      <p class="table-menu-title">{HELP_TITLE}</p>
                      <button
                        type="button"
                        class="button button-quiet"
                        aria-haspopup="dialog"
                        onClick={() => setForcing(true)}
                      >
                        {FORCE_NEXT_LABEL}
                      </button>
                    </li>
                  ) : null}
                  {listing ? (
                    <li class="table-menu-surface">
                      <ScenePicker
                        campaignId={id}
                        scenes={(director as SceneDirector).scenes}
                        busy={(director as SceneDirector).pending}
                        onGo={(scene, place) => {
                          setListing(false);
                          void (director as SceneDirector).goTo(scene, place);
                        }}
                        onClose={() => {
                          setListing(false);
                          menu.focusButton();
                        }}
                      />
                    </li>
                  ) : null}
                  {forcing ? (
                    <li class="table-menu-surface">
                      <ConfirmDialog
                        id="force-next-scene"
                        title={FORCE_NEXT_TITLE}
                        body={FORCE_NEXT_BODY}
                        confirmLabel={FORCE_NEXT_LABEL}
                        cancelLabel={FORCE_NEXT_CANCEL}
                        busy={(director as SceneDirector).pending}
                        error={null}
                        onConfirm={() => void force(director as SceneDirector)}
                        onCancel={() => setForcing(false)}
                      />
                    </li>
                  ) : null}
                </>
              )}
            </HeaderMenu>
          )}
        </div>
      </div>
      {director ? (
        <p class="form-note table-header-message" role="status">
          {director.message}
        </p>
      ) : null}
    </>
  );
}
