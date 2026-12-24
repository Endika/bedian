import type { CatalogEntry } from '../../domain/catalog/CatalogEntry';

export const torreDelRelojero: CatalogEntry = {
  slug: 'la-torre-del-relojero',
  title: 'La torre del relojero',
  pitch:
    'El reloj de la plaza mayor de Eriodor lleva tres noches dando trece campanadas. En la torre vive una relojera que no recibe visitas y sabe más de lo que cuenta.',
  levels: [3, 5],
  durationHours: 2.5,
  players: [1, 4],
  tags: ['intriga', 'ciudad', 'rompecabezas'],
  profile: 'srd-5.2',
  dossier: {
    title: 'La torre del relojero',
    premise:
      'Hace cuatro noches, un doppelganger redujo a la relojera Maelis Thorne y ocupó su lugar, contratado por el concejal Aurelio Fenn para robar la Llave de Bronce, que gobierna el mecanismo del reloj y abre la caja fuerte del Consejo. Maelis, atrapada entre los engranajes de la torre, mueve a mano una rueda extra para que suene una campanada de más: es su única señal. El impostor vigila y no encuentra la llave, porque ella la escondió dentro del propio reloj.',
    hook: 'El Consejo de Eriodor ofrece 50 monedas de oro a quien averigüe por qué el reloj de la plaza mayor da trece campanadas cada noche. Nadie ha visto a la relojera Maelis Thorne en días, pero todavía abre la ventana de la torre al amanecer.',
    scenes: [
      {
        id: '1051b980-71ca-455d-bfa4-36820100b5b9',
        placeIds: ['b6f0b1a8-c3a8-4237-8b06-d36d54b9452b'],
        npcIds: ['c6d65172-838b-41e0-85aa-5232704db6c0'],
        treasureIds: [],
        title: 'Trece campanadas',
        summary:
          'En la plaza mayor, de noche, el reloj da las doce y una más. La concejala Brisa Calderón espera al grupo bajo la torre, con una carta del Consejo. Quien se quede escuchando oirá, entre campanada y campanada, un ritmo irregular: tres golpes cortos y uno largo, repetidos. Es una señal.',
      },
      {
        id: '50e31047-b748-4d66-b69b-fe0df18af41e',
        placeIds: ['ad1fdd04-748b-4ec3-95fb-c22082b25fed'],
        npcIds: ['1487c2a4-1947-4422-8722-75166e6cd41a'],
        treasureIds: [
          'b6e4fce0-cd6e-4b2a-855a-f14f135646d9',
          '95865819-d6ae-408e-8d35-b5e4d579d543',
        ],
        title: 'El taller',
        summary:
          'La puerta sin picaporte se abre con una contraseña que se escucha en el reloj: la palabra del día va tallada en una moneda en la mesa. Dentro, un taller ordenado en exceso, con herramientas limpias y ningún polvo. La relojera falsa recibe al grupo con cortesía distante y responde con evasivas. Tic, el homúnculo, observa desde un estante.',
      },
      {
        id: 'c25cbbd8-5c8c-44b8-a95e-db5553c9fdbe',
        placeIds: ['94495da4-50df-43b0-bd3a-d0ed7aae566a'],
        npcIds: [],
        treasureIds: [],
        title: 'La escalera de las horas',
        summary:
          'Doce rellanos, cada uno con una puerta y una esfera que marca una hora distinta. Para subir hay que abrir cada puerta con la hora correcta, deducida del orden de las campanadas y de pistas en los rellanos. Los fallos activan constructos guardianes. Si el grupo escucha la señal y la sigue, se salta tres plantas.',
      },
      {
        id: 'a8ac06d0-c896-45c8-af84-965ef08be12c',
        placeIds: ['7ef4a28b-b4aa-41bf-b655-c952a93512af'],
        npcIds: ['1b07b145-5799-4992-a245-a4d16ac7aa77'],
        treasureIds: ['75610486-e617-45e8-aa1d-32553a503fa8'],
        title: 'El corazón del reloj',
        summary:
          'Una sala llena de ruedas y péndulos. Entre dos engranajes, atada con alambre, está Maelis Thorne, débil pero viva. Con cuidado, se puede liberarla sin parar el mecanismo; si el reloj se detiene de golpe, la campana cae sobre la plaza. Maelis revela que la Llave de Bronce está escondida en el péndulo mayor.',
      },
      {
        id: 'f2d805e4-b796-4e0a-a7d8-f625e816392e',
        placeIds: ['fc45cab6-9b12-47c2-9c1f-800bce020a4c'],
        npcIds: ['1487c2a4-1947-4422-8722-75166e6cd41a', '933ed005-cce2-4fc2-a74a-0e6508f9ff73'],
        treasureIds: [],
        title: 'La campana',
        summary:
          'Arriba, entre la campana y el viento, el doppelganger muestra su verdad: si el grupo llega con la llave, exige que se la entreguen a cambio de dejarlos marchar. Puede combatirse, engañarse con un reflejo o delatar el trato de Aurelio Fenn ante la gente de la plaza. Una gárgola vigila el tejado y ataca si el combate se hace ruidoso.',
      },
    ],
    places: [
      {
        id: 'b6f0b1a8-c3a8-4237-8b06-d36d54b9452b',
        mapId: null,
        name: 'La plaza mayor',
        description:
          'Un cuadrado de adoquines con soportales, en cuyo centro se alza la torre del reloj. De noche está casi vacía.',
        secret:
          'Bajo el soportal norte, un mendigo llamado Pip lleva tres noches contando las campanadas y apunta el patrón en una pizarra.',
      },
      {
        id: 'ad1fdd04-748b-4ec3-95fb-c22082b25fed',
        mapId: null,
        name: 'El taller',
        description:
          'Sala baja con bancos, relojes sin terminar y estantes de herramientas. Todo está en su sitio.',
        secret:
          'En un cajón cerrado hay un retrato de Maelis con una cicatriz en la mano izquierda. La relojera falsa no la tiene.',
      },
      {
        id: '94495da4-50df-43b0-bd3a-d0ed7aae566a',
        mapId: null,
        name: 'La escalera de las horas',
        description:
          'Una escalera de caracol con doce rellanos. Cada puerta tiene una esfera que marca una hora distinta.',
        secret:
          'Los rellanos tienen grabado el orden de las campanadas. Quien siga la señal de tres golpes cortos y uno largo se salta tres plantas.',
      },
      {
        id: '7ef4a28b-b4aa-41bf-b655-c952a93512af',
        mapId: null,
        name: 'El corazón del reloj',
        description:
          'Una cámara de bronce y madera donde el tiempo suena a golpes secos. El aire huele a aceite y a polvo caliente.',
        secret:
          'El péndulo mayor es hueco: la Llave de Bronce cuelga dentro, atada con un hilo, y solo se ve al detenerlo un instante.',
      },
      {
        id: 'fc45cab6-9b12-47c2-9c1f-800bce020a4c',
        mapId: null,
        name: 'La campana',
        description:
          'Una plataforma abierta con la gran campana, a gran altura, expuesta al viento. Se ve toda Eriodor.',
        secret:
          'Una cuerda de emergencia, oculta tras la campana, permite parar el reloj desde arriba sin que caiga nada.',
      },
    ],
    npcs: [
      {
        id: '1487c2a4-1947-4422-8722-75166e6cd41a',
        name: 'La relojera',
        portrait: 'gente-bibliotecaria',
        role: 'Doppelganger con el rostro de Maelis Thorne',
        personality:
          'Amable y metódica, con un humor frío. Imita bien, pero no recuerda detalles íntimos.',
        goal: 'Encontrar la Llave de Bronce antes del cuarto amanecer y marcharse con su pago.',
        secret:
          'No sabe que Maelis sigue viva ni que la campanada de más es una señal suya. Cree que es un fallo del reloj.',
      },
      {
        id: '1b07b145-5799-4992-a245-a4d16ac7aa77',
        name: 'Maelis Thorne',
        portrait: 'gente-bibliotecaria',
        role: 'Relojera, prisionera en el mecanismo',
        personality:
          'Terca, ingeniosa y sarcástica incluso débil. Habla en frases cortas y cuenta tiempos.',
        goal: 'Salir viva, proteger la Llave de Bronce y que se sepa quién la quiere.',
        secret:
          'Escondió la llave en el péndulo mayor y sabe que el concejal Fenn lleva meses pidiéndole una copia.',
      },
      {
        id: 'c6d65172-838b-41e0-85aa-5232704db6c0',
        name: 'Brisa Calderón',
        portrait: 'gente-dama-noble',
        role: 'Concejala de Eriodor',
        personality: 'Seria, justa y preocupada. Confía poco en quien ha cobrado de más.',
        goal: 'Descubrir qué ocurre sin que cunda el pánico en la ciudad.',
        secret:
          'Sospecha que alguien del Consejo tiene que ver con lo que pasa y no se fía de Aurelio Fenn, pero no tiene pruebas.',
      },
      {
        id: '933ed005-cce2-4fc2-a74a-0e6508f9ff73',
        name: 'Aurelio Fenn',
        portrait: 'gente-mayordomo',
        role: 'Concejal de Eriodor',
        personality:
          'Encantador, generoso con los favores y siempre ocupado. Sonríe cuando miente.',
        goal: 'Abrir la caja fuerte del Consejo, donde se guardan los registros de sus deudas.',
        secret:
          'Contrató al doppelganger por medio de un intermediario. Su sello está en el contrato escondido en el taller.',
      },
    ],
    encounters: [
      {
        id: '9bd26c21-8903-4258-a91e-89b1e4c53d82',
        placeId: 'ad1fdd04-748b-4ec3-95fb-c22082b25fed',
        foeList: [
          { monsterId: 'animated-armor', count: 1 },
          { monsterId: 'animated-flying-sword', count: 1 },
        ],
        title: 'El taller que se defiende',
        foes: '1 × Armadura animada; 1 × Espada voladora animada',
        notes:
          'En el taller y la escalera. Se activan si el grupo intenta forzar una puerta o rompe un reloj. Se pueden desactivar con la palabra del día.',
      },
      {
        id: '0733a189-755d-4a8b-b164-3864253b3fea',
        placeId: 'ad1fdd04-748b-4ec3-95fb-c22082b25fed',
        foeList: [{ monsterId: 'homunculus', count: 1 }],
        title: 'El ayudante curioso',
        foes: '1 × Homúnculo',
        notes:
          'Tic observa y avisa a la relojera falsa. Si el grupo lo gana con paciencia, revela el ritmo de la señal.',
      },
      {
        id: 'c0344903-6887-41e5-acba-60ea59858923',
        placeId: 'fc45cab6-9b12-47c2-9c1f-800bce020a4c',
        foeList: [{ monsterId: 'doppelganger', count: 1, name: 'La relojera' }],
        title: 'El rostro robado',
        foes: '1 × Doppelganger',
        notes:
          'Prefiere negociar y huir. Se transforma en quien lo golpee. Si pierde su disfraz ante testigos, ya no vuelve a ser Maelis.',
      },
      {
        id: '257d662b-d848-4ee8-bac0-4e4d43e9d64b',
        placeId: 'fc45cab6-9b12-47c2-9c1f-800bce020a4c',
        foeList: [{ monsterId: 'gargoyle', count: 1 }],
        title: 'La guardiana de piedra',
        foes: '1 × Gárgola',
        notes:
          'En el tejado de la torre. Se mantiene inmóvil hasta que el combate se hace ruidoso. No ataca a quien lleve la llave a la vista.',
      },
    ],
    treasures: [
      {
        id: '75610486-e617-45e8-aa1d-32553a503fa8',
        name: 'Llave de Bronce',
        where: 'Dentro del péndulo mayor',
        notes:
          'Gobierna el mecanismo del reloj y abre la caja fuerte del Consejo. Quien la tenga decide quién la custodia.',
      },
      {
        id: 'b6e4fce0-cd6e-4b2a-855a-f14f135646d9',
        name: 'Contrato de Fenn',
        where: 'Cajón oculto del taller',
        notes:
          'Un papel con el sello del concejal y una cantidad de 300 monedas de oro. Prueba de su implicación.',
      },
      {
        id: '95865819-d6ae-408e-8d35-b5e4d579d543',
        name: 'Relojes de la maestra',
        where: 'Estantes del taller',
        notes:
          'Tres relojes de bolsillo de gran valor, de 40 monedas de oro cada uno. Maelis los regala si la rescatan.',
      },
    ],
    secrets: [
      {
        id: '8de6e174-6451-478f-84fb-719f1fb7c0f6',
        text: 'La relojera que habla con el grupo no es Maelis Thorne.',
        revealWhen:
          'Si ven el retrato con la cicatriz, o si ella falla una pregunta sobre su vida.',
      },
      {
        id: '9bfffff8-ee78-429c-80c9-d75cbeadc5e2',
        text: 'La campanada de más es una señal que hace la verdadera Maelis, atrapada en el mecanismo.',
        revealWhen: 'Al descifrar el ritmo de tres golpes cortos y uno largo, o al hablar con Pip.',
      },
      {
        id: '6dc77f7e-44cd-4eb7-8acd-7cf7c07adf49',
        text: 'La Llave de Bronce está escondida dentro del péndulo mayor.',
        revealWhen: 'Si Maelis lo cuenta, o si detienen el péndulo un instante y lo miran.',
      },
      {
        id: 'df5ccc7c-c52c-4024-9ca2-4ca417ff5df6',
        text: 'El concejal Aurelio Fenn contrató al doppelganger para abrir la caja fuerte del Consejo.',
        revealWhen: 'Al encontrar el contrato del taller o al interrogar al impostor.',
      },
      {
        id: '95384d0f-a61f-4b3c-a103-65411dc28d0a',
        text: 'Una cuerda oculta tras la campana permite detener el reloj sin peligro.',
        revealWhen: 'Si Maelis la menciona, o si registran la plataforma de la campana.',
      },
    ],
  },
};
