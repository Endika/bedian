import type { Size, View } from '../../../application/board/editor/viewport';
import { secretMenuPlace, tokenMenuPlace } from '../menuPlace';
import { SecretDoorMenu } from '../SecretDoorMenu';
import { TokenMenu } from '../TokenMenu';
import type { GmTools } from '../useGmTools';
import type { TableControl } from '../useTableControl';

type Props = {
  gm: GmTools;
  control: TableControl;
  mapWidth: number;
  seen: View;
  screen: Size;
  focusMap(): void;
};

/** The menu of a token and the choice for a secret door, beside what they are of. */
export function StageMenus({ gm, control, mapWidth, seen, screen, focusMap }: Props) {
  const { open, back, dismiss } = gm.menu;
  const { secretDoor } = control;
  return (
    <>
      {open ? (
        <TokenMenu
          menu={open}
          at={tokenMenuPlace(open, seen, screen)}
          onBack={back}
          onDismiss={dismiss}
        />
      ) : null}
      {secretDoor ? (
        <SecretDoorMenu
          at={secretMenuPlace(secretDoor, mapWidth, seen, screen)}
          onChoose={(opened) => {
            control.reveal(secretDoor, opened);
            focusMap();
          }}
          onDismiss={() => {
            control.dismissSecretDoor();
            focusMap();
          }}
        />
      ) : null}
    </>
  );
}
