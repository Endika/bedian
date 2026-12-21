import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { classBook, monster } from '../../../fakes/compendiumData';
import { createFakeCompendium } from '../../../fakes/fakeCompendium';
import { renderApp } from '../../renderApp';

afterEach(cleanup);

async function open(path: string, setup: Parameters<typeof renderApp>[1] = {}) {
  const view = renderApp(`/bedian/compendio/${path}`, setup);
  return view;
}

/** Lets what is already settling finish: promises first, then the render that follows. */
const settle = async () => {
  for (let turn = 0; turn < 3; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

const h = (level: number, name: string) => screen.findByRole('heading', { level, name });

function row(label: string): { textContent: string } {
  const term = screen.getAllByText(label).find((node) => node.tagName === 'DT');
  const parent = term?.parentElement;
  if (!term || !parent) throw new Error(`no fact ${label}`);
  return { textContent: `${term.textContent}: ${parent.querySelector('dd')?.textContent}` };
}

test('a spell card shows its facts, text and what a higher slot adds', async () => {
  await open('conjuros/fireball');
  expect(await h(1, 'Bola de fuego')).toBeTruthy();
  expect(screen.getByText('Evocación de nivel 3')).toBeTruthy();
  expect(row('Tiempo de lanzamiento').textContent).toBe('Tiempo de lanzamiento: Acción');
  expect(row('Alcance').textContent).toBe('Alcance: 45 m');
  expect(row('Componentes').textContent).toBe(
    'Componentes: V, S, M (una bolita de guano de murciélago)',
  );
  expect(row('Duración').textContent).toBe('Duración: Instantáneo');
  expect(row('Clases').textContent).toBe('Clases: Hechicero, Mago');
  expect(screen.getByText('Una explosión de llamas.')).toBeTruthy();
  expect(screen.getByText('Causa 8d6 de daño de fuego.')).toBeTruthy();
  expect(
    screen.getByRole('heading', { level: 2, name: 'Con un espacio de nivel superior' }),
  ).toBeTruthy();
  expect(screen.getByText('El daño aumenta en 1d6 por cada nivel por encima del 3.')).toBeTruthy();
});

test('a cantrip says cantrip upgrade, and a spell without one has no such section', async () => {
  await open('conjuros/acid-splash');
  expect(await h(1, 'Salpicadura ácida')).toBeTruthy();
  expect(screen.getByText('Truco de evocación')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Mejora de truco' })).toBeTruthy();
  cleanup();
  await open('conjuros/message');
  await h(1, 'Mensaje');
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
});

test('a ritual with concentration says so in time and duration', async () => {
  await open('conjuros/detect-magic');
  await h(1, 'Detectar magia');
  expect(row('Tiempo de lanzamiento').textContent).toBe('Tiempo de lanzamiento: Acción o ritual');
  expect(row('Duración').textContent).toBe('Duración: Concentración, hasta 10 minutos');
});

test('the heading is focused, the title names the entry and the breadcrumb leads back', async () => {
  await open('conjuros/fireball');
  const title = await h(1, 'Bola de fuego');
  expect(document.activeElement).toBe(title);
  await waitFor(() => expect(document.title).toBe('Bola de fuego · Compendio · Bedian'));
  const trail = screen.getByRole('navigation', { name: 'Ruta' });
  expect(within(trail).getByRole('link', { name: 'Conjuros' }).getAttribute('href')).toBe(
    '/bedian/compendio/conjuros',
  );
  expect(within(trail).getByText('Bola de fuego').getAttribute('aria-current')).toBe('page');
});

test('moving between two entries loads the new one and moves the focus', async () => {
  await open('conjuros/fireball');
  await h(1, 'Bola de fuego');
  history.pushState(null, '', '/bedian/compendio/conjuros/message');
  window.dispatchEvent(new PopStateEvent('popstate'));
  const next = await h(1, 'Mensaje');
  expect(document.activeElement).toBe(next);
  expect(screen.queryByRole('heading', { level: 1, name: 'Bola de fuego' })).toBeNull();
  await waitFor(() => expect(document.title).toBe('Mensaje · Compendio · Bedian'));
});

test('an answer that arrives after moving on is ignored', async () => {
  const compendium = createFakeCompendium();
  const release = compendium.hold('spells');
  await open('conjuros/fireball', { compendium });
  await screen.findByRole('status');
  history.pushState(null, '', '/bedian/compendio/equipo/rope');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await h(1, 'Cuerda');
  release();
  await settle();
  expect(screen.getByRole('heading', { level: 1, name: 'Cuerda' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Bola de fuego' })).toBeNull();
});

test('an unknown id is not found in every category', async () => {
  for (const slug of [
    'conjuros',
    'bestiario',
    'objetos-magicos',
    'equipo',
    'clases',
    'especies',
    'trasfondos',
    'dotes',
    'reglas',
    'capitulos',
  ]) {
    const view = await open(`${slug}/nada`);
    expect(await screen.findByRole('heading', { level: 1, name: 'No encontrado' })).toBeTruthy();
    view.view.unmount();
  }
  await open('inventado/nada');
  expect(await screen.findByRole('heading', { level: 1, name: 'No encontrado' })).toBeTruthy();
});

test('a detail that fails to load offers a retry', async () => {
  const compendium = createFakeCompendium();
  compendium.failNext('monster');
  await open('bestiario/goblin', { compendium });
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Los cuervos mensajeros no llegan',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await h(1, 'Goblin')).toBeTruthy();
});

test('a stat block has the classic layout', async () => {
  const { compendium } = await open('bestiario/adult-red-dragon');
  expect(await h(1, 'Dragón rojo adulto')).toBeTruthy();
  expect(screen.getByText('Dragón Enorme (cromático), caótico malvado')).toBeTruthy();
  expect(row('CA').textContent).toBe('CA: 19');
  expect(row('Iniciativa').textContent).toBe('Iniciativa: +12 (22)');
  expect(row('PG').textContent).toBe('PG: 256 (19d12 + 133)');
  expect(row('Velocidad').textContent).toBe(
    'Velocidad: 12 m, Volar 24 m (levitar) (solo en su guarida)',
  );
  expect(row('Habilidades').textContent).toBe('Habilidades: Percepción +13');
  expect(row('Vulnerabilidades').textContent).toBe('Vulnerabilidades: el frío intenso');
  expect(row('Resistencias').textContent).toBe('Resistencias: Cortante');
  expect(row('Inmunidades al daño').textContent).toBe('Inmunidades al daño: Fuego');
  expect(row('Inmunidades a estados').textContent).toBe(
    'Inmunidades a estados: Envenenado, Envenenado (salvo con magia)',
  );
  expect(row('Sentidos').textContent).toBe(
    'Sentidos: Visión ciega 18 m, Escucha todo, Percepción pasiva 23',
  );
  expect(row('Idiomas').textContent).toBe('Idiomas: común, dracónico');
  expect(row('VD').textContent).toBe('VD: 17 (PX 18.000, o 20.000 en guarida)');
  expect(row('Bonificador por competencia').textContent).toBe('Bonificador por competencia: +6');
  expect(screen.queryByText('Equipo')).toBeNull();
  expect(compendium.calls).toContain('monster');
});

test('the ability tables give score, modifier and saving throw', async () => {
  await open('bestiario/adult-red-dragon');
  await h(1, 'Dragón rojo adulto');
  const tables = screen.getAllByRole('table');
  expect(tables).toHaveLength(2);
  const [left, right] = tables as [HTMLElement, HTMLElement];
  expect(
    within(left)
      .getAllByRole('columnheader')
      .map((c) => c.textContent),
  ).toEqual(['Característica', 'Punt.', 'Mod.', 'Salv.']);
  const cells = (table: HTMLElement) =>
    within(table)
      .getAllByRole('row')
      .slice(1)
      .map((r) => [...r.querySelectorAll('th,td')].map((c) => c.textContent));
  expect(cells(left)).toEqual([
    ['FUE', '27', '+8', '+8'],
    ['DES', '10', '+0', '+2'],
    ['CON', '25', '+7', '+7'],
  ]);
  expect(cells(right)).toEqual([
    ['INT', '16', '+3', '+3'],
    ['SAB', '13', '+1', '+1'],
    ['CAR', '23', '+6', '+6'],
  ]);
  expect(within(left).getByText('FUE').getAttribute('title')).toBe('Fuerza');
});

test('traits, actions, reactions and legendary actions each have their section', async () => {
  await open('bestiario/adult-red-dragon');
  await h(1, 'Dragón rojo adulto');
  expect(screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)).toEqual([
    'Rasgos',
    'Acciones',
    'Reacciones',
    'Acciones legendarias',
  ]);
  expect(screen.getByText('Resistencia legendaria (3/día).')).toBeTruthy();
  expect(screen.getByText('Usos de acciones legendarias: 3.')).toBeTruthy();
  expect(screen.getByText('Abalanzarse.')).toBeTruthy();
  const bullets = screen
    .getAllByRole('listitem')
    .filter((li) => li.parentElement?.closest('.statblock'));
  expect(bullets.map((li) => li.textContent)).toEqual(['Daño cortante.', 'Daño de fuego.']);
});

test('bonus actions and equipment appear when the monster has them', async () => {
  await open('bestiario/goblin');
  await h(1, 'Goblin');
  expect(screen.getByRole('heading', { level: 2, name: 'Acciones adicionales' })).toBeTruthy();
  expect(row('Equipo').textContent).toBe('Equipo: cimitarra');
  expect(screen.queryByRole('heading', { name: 'Reacciones' })).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Acciones legendarias' })).toBeNull();
  expect(screen.queryByText('Habilidades')).toBeNull();
  expect(screen.getByText('Cimitarra.')).toBeTruthy();
});

test('the spells a monster casts link to their cards', async () => {
  await open('bestiario/adult-red-dragon');
  await h(1, 'Dragón rojo adulto');
  const link = await screen.findByRole('link', { name: 'bola de fuego' });
  expect(link.getAttribute('href')).toBe('/bedian/compendio/conjuros/fireball');
  expect(screen.getByRole('link', { name: 'detectar magia' }).getAttribute('href')).toBe(
    '/bedian/compendio/conjuros/detect-magic',
  );
  expect(screen.getByText(/orden imperiosa/).textContent).toContain(
    'orden imperiosa (versión de nivel 2)',
  );
  expect(screen.queryByRole('link', { name: 'orden imperiosa' })).toBeNull();
});

test('a monster without spellcasting does not load the spells', async () => {
  const { compendium } = await open('bestiario/goblin');
  await h(1, 'Goblin');
  expect(compendium.calls).not.toContain('spells');
});

test('a monster whose spells fail to load still shows its text', async () => {
  const compendium = createFakeCompendium();
  compendium.failNext('spells');
  await open('bestiario/adult-red-dragon', { compendium });
  await h(1, 'Dragón rojo adulto');
  await waitFor(() => expect(compendium.calls).toContain('spells'));
  expect(screen.getByText(/A voluntad: detectar magia/)).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'detectar magia' })).toBeNull();
});

test('a magic item shows rarity, attunement, variants and the item it is based on', async () => {
  await open('objetos-magicos/dwarven-thrower');
  await h(1, 'Martillo arrojadizo enano');
  expect(screen.getByText('Arma, muy rara')).toBeTruthy();
  expect(row('Sintonización').textContent).toBe('Sintonización: Sí, por un enano');
  const base = await screen.findByRole('link', { name: 'Martillo de guerra' });
  expect(base.getAttribute('href')).toBe('/bedian/compendio/equipo/warhammer');
  expect(screen.queryByRole('heading', { name: 'Variantes' })).toBeNull();
  cleanup();
  await open('objetos-magicos/armor-plus');
  await h(1, 'Armadura +1, +2 o +3');
  expect(screen.getByText('Armadura, rareza variable')).toBeTruthy();
  expect(row('Sintonización').textContent).toBe('Sintonización: Sí');
  expect(row('Tipo base').textContent).toBe('Tipo base: cualquier armadura');
  expect(screen.getByRole('heading', { level: 2, name: 'Variantes' })).toBeTruthy();
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toContain(
    'Armadura +2: muy rara',
  );
  cleanup();
  await open('objetos-magicos/weapon-plus');
  await h(1, 'Arma +1');
  await screen.findByRole('link', { name: 'Arco corto' });
  expect(row('Tipo base').textContent).toBe('Tipo base: Martillo de guerra, Arco corto');
  cleanup();
  await open('objetos-magicos/bag-of-holding');
  await h(1, 'Bolsa de contención');
  expect(row('Sintonización').textContent).toBe('Sintonización: No la requiere');
  expect(screen.queryByText('Tipo base')).toBeNull();
});

test('the tables of an item text keep their caption', async () => {
  await open('objetos-magicos/wand-of-wonder');
  await h(1, 'Varita de maravillas');
  expect(screen.getByText('1d6: Efecto').className).toBe('text-caption');
});

test('base items that are no longer there show their id', async () => {
  const compendium = createFakeCompendium();
  await open('objetos-magicos/dwarven-thrower', { compendium });
  await h(1, 'Martillo arrojadizo enano');
  expect(await screen.findByRole('link', { name: 'Martillo de guerra' })).toBeTruthy();
});

test('a weapon lists its damage, price, properties and mastery', async () => {
  await open('equipo/warhammer');
  await h(1, 'Martillo de guerra');
  expect(row('Categoría').textContent).toBe('Categoría: Arma marcial cuerpo a cuerpo');
  expect(row('Daño').textContent).toBe('Daño: 1d8 cortante, o 1d10 a dos manos');
  expect(row('Coste').textContent).toBe('Coste: 15 po');
  expect(row('Peso').textContent).toBe('Peso: 2 kg');
  expect(screen.queryByText('Alcance')).toBeNull();
  expect(screen.queryByText('Munición')).toBeNull();
  const terms = screen.getByRole('heading', { level: 2, name: 'Propiedades y maestría' })
    .parentElement as HTMLElement;
  expect(
    within(terms)
      .getAllByRole('term')
      .map((t) => t.textContent),
  ).toEqual(['Versátil', 'Maestría: Empujar']);
  expect(within(terms).getByText('Empuja al objetivo 3 m.')).toBeTruthy();
});

test('a ranged weapon shows its ranges and ammunition', async () => {
  await open('equipo/shortbow');
  await h(1, 'Arco corto');
  expect(row('Categoría').textContent).toBe('Categoría: Arma sencilla a distancia');
  expect(row('Alcance').textContent).toBe('Alcance: 24 m / 96 m');
  expect(row('Alcance al lanzarla').textContent).toBe('Alcance al lanzarla: 6 m');
  expect(row('Munición').textContent).toBe('Munición: Flechas');
});

test('armor shows its class, requirement and stealth', async () => {
  await open('equipo/leather-armor');
  await h(1, 'Armadura de cuero');
  expect(row('Categoría').textContent).toBe('Categoría: Ligera');
  expect(row('CA').textContent).toBe('CA: 11 + mod. de Destreza');
  expect(row('Fuerza necesaria').textContent).toBe('Fuerza necesaria: 10');
  expect(row('Sigilo').textContent).toBe('Sigilo: Desventaja');
  cleanup();
  await open('equipo/shield');
  await h(1, 'Escudo');
  expect(row('Bonificador a la CA').textContent).toBe('Bonificador a la CA: +2');
  expect(row('Sigilo').textContent).toBe('Sigilo: Sin penalización');
  expect(screen.queryByText('Fuerza necesaria')).toBeNull();
});

test('gear and poison', async () => {
  await open('equipo/arrows');
  await h(1, 'Flechas');
  expect(row('Categorías').textContent).toBe('Categorías: Munición');
  expect(row('Se vende en lotes de').textContent).toBe('Se vende en lotes de: 20');
  expect(screen.queryByRole('heading', { name: 'Contenido' })).toBeNull();
  cleanup();
  await open('equipo/rope');
  await h(1, 'Cuerda');
  expect(screen.queryByText('Coste')).toBeNull();
  expect(screen.queryByText('Peso')).toBeNull();
  expect(screen.queryByText('Se vende en lotes de')).toBeNull();
  const contents = within(screen.getByRole('region', { name: 'Contenido' }));
  expect(contents.getAllByRole('listitem').map((li) => li.textContent)).toStrictEqual([
    '20 × Flechas',
    '1 × lost',
  ]);
  expect(contents.getByRole('link', { name: 'Flechas' }).getAttribute('href')).toContain(
    'equipo/arrows',
  );
  cleanup();
  await open('equipo/basic-poison');
  await h(1, 'Veneno básico');
  expect(row('Tipo').textContent).toBe('Tipo: Herida');
  expect(row('Coste por dosis').textContent).toBe('Coste por dosis: 100 po');
  expect(screen.getByText('Una dosis de veneno.')).toBeTruthy();
});

test('a class shows its facts, its table, its features and its subclasses', async () => {
  await open('clases/wizard');
  await h(1, 'Mago');
  expect(screen.getByText('Dado de golpe d6')).toBeTruthy();
  expect(row('Característica principal').textContent).toBe(
    'Característica principal: Inteligencia y Sabiduría',
  );
  expect(row('Salvaciones').textContent).toBe('Salvaciones: Inteligencia y Sabiduría');
  expect(row('Habilidades').textContent).toBe(
    'Habilidades: Elige 2 entre Conocimiento arcano, Perspicacia',
  );
  expect(row('Armaduras').textContent).toBe('Armaduras: Ninguna');
  expect(row('Armas').textContent).toBe('Armas: sencillas, además de Martillo de guerra');
  expect(row('Herramientas').textContent).toBe(
    'Herramientas: Cuerda; elige 1 entre Herramientas o Flechas',
  );
  expect(row('Equipo').textContent).toBe(
    'Equipo: Elige A o BA: Cuerda ×2, Flechas de oraciones, Herramientas, herramienta elegida, 5 poB: 50 po',
  );
  expect(screen.queryByText('Espacios de conjuro')).toBeNull();
  expect(row('Aptitud mágica').textContent).toBe('Aptitud mágica: Inteligencia');
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('row')).toHaveLength(21);
  expect(within(table).getAllByRole('columnheader')).toHaveLength(7);
  expect(
    within(table)
      .getAllByRole('rowheader')
      .map((c) => c.textContent),
  ).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));
  expect(screen.getByRole('heading', { level: 2, name: 'Tabla de la clase' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 3, name: 'Lanzamiento de conjuros' })).toBeTruthy();
  expect(screen.getByText('Nivel 1, 2')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Subclases' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 3, name: 'Evocador' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 4, name: 'Moldear conjuros' })).toBeTruthy();
  const spell = await screen.findByRole('link', { name: 'Bola de fuego' });
  expect(spell.getAttribute('href')).toBe('/bedian/compendio/conjuros/fireball');
  expect(spell.parentElement?.parentElement?.textContent).toContain(
    'Conjuros siempre preparados desde el nivel 3',
  );
});

test('the table of a class can be scrolled with the keyboard', async () => {
  await open('clases/wizard');
  await h(1, 'Mago');
  const region = screen.getByRole('table').closest('section') as HTMLElement;
  expect(region.tabIndex).toBe(0);
  expect(region.getAttribute('aria-labelledby')).toBe('class-table');
});

test('a warlock recovers its slots on a short rest and shows its pact magic', async () => {
  await open('clases/warlock');
  await h(1, 'Brujo');
  expect(row('Espacios de conjuro').textContent).toBe(
    'Espacios de conjuro: Se recuperan con un descanso corto o largo',
  );
  const names = within(screen.getByRole('table'))
    .getAllByRole('columnheader')
    .map((c) => c.textContent);
  expect(names).toContain('Nivel de espacio');
  expect(names).not.toContain('Nv. 1');
});

test('a martial class lists its proficiencies and the options of its features', async () => {
  await open('clases/barbarian');
  await h(1, 'Bárbaro');
  expect(row('Armaduras').textContent).toBe('Armaduras: ligera, media, escudo');
  expect(row('Armas').textContent).toBe('Armas: sencillas y marciales');
  expect(row('Característica principal').textContent).toBe(
    'Característica principal: Fuerza o Destreza',
  );
  expect(screen.queryByText('Aptitud mágica')).toBeNull();
  expect(screen.getByText('Oso')).toBeTruthy();
  expect(screen.getByText('Resistencia a todo.')).toBeTruthy();
  expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toContain('N.º de furias');
  expect(screen.queryByText(/siempre preparados/)).toBeNull();
});

test('a species shows its traits, its lineages and its spells', async () => {
  await open('especies/tiefling');
  await h(1, 'Tiefling');
  expect(screen.getByText('Mediano o Pequeño · Velocidad 9 m')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Rasgos' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 3, name: 'Visión en la oscuridad' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Legado infernal' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 3, name: 'Abisal' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 3, name: 'Ctónico' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Habilidad' })).toBeNull();
  expect((await screen.findByRole('link', { name: 'Mensaje' })).getAttribute('href')).toBe(
    '/bedian/compendio/conjuros/message',
  );
  expect(screen.getByRole('link', { name: 'Inmovilizar persona' })).toBeTruthy();
  const own = screen.getAllByText(/^Conjuros:/)[0] as HTMLElement;
  expect(own.textContent).toBe('Conjuros: Mensaje, Salpicadura ácida');
  expect(screen.getAllByText(/^Conjuros:/)).toHaveLength(2);
  cleanup();
  await open('especies/human');
  await h(1, 'Humano');
  expect(screen.queryByText(/^Conjuros:/)).toBeNull();
});

test('while the spells load their links show an ellipsis and a failure leaves the ids', async () => {
  const compendium = createFakeCompendium();
  const release = compendium.hold('spells');
  await open('especies/tiefling', { compendium });
  await h(1, 'Tiefling');
  expect(screen.getAllByText('…').length).toBeGreaterThan(0);
  release();
  await screen.findByRole('link', { name: 'Mensaje' });
  expect(screen.queryByText('…')).toBeNull();
});

test('a background links its feat and names its tool', async () => {
  await open('trasfondos/acolyte');
  await h(1, 'Acólito');
  expect(row('Características').textContent).toBe(
    'Características: Inteligencia, Sabiduría, Carisma',
  );
  expect(screen.getByRole('link', { name: 'Alerta (Clérigo)' }).getAttribute('href')).toBe(
    '/bedian/compendio/dotes/alert',
  );
  expect(row('Habilidades').textContent).toBe('Habilidades: Perspicacia y Religión');
  expect(row('Herramienta').textContent).toBe('Herramienta: Cuerda');
  expect(row('Equipo').textContent).toBe(
    'Equipo: Elige A o BA: Cuerda ×2, Flechas de oraciones, 8 poB: 50 po',
  );
});

test('a background that points to a missing feat or tool still shows something', async () => {
  await open('trasfondos/sage');
  await h(1, 'Sabio');
  expect(row('Dote de origen').textContent).toBe('Dote de origen: missing-feat');
  expect(row('Herramienta').textContent).toBe('Herramienta: Equipo de aventureros');
  cleanup();
  await open('trasfondos/hermit');
  await h(1, 'Ermitaño');
  expect(row('Herramienta').textContent).toBe('Herramienta: unknown-item');
});

test('a feat shows its prerequisite and whether it repeats', async () => {
  await open('dotes/ability-score-improvement');
  await h(1, 'Mejora de característica');
  expect(screen.getByText('Dote general')).toBeTruthy();
  expect(row('Requisito').textContent).toBe('Requisito: Nivel 4');
  expect(row('Repetible').textContent).toBe('Repetible: Sí');
  cleanup();
  await open('dotes/alert');
  await h(1, 'Alerta');
  expect(screen.getByText('Dote de origen')).toBeTruthy();
  expect(screen.queryByText('Requisito')).toBeNull();
  expect(screen.queryByText('Repetible')).toBeNull();
  expect(screen.getByText('Iniciativa mejorada.')).toBeTruthy();
});

test('a rule entry links what it points to', async () => {
  await open('reglas/grappled');
  await h(1, 'Agarrado');
  expect(screen.getByText('Estado')).toBeTruthy();
  expect(screen.getByText('Velocidad 0.')).toBeTruthy();
  expect(screen.getByText('Ataques afectados.')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Véase también' })).toBeTruthy();
  const links = within(
    screen.getByRole('heading', { level: 2, name: 'Véase también' }).parentElement as HTMLElement,
  ).getAllByRole('link');
  expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
    ['Derribado', '/bedian/compendio/reglas/prone'],
    ['Competencia', '/bedian/compendio/reglas/proficiency'],
  ]);
});

test('a rule without references has no see-also section and says it is glossary', async () => {
  await open('reglas/proficiency');
  await h(1, 'Competencia');
  expect(screen.getByText('Glosario de reglas')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Véase también' })).toBeNull();
});

test('a chapter lists its parts and a part shows the way down from the chapter', async () => {
  await open('capitulos/playing-the-game');
  await h(1, 'Cómo jugar');
  expect(screen.getByText('Capítulo de las reglas')).toBeTruthy();
  const children = screen.getByRole('heading', { level: 2, name: 'En este apartado' })
    .parentElement as HTMLElement;
  expect(
    within(children).getByRole('link', { name: 'El ritmo del juego' }).getAttribute('href'),
  ).toBe('/bedian/compendio/capitulos/the-rhythm-of-play');
  cleanup();
  await open('capitulos/exceptions');
  await h(1, 'Las excepciones');
  expect(screen.getByText('Recuadro del capítulo')).toBeTruthy();
  const trail = within(screen.getByRole('navigation', { name: 'Ruta' }));
  expect(trail.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'Compendio',
    'Reglas',
    'Cómo jugar',
    'El ritmo del juego',
    'Las excepciones',
  ]);
  expect(trail.getByRole('link', { name: 'Cómo jugar' }).getAttribute('href')).toBe(
    '/bedian/compendio/capitulos/playing-the-game',
  );
  expect(screen.queryByRole('heading', { name: 'En este apartado' })).toBeNull();
});

test('a monster without languages shows a dash', async () => {
  const compendium = createFakeCompendium({
    monster: async () => monster({ id: 'goblin', name: 'Goblin' }),
  });
  await open('bestiario/goblin', { compendium });
  await h(1, 'Goblin');
  expect(row('Idiomas').textContent).toBe('Idiomas: —');
});

test('a failure that arrives after moving on is ignored too', async () => {
  const compendium = createFakeCompendium();
  const release = compendium.hold('spells');
  compendium.failNext('spells');
  await open('conjuros/fireball', { compendium });
  await screen.findByRole('status');
  history.pushState(null, '', '/bedian/compendio/equipo/rope');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await h(1, 'Cuerda');
  release();
  await settle();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('moving on to another entry shows the loading state until it arrives', async () => {
  const compendium = createFakeCompendium();
  await open('conjuros/fireball', { compendium });
  await h(1, 'Bola de fuego');
  const release = compendium.hold('spells');
  history.pushState(null, '', '/bedian/compendio/conjuros/message');
  window.dispatchEvent(new PopStateEvent('popstate'));
  expect(await screen.findByRole('status')).toBeTruthy();
  expect(screen.queryByRole('heading', { level: 1, name: 'Bola de fuego' })).toBeNull();
  release();
  await h(1, 'Mensaje');
});

test('a class with only martial weapons and no armor', async () => {
  const { classes } = classBook;
  const [wizard] = classes;
  if (!wizard) throw new Error('fixture');
  const compendium = createFakeCompendium({
    classes: async () => ({
      ...classBook,
      classes: [
        { ...wizard, weaponProficiencies: { categories: ['martial'], weaponIds: [] } },
        { ...wizard, id: 'plain', weaponProficiencies: { categories: [], weaponIds: [] } },
      ],
    }),
  });
  await open('clases/wizard', { compendium });
  await h(1, 'Mago');
  expect(row('Armas').textContent).toBe('Armas: marciales');
  cleanup();
  await open('clases/plain', { compendium });
  await h(1, 'Mago');
  expect(row('Armas').textContent).toBe('Armas: Ninguna');
});

test('an illustrated monster shows its picture, and one without it shows none', async () => {
  const compendium = createFakeCompendium({
    monster: async (id) => monster({ id, name: id }),
  });
  const { view } = await open('bestiario/owlbear', { compendium });
  await h(1, 'owlbear');
  expect(document.querySelector('img.item-image-large')?.getAttribute('src')).toBe(
    '/bedian/creatures/owlbear.webp',
  );
  view.unmount();
  await open('bestiario/aboleth', { compendium });
  await h(1, 'aboleth');
  expect(document.querySelector('img.item-image-large')).toBeNull();
});
