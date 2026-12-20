import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createEffectSettings } from '../../../src/application/effects/effectSettings';
import { CUES } from '../../../src/application/effects/SoundPlayer';
import type { Services } from '../../../src/application/services';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SoundSettings } from '../../../src/ui/table/SoundSettings';
import { createFakeSound, noStorage } from '../../fakes/fakeSound';

let sound = createFakeSound();
let settings = createEffectSettings(noStorage);

const mount = () =>
  render(
    <ServicesProvider services={{ sound, effectSettings: settings } as unknown as Services}>
      <SoundSettings />
      <button type="button">Fuera</button>
    </ServicesProvider>,
  );

const button = () => screen.getByRole('button', { name: /^Sonido:/ });
const panel = () => screen.getByRole('region', { name: 'Sonido de los combates' });
const open = () => fireEvent.click(button());

beforeEach(() => {
  sound = createFakeSound();
  settings = createEffectSettings(noStorage);
});

afterEach(cleanup);

describe('the button', () => {
  test('says the state in words: the volume', () => {
    mount();
    expect(button().textContent).toBe('Sonido: 60 %');
  });

  test('says it is muted', () => {
    settings.update({ muted: true });
    mount();
    expect(button().textContent).toBe('Sonido: silenciado');
  });

  test('is closed at first, and says what it opens', () => {
    mount();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().getAttribute('aria-controls')).toBe('sound-panel');
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('opens and closes the panel', () => {
    mount();
    open();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(panel().id).toBe('sound-panel');
    open();
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('follows a change made somewhere else', () => {
    mount();
    act(() => settings.update({ volume: 0.35 }));
    expect(button().textContent).toBe('Sonido: 35 %');
  });

  test('draws a speaker, crossed out when it is muted, and hides it from a screen reader', () => {
    mount();
    const art = () => button().querySelector('svg');
    expect(art()?.getAttribute('aria-hidden')).toBe('true');
    expect(art()?.innerHTML).not.toContain('M17 9l5 6M22 9l-5 6');
    act(() => settings.update({ muted: true }));
    expect(art()?.innerHTML).toContain('M17 9l5 6M22 9l-5 6');
  });
});

describe('the panel', () => {
  test('takes the focus when it opens', () => {
    mount();
    open();
    expect(document.activeElement).toBe(
      within(panel()).getByRole('checkbox', { name: 'Silenciar' }),
    );
  });

  test('closes with Escape and gives the focus back to its button', () => {
    mount();
    open();
    fireEvent.keyDown(within(panel()).getByRole('slider'), { key: 'Escape' });
    expect(screen.queryByRole('region')).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  test('other keys leave it open', () => {
    mount();
    open();
    fireEvent.keyDown(within(panel()).getByRole('slider'), { key: 'a' });
    expect(screen.queryByRole('region')).not.toBeNull();
  });

  test('closes with its own button, and gives the focus back', () => {
    mount();
    open();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Listo' }));
    expect(screen.queryByRole('region')).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  test('closes when the person presses anywhere else, but not inside it', () => {
    mount();
    open();
    fireEvent.pointerDown(within(panel()).getByText('Probar'));
    expect(screen.queryByRole('region')).not.toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Fuera' }));
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('stops listening outside when it closes', () => {
    mount();
    open();
    open();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Fuera' }));
    open();
    expect(screen.queryByRole('region')).not.toBeNull();
  });
});

describe('the choices', () => {
  test('muting is saved and said', () => {
    mount();
    open();
    const mute = within(panel()).getByRole('checkbox', { name: 'Silenciar' }) as HTMLInputElement;
    expect(mute.checked).toBe(false);
    fireEvent.click(mute);
    expect(settings.get().muted).toBe(true);
    expect(mute.checked).toBe(true);
    expect(button().textContent).toBe('Sonido: silenciado');
    fireEvent.click(mute);
    expect(settings.get().muted).toBe(false);
  });

  test('the slider shows the volume, with its words, and changes it by steps of five with the keyboard', () => {
    mount();
    open();
    const slider = within(panel()).getByRole('slider', { name: /^Volumen/ }) as HTMLInputElement;
    expect(slider.value).toBe('60');
    expect(slider.min).toBe('0');
    expect(slider.max).toBe('100');
    expect(slider.step).toBe('5');
    expect(slider.getAttribute('aria-valuetext')).toBe('60 %');
    fireEvent.input(slider, { target: { value: '25' } });
    expect(settings.get().volume).toBe(0.25);
    expect(slider.getAttribute('aria-valuetext')).toBe('25 %');
    expect(within(panel()).getByText('25 %')).not.toBeNull();
    expect(button().textContent).toBe('Sonido: 25 %');
  });

  test('the volume at the ends', () => {
    mount();
    open();
    const slider = within(panel()).getByRole('slider');
    fireEvent.input(slider, { target: { value: '0' } });
    expect(settings.get().volume).toBe(0);
    fireEvent.input(slider, { target: { value: '100' } });
    expect(settings.get().volume).toBe(1);
  });

  test('the calm effects are saved, and explained for a screen reader', () => {
    mount();
    open();
    const calm = within(panel()).getByRole('checkbox', {
      name: 'Efectos tranquilos',
    }) as HTMLInputElement;
    expect(calm.checked).toBe(false);
    const hint = document.getElementById(calm.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toContain('sin destellos');
    expect(hint?.textContent).toContain('pide menos movimiento');
    fireEvent.click(calm);
    expect(settings.get().calm).toBe(true);
    fireEvent.click(calm);
    expect(settings.get().calm).toBe(false);
  });

  test('what was saved is what shows when it opens', () => {
    settings.update({ muted: true, calm: true, volume: 0.9 });
    mount();
    open();
    const inside = within(panel());
    expect((inside.getByRole('checkbox', { name: 'Silenciar' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(
      (inside.getByRole('checkbox', { name: 'Efectos tranquilos' }) as HTMLInputElement).checked,
    ).toBe(true);
    expect((inside.getByRole('slider') as HTMLInputElement).value).toBe('90');
  });
});

describe('trying the sounds', () => {
  test('there is a button for each sound, with its name', () => {
    mount();
    open();
    const names = within(panel()).getByRole('group', { name: 'Probar' }).querySelectorAll('button');
    expect(Array.from(names, (each) => each.textContent)).toStrictEqual([
      'Arco',
      'Arma arrojada',
      'Magia',
      'Filo',
      'Golpe',
      'Fallo',
      'Crítico',
      'Pifia',
      'Fuego',
      'Escudo',
      'Curación',
      'Caída',
    ]);
    expect(names).toHaveLength(CUES.length);
  });

  test('plays the one that is pressed, at the volume of the person, after waking the audio', async () => {
    settings.update({ volume: 0.4 });
    mount();
    open();
    await act(async () => {
      fireEvent.click(within(panel()).getByRole('button', { name: 'Golpe' }));
    });
    expect(sound.unlocks).toBe(1);
    expect(sound.played).toStrictEqual([{ cue: 'blow', gain: 0.4, delayMs: 0 }]);
  });

  test.each([
    ['Arco', 'bow'],
    ['Arma arrojada', 'whistle'],
    ['Magia', 'magic'],
    ['Filo', 'blade'],
    ['Golpe', 'blow'],
    ['Fallo', 'miss'],
    ['Crítico', 'crit'],
    ['Pifia', 'fumble'],
    ['Fuego', 'fire'],
    ['Escudo', 'shield'],
    ['Curación', 'heal'],
    ['Caída', 'fall'],
  ])('%s plays %s', async (name, cue) => {
    mount();
    open();
    await act(async () => {
      fireEvent.click(within(panel()).getByRole('button', { name }));
    });
    expect(sound.played.map((each) => each.cue)).toStrictEqual([cue]);
  });

  test('waits for the audio to be awake before it plays', async () => {
    let wake: () => void = () => {};
    sound.unlock = () =>
      new Promise<void>((resolve) => {
        wake = resolve;
      });
    mount();
    open();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Arco' }));
    expect(sound.played).toStrictEqual([]);
    await act(async () => wake());
    expect(sound.played).toHaveLength(1);
  });

  test('cannot be pressed while muted, and says why', () => {
    settings.update({ muted: true });
    mount();
    open();
    for (const each of within(panel())
      .getByRole('group', { name: 'Probar' })
      .querySelectorAll('button')) {
      expect((each as HTMLButtonElement).disabled).toBe(true);
    }
    expect(within(panel()).getByText('Quita el silencio para oírlos.')).not.toBeNull();
  });

  test('says nothing of it when it is not muted', () => {
    mount();
    open();
    expect(within(panel()).queryByText('Quita el silencio para oírlos.')).toBeNull();
  });
});
