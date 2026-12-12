type Props = { fog: boolean; onToggle(): void };

/** The fog of the map as a switch: the knob sits to the right, with a tick, when the fog is on. */
export function FogSwitch({ fog, onToggle }: Props) {
  return (
    <button type="button" class="fog-switch" role="switch" aria-checked={fog} onClick={onToggle}>
      <span class="fog-track" aria-hidden="true">
        <span class="fog-knob">{fog ? '✓' : ''}</span>
      </span>
      Niebla
    </button>
  );
}
