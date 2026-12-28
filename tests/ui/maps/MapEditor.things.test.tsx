import { fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  button,
  canvasOf,
  cell,
  choices,
  choose,
  chosen,
  drag,
  field,
  heard,
  inspector,
  monsters,
  onTheEditor,
  openEditor,
  option,
  search,
  stored,
  summary,
  tap,
} from './mapEditorHarness';

onTheEditor();

describe('zones', () => {
  test('dragging with the zone tool paints one zone and opens it in the inspector', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    drag(canvas, cell(1, 1), cell(3, 1));
    expect(summary()).toContain('1 zona');
    expect(stored().zones).toStrictEqual([
      {
        id: expect.any(String),
        kind: 'trap',
        name: 'Trampa 1',
        dc: null,
        skillId: null,
        cells: [9, 10, 11],
      },
    ]);
    expect(heard()).toBe('Zona nueva: escribe su nombre.');
    expect(screen.getByRole('heading', { level: 2, name: 'Zona' })).toBeTruthy();
    expect(field('Nombre').value).toBe('Trampa 1');
    expect(document.activeElement).toBe(field('Nombre'));
    expect(field('Nombre').selectionStart).toBe(0);
    expect(field('Nombre').selectionEnd).toBe('Trampa 1'.length);
    expect(button('Zona').getAttribute('aria-pressed')).toBe('true');
    expect(inspector().getAttribute('data-empty')).toBeNull();
  });

  test('a second stroke adds to the selected zone; Zona nueva starts another', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    expect(screen.getByText(/Arrastra para pintar casillas/)).toBeTruthy();
    drag(canvas, cell(0, 0), cell(1, 0));
    expect(screen.getByText(/Se pinta sobre «Trampa 1»/)).toBeTruthy();
    (document.activeElement as HTMLElement).blur();
    drag(canvas, cell(0, 2), cell(1, 2));
    expect(heard()).toBe('Casilla añadida a «Trampa 1».');
    expect(document.activeElement).not.toBe(field('Nombre'));
    expect(stored().zones).toHaveLength(1);
    expect(stored().zones[0].cells).toEqual([0, 1, 16, 17]);
    fireEvent.click(button('Secreto'.length ? /Secreto/ : 'x'));
    fireEvent.click(button('Zona nueva'));
    expect(screen.getByText(/Arrastra para pintar casillas/)).toBeTruthy();
    drag(canvas, cell(5, 5), cell(5, 5));
    expect(heard()).toBe('Zona nueva: escribe su nombre.');
    expect(document.activeElement).toBe(field('Nombre'));
    expect(stored().zones.map((z: { name: string; kind: string }) => [z.name, z.kind])).toEqual([
      ['Trampa 1', 'trap'],
      ['Secreto 1', 'secret'],
    ]);
  });

  test('Quitar casillas takes cells from the selected zone and the last one deletes it', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    drag(canvas, cell(0, 0), cell(1, 0));
    fireEvent.click(button('Quitar casillas'));
    expect(button('Quitar casillas').getAttribute('aria-pressed')).toBe('true');
    tap(canvas, 1, 0);
    expect(stored().zones[0].cells).toEqual([0]);
    tap(canvas, 0, 0);
    expect(summary()).not.toContain('zona');
    expect(heard()).toBe('Se ha borrado la zona «Trampa 1»: se quedó sin casillas.');
    expect(inspector().getAttribute('data-empty')).toBe('true');
  });

  test('the inspector edits the kind, name, check and passive skill of the zone from the profile', async () => {
    const { compendium } = await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Zona'));
    tap(canvas, 2, 2);
    await waitFor(() => expect(compendium.calls).toContain('skills'));
    fireEvent.change(field('Tipo'), { target: { value: 'secret' } });
    fireEvent.change(field('Nombre'), { target: { value: 'Puerta falsa' } });
    fireEvent.change(field(/^CD/), { target: { value: '15' } });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Percepción' })).toBeTruthy());
    fireEvent.change(field('Habilidad pasiva'), { target: { value: 'perception' } });
    expect(stored().zones[0]).toMatchObject({
      kind: 'secret',
      name: 'Puerta falsa',
      dc: 15,
      skillId: 'perception',
    });
    fireEvent.change(field('Habilidad pasiva'), { target: { value: '' } });
    fireEvent.change(field(/^CD/), { target: { value: '' } });
    expect(stored().zones[0]).toMatchObject({ dc: null, skillId: null });
  });

  describe('the clue of a zone', () => {
    const select = async (kind: string) => {
      const { compendium } = await openEditor();
      const canvas = await canvasOf();
      fireEvent.click(button('Zona'));
      tap(canvas, 2, 2);
      await waitFor(() => expect(compendium.calls).toContain('skills'));
      fireEvent.change(field('Tipo'), { target: { value: kind } });
    };
    const say = (words: string) =>
      fireEvent.change(field(/^Palabras/), { target: { value: words } });

    test('is written with the words, and the sense and distance the person chose, beside the difficulty', async () => {
      await select('secret');
      expect(stored().zones[0]).not.toHaveProperty('clue');
      expect(screen.getByText(/Hay que ver el sitio/)).toBeTruthy();
      expect(screen.getByText(/hasta 2 casillas de la zona, en línea recta \(3 m\)/)).toBeTruthy();
      say('  Un olor a humo  ');
      expect(stored().zones[0].clue).toStrictEqual({
        text: 'Un olor a humo',
        sense: 'sight',
        feet: 10,
      });
      fireEvent.click(button('Olfato'));
      fireEvent.change(field('Distancia (metros)'), { target: { value: '9' } });
      expect(stored().zones[0].clue).toStrictEqual({
        text: 'Un olor a humo',
        sense: 'smell',
        feet: 30,
      });
      expect(screen.getByText(/Se huele con luz o sin ella/)).toBeTruthy();
      expect(screen.getByText(/hasta 6 casillas/)).toBeTruthy();
      fireEvent.click(button('Oído'));
      expect(stored().zones[0].clue.sense).toBe('sound');
    });

    test('is for a trap and a secret, and goes with the zone when it becomes a trigger or an area', async () => {
      await select('secret');
      say('Un arañazo');
      fireEvent.change(field('Tipo'), { target: { value: 'trigger' } });
      expect(screen.queryByText('Pista al notarlo')).toBeNull();
      expect(stored().zones[0]).not.toHaveProperty('clue');
      fireEvent.change(field('Tipo'), { target: { value: 'trap' } });
      expect(field(/^Palabras/).value).toBe('');
    });
  });

  describe('the trap of a zone', () => {
    const select = async (kind = 'trap') => {
      const { compendium } = await openEditor();
      const canvas = await canvasOf();
      fireEvent.click(button('Zona'));
      tap(canvas, 2, 2);
      await waitFor(() => expect(compendium.calls).toContain('skills'));
      fireEvent.change(field('Tipo'), { target: { value: kind } });
    };

    test('is for a trap only, and goes with the zone when it becomes something else', async () => {
      await select('secret');
      expect(screen.queryByText('Al pisarla')).toBeNull();
      fireEvent.change(field('Tipo'), { target: { value: 'trap' } });
      fireEvent.change(field('Qué pasa'), { target: { value: 'custom' } });
      fireEvent.change(field('Tipo'), { target: { value: 'area' } });
      expect(stored().zones[0]).not.toHaveProperty('trap');
      expect(screen.queryByText('Al pisarla')).toBeNull();
    });

    test('is one of the SRD with a pick, which fills in the name, the check and what it does', async () => {
      await select();
      fireEvent.change(field('Qué pasa'), { target: { value: 'collapsing-roof' } });
      expect(stored().zones[0]).toMatchObject({
        name: 'Techo que se derrumba',
        dc: 11,
        skillId: 'perception',
        trap: {
          abilityId: 'dex',
          dc: 13,
          damage: '2d10',
          damageTypeId: 'bludgeoning',
          halfOnSuccess: true,
          conditionId: null,
          rearms: false,
        },
      });
      expect(field('Qué pasa').value).toBe('collapsing-roof');
      expect(field('Salvación').value).toBe('dex');
      expect(field('CD de la salvación').value).toBe('13');
      expect(field(/^Daño/).value).toBe('2d10');
      fireEvent.change(field('Qué pasa'), { target: { value: 'falling-net' } });
      expect(stored().zones[0].trap).toMatchObject({
        dc: 10,
        damage: null,
        conditionId: 'restrained',
      });
      expect(screen.queryByLabelText('Tipo de daño')).toBeNull();
    });

    test('is made by hand from a Dexterity save and 1d6, and every field changes what it does', async () => {
      await select();
      fireEvent.change(field('Qué pasa'), { target: { value: 'custom' } });
      expect(stored().zones[0].trap).toStrictEqual({
        abilityId: 'dex',
        dc: 12,
        damage: '1d6',
        damageTypeId: 'bludgeoning',
        halfOnSuccess: true,
        conditionId: null,
        rearms: false,
      });
      fireEvent.change(field('Salvación'), { target: { value: 'con' } });
      fireEvent.change(field('CD de la salvación'), { target: { value: '18' } });
      fireEvent.change(field(/^Daño/), { target: { value: ' 3d8 ' } });
      fireEvent.change(field('Tipo de daño'), { target: { value: 'acid' } });
      fireEvent.click(screen.getByLabelText('La mitad del daño si la supera'));
      fireEvent.change(field('Condición si falla'), { target: { value: 'poisoned' } });
      fireEvent.click(screen.getByLabelText('Se rearma sola'));
      expect(stored().zones[0].trap).toStrictEqual({
        abilityId: 'con',
        dc: 18,
        damage: '3d8',
        damageTypeId: 'acid',
        halfOnSuccess: false,
        conditionId: 'poisoned',
        rearms: true,
      });
      fireEvent.change(field('Condición si falla'), { target: { value: '' } });
      expect(stored().zones[0].trap.conditionId).toBeNull();
    });

    test('bursts as far as it is told, and only catches whoever steps on it when that is emptied', async () => {
      await select();
      const names = [...field('Qué pasa').querySelectorAll('option')].map((one) => one.textContent);
      expect(names).toContain('Red que cae (SRD)');
      expect(names).toContain('Runa que estalla');
      fireEvent.change(field('Qué pasa'), { target: { value: 'bursting-rune' } });
      expect(field(/^Estalla/).value).toBe('3');
      fireEvent.change(field('Qué pasa'), { target: { value: 'custom' } });
      expect(field(/^Estalla/).value).toBe('');
      fireEvent.change(field(/^Estalla/), { target: { value: '3' } });
      expect(stored().zones[0].trap.burstFeet).toBe(10);
      expect(field(/^Estalla/).value).toBe('3');
      fireEvent.change(field(/^Estalla/), { target: { value: '' } });
      expect(stored().zones[0].trap).not.toHaveProperty('burstFeet');
    });

    test('says so when the map would not take the damage, and keeps what it had', async () => {
      await select();
      fireEvent.change(field('Qué pasa'), { target: { value: 'custom' } });
      fireEvent.change(field(/^Daño/), { target: { value: 'mucho' } });
      expect(screen.getByRole('alert').textContent).toBe(
        'La zona no acepta eso y sigue como estaba.',
      );
      expect(stored().zones[0].trap.damage).toBe('1d6');
      fireEvent.change(field(/^Daño/), { target: { value: '2d6' } });
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});

describe('lights', () => {
  test('a tap places the chosen preset, picks it and shows it in the inspector', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    expect(button('Antorcha 6/6 m').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Brillante y tenue, en metros\./)).toBeTruthy();
    fireEvent.click(button('Linterna 9/9 m'));
    tap(canvas, 3, 2);
    expect(summary()).toContain('1 luz');
    expect(stored().lights).toStrictEqual([
      {
        id: expect.any(String),
        x: 3,
        y: 2,
        brightFeet: 30,
        dimFeet: 30,
        color: '#ffd27a',
        flicker: 'none',
        tokenId: null,
      },
    ]);
    expect(screen.getByRole('heading', { level: 2, name: 'Luz' })).toBeTruthy();
    expect(field('Luz brillante (metros)').value).toBe('9');
    expect(heard()).toBe('Se ha puesto «Linterna» en la casilla.');
  });

  test('a second tap on the same cell picks the light instead of stacking another', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    tap(canvas, 3, 2);
    fireEvent.click(button('Cerrar'));
    expect(inspector().getAttribute('data-empty')).toBe('true');
    tap(canvas, 3, 2);
    expect(stored().lights).toHaveLength(1);
    expect(heard()).toBe('Luz elegida.');
    expect(inspector().getAttribute('data-empty')).toBeNull();
  });

  test('radius, colour, flicker and the SRD values are edited in the inspector', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Luz'));
    tap(canvas, 1, 1);
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '0' } });
    fireEvent.change(field('Luz tenue (metros)'), { target: { value: '13.5' } });
    fireEvent.change(field('Color'), { target: { value: '#00ff00' } });
    fireEvent.change(field('Parpadeo'), { target: { value: 'magic' } });
    expect(stored().lights[0]).toMatchObject({
      brightFeet: 0,
      dimFeet: 45,
      color: '#00ff00',
      flicker: 'magic',
    });
    fireEvent.click(within(inspector()).getByRole('button', { name: 'Vela 1,5/1,5 m' }));
    expect(stored().lights[0]).toMatchObject({ brightFeet: 5, dimFeet: 5, flicker: 'torch' });
    fireEvent.click(field('Ocultar el dibujo de la luz'));
    expect(stored().lights[0]).toMatchObject({ hidden: true });
    fireEvent.click(field('Ocultar el dibujo de la luz'));
    expect(stored().lights[0]).toMatchObject({ hidden: false });
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '-1.5' } });
    expect(screen.getByText('Un múltiplo de 1,5 m de 0 a 300 m.')).toBeTruthy();
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '2' } });
    expect(screen.getByText('Un múltiplo de 1,5 m de 0 a 300 m.')).toBeTruthy();
    fireEvent.change(field('Luz brillante (metros)'), { target: { value: '301.5' } });
    expect(screen.getByText('Un múltiplo de 1,5 m de 0 a 300 m.')).toBeTruthy();
    expect(stored().lights[0].brightFeet).toBe(5);
    expect(field('Luz brillante (metros)').getAttribute('aria-invalid')).toBe('true');
  });
});

describe('tokens', () => {
  const generic = (name: string) => {
    fireEvent.click(button('Ficha'));
    fireEvent.input(field('Nombre de la ficha'), { target: { value: name } });
  };

  test('a generic token takes the name, size and side chosen and is picked once placed', async () => {
    await openEditor();
    const canvas = await canvasOf();
    generic('Guardia');
    expect(
      screen.getByText('Se pondrá «Guardia», mediano, en la casilla que toques.'),
    ).toBeTruthy();
    fireEvent.change(field('Tamaño de la ficha nueva'), { target: { value: 'large' } });
    fireEvent.change(field('Bando de la ficha nueva'), { target: { value: 'neutral' } });
    fireEvent.click(screen.getByLabelText('Ficha nueva oculta para el grupo'));
    tap(canvas, 2, 2);
    expect(summary()).toContain('1 ficha');
    expect(stored().tokens).toStrictEqual([
      {
        id: expect.any(String),
        x: 2,
        y: 2,
        size: 2,
        category: 'large',
        label: 'Guardia',
        kind: 'npc',
        side: 'neutral',
        hidden: true,
        monsterId: null,
        ownerId: null,
      },
    ]);
    expect(heard()).toBe('Se ha puesto «Guardia», grande, en la casilla.');
    expect(screen.getByRole('heading', { level: 2, name: 'Ficha' })).toBeTruthy();
  });

  test('a token that does not fit says why, off the map and on another token', async () => {
    await openEditor();
    const canvas = await canvasOf();
    generic('Ogro');
    fireEvent.change(field('Tamaño de la ficha nueva'), { target: { value: 'large' } });
    tap(canvas, 7, 5);
    expect(heard()).toBe('Ahí no cabe: se sale del plano.');
    expect(summary()).not.toContain('ficha');
    tap(canvas, 6, 4);
    expect(summary()).toContain('1 ficha');
    tap(canvas, 5, 3);
    expect(heard()).toBe('Ahí no cabe: ya hay otra ficha.');
    expect(stored().tokens).toHaveLength(1);
  });

  test('picking a monster takes its name and size; the list is searchable', async () => {
    await openEditor();
    const canvas = await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.click(button('Del bestiario'));
    const box = await search();
    fireEvent.focus(box);
    expect(monsters()).toHaveLength(5);
    fireEvent.input(box, { target: { value: 'DRAGON' } });
    expect(monsters().map((o) => o.textContent)).toHaveLength(1);
    fireEvent.click(option(/Dragón rojo adulto/));
    expect((box as HTMLInputElement).value).toBe('Dragón rojo adulto');
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(option(/Dragón rojo adulto/).getAttribute('aria-selected')).toBe('true');
    expect(field('Tamaño de la ficha nueva').value).toBe('huge');
    tap(canvas, 1, 1);
    expect(stored().tokens[0]).toMatchObject({
      label: 'Dragón rojo adulto',
      size: 3,
      kind: 'monster',
      side: 'foe',
    });
  });

  test('a monster is picked from the keyboard', async () => {
    await openEditor();
    await canvasOf();
    fireEvent.click(button('Ficha'));
    fireEvent.click(button('Del bestiario'));
    const box = await search();
    fireEvent.input(box, { target: { value: 'gob' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(field('Tamaño de la ficha nueva').value).toBe('small');
    expect(screen.getByText(/Se pondrá «Goblin»/)).toBeTruthy();
  });

  test('a bestiary that does not load can be tried again', async () => {
    const { compendium } = await openEditor();
    await canvasOf();
    compendium.failNext('monsters');
    fireEvent.click(button('Ficha'));
    fireEvent.click(button('Del bestiario'));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Los cuervos mensajeros no llegan/,
    );
    fireEvent.click(button('Reintentar'));
    await search();
  });

  test('the inspector renames, changes side and size, and hides', async () => {
    await openEditor();
    const canvas = await canvasOf();
    generic('Guardia');
    tap(canvas, 7, 5);
    fireEvent.change(field('Nombre'), { target: { value: 'Capitán' } });
    choose('Bando', 'Escenario');
    fireEvent.click(within(inspector()).getByLabelText('Oculta para el grupo'));
    expect(stored().tokens[0]).toMatchObject({ label: 'Capitán', side: 'ambient', hidden: true });
    expect(within(choices('Bando')).queryByRole('button', { name: 'Del grupo' })).toBeNull();
    choose('Tamaño', /^Grande/);
    expect(screen.getByText('Ahí no cabe: se sale del plano.')).toBeTruthy();
    expect(stored().tokens[0].size).toBe(1);
    choose('Bando', 'Hostil');
    expect(screen.queryByText('Ahí no cabe: se sale del plano.')).toBeNull();
    fireEvent.change(field('Nombre'), { target: { value: '' } });
    expect(screen.getByText('No puede quedarse vacío.')).toBeTruthy();
    expect(stored().tokens[0].label).toBe('Capitán');
  });
});

describe('a token of the party that came with the map', () => {
  test('can be selected and edited, and keeps the party as a side to choose', async () => {
    await openEditor({
      map: {
        ...blankMap(8, 6),
        tokens: [
          {
            id: 'p1',
            x: 0,
            y: 0,
            size: 1,
            category: 'medium',
            label: 'Aldara',
            kind: 'player',
            side: 'party',
            hidden: false,
            monsterId: null,
            ownerId: null,
          },
        ],
      },
    });
    const canvas = await canvasOf();
    fireEvent.click(button('Elegir'));
    tap(canvas, 0, 0);
    expect(chosen('Bando')).toBe('Del grupo');
    choose('Bando', 'Neutral');
    expect(stored().tokens[0].side).toBe('neutral');
    expect(within(choices('Bando')).queryByRole('button', { name: 'Del grupo' })).toBeNull();
    choose('Bando', 'Neutral');
    expect(stored().tokens[0].side).toBe('neutral');
  });
});
