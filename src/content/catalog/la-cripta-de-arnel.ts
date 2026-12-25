import type { CatalogEntry } from '../../domain/catalog/CatalogEntry';

export const criptaDeArnel: CatalogEntry = {
  slug: 'la-cripta-de-arnel',
  title: 'La cripta de Arnel',
  pitch:
    'Bajo la ermita de Arnel, en las colinas de Eriodor, alguien vuelve a encender las velas de difuntos. El pueblo paga bien por descubrir quién es, y mejor aún por que pare.',
  levels: [1, 3],
  durationHours: 3,
  players: [2, 5],
  tags: ['mazmorra', 'misterio', 'muertos vivientes'],
  profile: 'srd-5.2',
  dossier: {
    title: 'La cripta de Arnel',
    premise:
      'Hace tres inviernos, en la hambruna, Brann Aldern comió de sus propios difuntos y se levantó de la tumba convertido en gul. La sacristana Odila lo encerró en la cripta y, cada noche, enciende allí las velas de difuntos: mientras arden, los muertos descansan. Pero la alcaldesa Ismena Corvo mandó retirar en secreto la piedra de custodia de plata para pagar las deudas del pueblo, y la protección se debilita. Ahora las velas se encienden solas, los huesos se mueven y la gente de Arnel cree que alguien profana la ermita.',
    hook: 'La alcaldesa Ismena Corvo ofrece 60 monedas de oro a quien averigüe quién enciende las velas de la cripta de la ermita y consiga que pare. Nadie del pueblo baja de noche; la última persona que lo intentó volvió sin habla.',
    scenes: [
      {
        id: '32d95b31-54e3-4b7a-99dc-f831ba312259',
        placeIds: ['e6268efa-3d9a-4052-8122-f1620e3f4c4f'],
        npcIds: ['5d63bba3-89c6-4a4f-8dbc-193fa03afeb6', '8a599e7b-f3b5-4713-a338-6ecc6dc691c5'],
        treasureIds: ['1abb5f3f-a7d1-4150-abd1-04bf031e96b1'],
        title: 'El pueblo de Arnel',
        summary:
          'Un caserío de piedra gris entre colinas, con la ermita en lo alto. Ismena Corvo recibe al grupo en la plaza y repite el encargo con prisa. Quien pregunte oirá versiones contradictorias: luces azuladas, un canto sin letra, huellas de pies descalzos. Nadie menciona que la piedra de custodia ya no está. Marga Peñalta, la sepulturera, puede contar que la tierra del camposanto se ha removido desde dentro.',
      },
      {
        id: 'b9d27448-531c-4d13-bb82-af97ffd5d833',
        placeIds: ['4a589153-c951-46e3-be0a-73091ef729f7'],
        npcIds: ['c8addeaa-0428-453f-8077-894fca44013a'],
        treasureIds: [],
        title: 'La ermita y la sacristana',
        summary:
          'La ermita está abierta y limpia, con cera fresca en el altar. Odila, la sacristana, atiende al grupo con amabilidad tensa y niega haber visto nada. Si la siguen o vigilan de noche, la verán bajar a la cripta con una cesta de velas. Una losa del suelo, tras el altar, da acceso a la escalera. Un hallazgo claro: el hueco vacío de la piedra de custodia en el pedestal.',
      },
      {
        id: '2e19fbd3-80b2-4365-b795-bfe17adcbb92',
        placeIds: ['ab1bee2f-aa40-49b0-a5e9-7bb447dffac3'],
        npcIds: [],
        treasureIds: ['5cc9ae05-7be1-4cdd-817e-050946d501e8'],
        title: 'El osario',
        summary:
          'Primera sala de la cripta: nichos abiertos, huesos apilados y telarañas rotas por el paso reciente. Los esqueletos solo se mueven cuando alguien cruza la sala sin llevar una vela encendida. Una puerta de hierro lleva el emblema de Arnel; la llave cuelga del cuello de un esqueleto del fondo. Si el grupo trae una vela de la ermita, la sala queda en calma.',
      },
      {
        id: 'df061487-9f26-4c6b-aa25-342317ff773a',
        placeIds: ['07e46326-f9b6-447c-bf98-d0aa200ce20a'],
        npcIds: [],
        treasureIds: [],
        title: 'La galería de las velas',
        summary:
          'Un pasillo con doce hornacinas, cada una con el nombre de una persona enterrada y una vela. Seis están apagadas y sus muertos se agitan en los nichos. Encender cada vela y decir en voz alta el nombre de su ocupante la aquieta. Hay que hacerlo antes de cruzar, o el pasillo se llena de zombis. Cinco nombres están escritos en la pared; el sexto solo figura en el registro de la sacristía.',
      },
      {
        id: 'b1c50fdd-617b-418a-bccd-333aa16ad6cb',
        placeIds: ['e1816f9a-1011-43fd-97be-949093c361c4'],
        npcIds: ['c8addeaa-0428-453f-8077-894fca44013a', '99502bc3-86cd-41b9-978b-75bbcaddac68'],
        treasureIds: ['de5a4418-c4d1-4142-bb98-c2bbaaebecc8'],
        title: 'La cámara de Brann',
        summary:
          'Una sala redonda con un sarcófago abierto y una cama de mantas viejas: Odila cuidaba allí a su hermano. Brann, el gul, ronda con hambre, acompañado de dos sombras que se alimentan de la fuerza de quien se acerca. El grupo puede combatir, o hablar con Odila (si la han ganado) para que lo calme una última vez. Sin la piedra de custodia, acabará rompiendo el encierro.',
      },
    ],
    places: [
      {
        id: 'e6268efa-3d9a-4052-8122-f1620e3f4c4f',
        mapId: null,
        name: 'La plaza de Arnel',
        description:
          'Un espacio de tierra apisonada ante la casa del común, con un pozo y un olmo viejo. Desde allí se ve la ermita en lo alto de la colina.',
        secret:
          'Bajo el olmo, Marga Peñalta guarda una azada que usa para sondear el camposanto. La tierra que saca huele a removida desde dentro.',
      },
      {
        id: '4a589153-c951-46e3-be0a-73091ef729f7',
        mapId: null,
        name: 'La ermita de Arnel',
        description:
          'Pequeña, de granito, con un campanario sin campana y un altar sencillo bajo un tragaluz. Huele a cera y a humedad.',
        secret:
          'La losa tras el altar se mueve con una palanca oculta bajo el reclinatorio. Odila guarda allí el registro de nombres.',
      },
      {
        id: 'ab1bee2f-aa40-49b0-a5e9-7bb447dffac3',
        mapId: null,
        name: 'El osario',
        description:
          'Sala baja y abovedada con nichos en las paredes. Cada tantos pasos hay un candelabro de hierro, vacío.',
        secret:
          'Un nicho del fondo está falso: detrás, una caja con 25 monedas de plata y el diario de Brann.',
      },
      {
        id: '07e46326-f9b6-447c-bf98-d0aa200ce20a',
        mapId: null,
        name: 'La galería de las velas',
        description:
          'Un pasillo largo y estrecho con doce hornacinas talladas. El aire se mueve aunque no haya corriente.',
        secret:
          'La sexta hornacina pertenece a Tomás Peñalta, padre de Marga. Si ella dice su nombre en voz alta, la vela se enciende sin cerilla.',
      },
      {
        id: 'e1816f9a-1011-43fd-97be-949093c361c4',
        mapId: null,
        name: 'La cámara de Brann',
        description:
          'Sala circular de techo bajo, con un sarcófago abierto, cadenas rotas y restos de mantas y comida.',
        secret:
          'Bajo el sarcófago, un hueco guarda la piedra de custodia que Ismena creía vendida: Odila la escondió para que no se perdiera del todo.',
      },
    ],
    npcs: [
      {
        id: '5d63bba3-89c6-4a4f-8dbc-193fa03afeb6',
        name: 'Ismena Corvo',
        portrait: 'gente-alcaldesa',
        role: 'Alcaldesa de Arnel',
        personality:
          'Enérgica, pragmática y convincente. Habla rápido y evita mirar a los ojos cuando se la presiona.',
        goal: 'Que la cripta quede sellada antes de que el pueblo descubra de dónde salió el dinero de las deudas.',
        secret:
          'Vendió la piedra de custodia a una comerciante de Eriodor y dijo que se había robado. Sabe que sin ella los muertos se agitan.',
      },
      {
        id: 'c8addeaa-0428-453f-8077-894fca44013a',
        name: 'Odila Marrec',
        portrait: 'gente-curandera',
        role: 'Sacristana de la ermita',
        personality:
          'Dulce, cansada y de fe inquebrantable. Miente mal y llora cuando la descubren.',
        goal: 'Mantener a su hermano encerrado y en paz hasta que alguien venga con un remedio.',
        secret:
          'Brann es su hermano; lo alimenta con carne de ofrenda. Enciende las velas para que los muertos no se levanten, y cree que lo hace por todo el pueblo.',
      },
      {
        id: '8a599e7b-f3b5-4713-a338-6ecc6dc691c5',
        name: 'Marga Peñalta',
        portrait: 'gente-campesina',
        role: 'Sepulturera del pueblo',
        personality: 'Seca, irónica y valiente. Tutea a todo el mundo y bebe más de la cuenta.',
        goal: 'Descubrir por qué se mueve la tierra del camposanto y proteger la tumba de su padre.',
        secret:
          'Hace un año vio a Odila entrar de noche con una cesta y calló, porque pensó que era penitencia. Acompaña al grupo si le prometen respetar a los muertos.',
      },
      {
        id: '99502bc3-86cd-41b9-978b-75bbcaddac68',
        name: 'Brann Aldern',
        role: 'Gul encerrado en la cámara',
        personality:
          'Casi nada queda de quien fue: hambre, un resto de ternura al oír la voz de su hermana y furia ante la luz.',
        goal: 'Comer. Si oye el nombre de Odila, duda.',
        secret:
          'Antes de la hambruna fue un pastor querido. En el diario del osario pide perdón por lo que ya sabía que haría.',
      },
    ],
    encounters: [
      {
        id: '6a16e1f7-c604-440e-a7fc-63e489037f64',
        placeId: 'ab1bee2f-aa40-49b0-a5e9-7bb447dffac3',
        foeList: [{ monsterId: 'skeleton', count: 3 }],
        title: 'Los huesos del osario',
        foes: '3 × Esqueleto',
        notes:
          'Se activan cuando entra alguien sin vela encendida. Con una vela de la ermita, cada persona que la lleve queda ignorada. Si se rompen los huesos, no se levantan de nuevo.',
      },
      {
        id: 'c155753d-e98a-4c91-bbb1-3bea699797a2',
        placeId: 'ab1bee2f-aa40-49b0-a5e9-7bb447dffac3',
        foeList: [{ monsterId: 'swarm-of-rats', count: 2 }],
        title: 'Las ratas del pasaje',
        foes: '2 × Enjambre de ratas',
        notes:
          'En el pasaje entre el osario y la galería. Huyen de la luz de las velas. Una o dos tiradas de percepción sirven para encontrarlas antes de que ataquen.',
      },
      {
        id: '6d90f013-78ad-4939-a9ca-f5798b8af749',
        placeId: '07e46326-f9b6-447c-bf98-d0aa200ce20a',
        foeList: [{ monsterId: 'zombie', count: 2 }],
        title: 'El pasillo que se levanta',
        foes: '2 × Zombi',
        notes:
          'Salen si se cruza el pasillo sin aquietar las hornacinas, o si una vela se apaga a mitad de camino. Por cada vela encendida, quita un zombi.',
      },
      {
        id: '644143d1-8987-4f47-8ab7-95047168c479',
        placeId: 'e1816f9a-1011-43fd-97be-949093c361c4',
        foeList: [
          { monsterId: 'ghoul', count: 1, name: 'Brann Aldern' },
          { monsterId: 'shadow', count: 2 },
        ],
        title: 'El hambre de Brann',
        foes: '1 × Gul (Brann Aldern); 2 × Sombra',
        notes:
          'Si Odila está presente y el grupo la ha tratado bien, Brann pierde su primer turno al oír su voz. Con la piedra de custodia colocada en el pedestal, las sombras se debilitan.',
      },
    ],
    treasures: [
      {
        id: 'de5a4418-c4d1-4142-bb98-c2bbaaebecc8',
        name: 'Piedra de custodia',
        where: 'Bajo el sarcófago de Brann',
        notes:
          'Una losa de plata mate con un círculo grabado. Devuelta al pedestal de la ermita, aquieta la cripta durante años.',
      },
      {
        id: '5cc9ae05-7be1-4cdd-817e-050946d501e8',
        name: 'Caja de plata del osario',
        where: 'Nicho falso del osario',
        notes: '25 monedas de plata y un anillo de sello de la familia Aldern.',
      },
      {
        id: '1abb5f3f-a7d1-4150-abd1-04bf031e96b1',
        name: 'Recompensa de Ismena',
        where: 'En el pueblo, al volver',
        notes:
          'Sesenta monedas de oro. Si el grupo ha descubierto la venta de la piedra, puede negociar el doble a cambio de callar.',
      },
    ],
    secrets: [
      {
        id: '11490d30-56b9-4beb-a221-c555df2608e1',
        text: 'Quien enciende las velas es Odila, y lo hace para mantener a los muertos en paz.',
        revealWhen: 'Si el grupo la sigue de noche, o encuentra el registro tras el altar.',
      },
      {
        id: 'ec5289f7-16e1-4fc1-aaf3-ff6a19ad2ea5',
        text: 'La piedra de custodia no fue robada: la alcaldesa la vendió a una comerciante de Eriodor.',
        revealWhen:
          'Si interrogan a Ismena con pruebas, o encuentran el recibo en su casa o la piedra oculta en la cripta.',
      },
      {
        id: '2963debd-fd43-4da0-851d-29bc2b2ff7ce',
        text: 'El gul de la cámara es Brann, hermano de Odila, que murió en la hambruna.',
        revealWhen: 'Al leer el diario del osario o al ver las mantas y la cama de la cámara.',
      },
      {
        id: '15f7db8e-a1dd-49f6-8d9e-d9e6251832a2',
        text: 'Odila escondió la piedra de custodia bajo el sarcófago para que no se perdiera.',
        revealWhen: 'Si la sacristana confía en el grupo, o si registran el sarcófago.',
      },
      {
        id: '7ba95813-d879-40c1-9dc0-c6cd4d41f608',
        text: 'Cada nombre de la galería de las velas aquieta a su muerto cuando se pronuncia con la vela encendida.',
        revealWhen:
          'Tras apagar la primera vela y ver cómo se agita su nicho, o si Marga lo cuenta.',
      },
    ],
  },
};
