import { useRoute } from 'preact-iso';
import { SignedIn } from './SignedIn';
import { LoadedCharacter } from './sheet/LoadedCharacter';
import { SheetView } from './sheet/SheetView';

const TITLE = 'Personaje';

export function CharacterSheetPage() {
  const { id } = useRoute().params as { id: string };
  return (
    <SignedIn title={TITLE} purpose="abrir tu personaje">
      {() => (
        <LoadedCharacter id={id} title={TITLE}>
          {(opened) => <SheetView {...opened} />}
        </LoadedCharacter>
      )}
    </SignedIn>
  );
}
