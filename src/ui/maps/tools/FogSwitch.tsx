type Props = { fog: boolean; onToggle(): void };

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
