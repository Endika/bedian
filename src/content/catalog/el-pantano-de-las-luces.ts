import type { CatalogEntry } from '../../domain/catalog/CatalogEntry';

export const pantanoDeLasLuces: CatalogEntry = {
  slug: 'el-pantano-de-las-luces',
  title: 'El pantano de las luces',
  pitch:
    'Las barqueras de Eriodor juran que unas luces verdes sacan del camino a quien viaja de noche. Quien las siguió no ha vuelto, pero alguien ha dejado sus botas ordenadas en la orilla.',
  levels: [2, 4],
  durationHours: 4,
  players: [3, 5],
  tags: ['exploración', 'pantano', 'feérico'],
  profile: 'srd-5.2',
  dossier: {
    title: 'El pantano de las luces',
    premise:
      'Abuela Junco, una saga cetrina que pactó con la corte feérica de la ciénaga, guarda el pantano de Eriodor. Cuando el barón Aurel Valdés mandó cartografiar los cañaverales para desecarlos, ella mandó a sus fuegos fatuos a desviar a quien se adentrara. Pero se pasó: les quita las botas a quienes atrapa, porque un camino sin pasos no se puede pisar, y los duerme en su cabaña. Nadie ha muerto aún, pero el sueño dura y el barón ya ha puesto precio a las luces.',
    hook: 'Nerea Vado, jefa de las barqueras del embarcadero de Cañamar, ofrece 80 monedas de oro y un pasaje seguro por el pantano a quien traiga de vuelta a las seis personas que han desaparecido tras seguir las luces. Alguien ha dejado sus botas ordenadas en la orilla, con los cordones atados.',
    scenes: [
      {
        id: '81555340-1fff-4a34-83ec-3cd21d08364e',
        placeIds: ['89e5f270-3ad8-4833-931a-c0d7d4ba9146'],
        npcIds: ['e80be2a9-2221-4aa5-a933-823b6004d577', 'a731d293-4771-4f10-804e-81b0e5836767'],
        treasureIds: ['0b455d91-fe6f-41ae-8d67-91ebbff4c1ae'],
        title: 'El embarcadero de Cañamar',
        summary:
          'Un muelle de madera hinchada con cuatro barcazas y una taberna flotante. Nerea Vado reúne a su gente: todas dicen lo mismo, luces verdes que se mueven despacio entre la niebla y que parecen invitar. Tomeu Garza, un mercader que escapó, tiembla y no recuerda más que el olor a humo de turba. Quien pregunte por el barón oirá que sus agrimensores pasaron por aquí hace dos semanas.',
      },
      {
        id: 'e4821432-64a7-4fc0-b393-66c8fc95a7a8',
        placeIds: ['c4be1f69-584a-4def-bae1-61e16e8d09d1'],
        npcIds: [],
        treasureIds: [],
        title: 'La orilla de las botas',
        summary:
          'En una lengua de fango firme hay seis pares de botas alineadas, con los cordones atados. Dentro de cada una hay una ficha de junco con una marca diferente. Del suelo salen huellas descalzas hacia la ciénaga que la marea borra pronto. Quien registre con paciencia encontrará un hilo de lana verde, el mismo en todas las botas.',
      },
      {
        id: 'd5a3f71a-5507-4367-94e2-0c4774f242bc',
        placeIds: ['fed9a472-8ed8-4de0-af38-4aee61b52364'],
        npcIds: [],
        treasureIds: [],
        title: 'Los bajíos',
        summary:
          'Una travesía a pie o en barca por aguas poco profundas, de noche o con niebla. Las luces verdes aparecen y se alejan. Quien las siga sin pensar pierde el rumbo; quien camine con una cuerda o una vara de sondeo lo conserva. Hay tres tramos y en cada uno una complicación: ranas enormes, juncos que enredan, un cocodrilo en un canal estrecho.',
      },
      {
        id: 'ea02da9b-09c9-4e33-85be-5f12130bb95c',
        placeIds: ['c8ae69b7-c8c9-4c14-a7e8-cd1a7964c86a'],
        npcIds: ['d6b82299-0442-40b2-81b8-ccfb0d79f2e7'],
        treasureIds: [
          'afe96a9d-a51e-4e99-9ef6-348c4b4d31c4',
          '0b455d91-fe6f-41ae-8d67-91ebbff4c1ae',
        ],
        title: 'La ermita hundida',
        summary:
          'Una capilla medio engullida por el pantano, con las vigas negras. Dentro hay un altar con ofrendas de pan y miel. Un duende vigila, amable y burlón, y ofrece trato: un paso seguro a cambio de un recuerdo. Es la primera ocasión de hablar con la corte, y un buen lugar para descansar si se paga en miel.',
      },
      {
        id: 'bbb4cb5a-a62d-4ce2-b6a2-bee4781e9cdb',
        placeIds: ['6f7169e0-96da-4804-95eb-9813b913010a'],
        npcIds: ['f5325ac5-f85f-47a5-8c27-796e454ff02b'],
        treasureIds: ['0566b219-d61f-4a85-b7c3-0cad25ed1c2e'],
        title: 'La cabaña de Abuela Junco',
        summary:
          'En una isla de sauces se alza una cabaña sobre pilotes. Dentro, seis personas duermen sobre camastros de paja, con los pies descalzos y cubiertos de lana. Abuela Junco las vigila. Se puede combatir, negociar o engañar: ella cede si el grupo promete que el barón dejará en paz la ciénaga, o si se le devuelven sus botas vacías, que usa como ancla del hechizo.',
      },
    ],
    places: [
      {
        id: '89e5f270-3ad8-4833-931a-c0d7d4ba9146',
        mapId: null,
        name: 'Cañamar',
        description:
          'Embarcadero y aldea de palafitos. Huele a anguila ahumada. Las barqueras no salen de noche desde hace dos semanas.',
        secret:
          'La taberna flotante guarda un mapa del barón dejado por un agrimensor que huyó. Muestra los canales con anotaciones de desecación.',
      },
      {
        id: 'fed9a472-8ed8-4de0-af38-4aee61b52364',
        mapId: null,
        name: 'Los bajíos',
        description:
          'Aguas poco profundas entre cañaverales, cubiertas de niebla de noche. Las luces verdes aparecen y se alejan sin hacer ruido.',
        secret:
          'Una vara de sondeo o una cuerda atada a la barca basta para no perder el rumbo. Los tres tramos se pueden recorrer sin ver nunca la isla.',
      },
      {
        id: 'c4be1f69-584a-4def-bae1-61e16e8d09d1',
        mapId: null,
        name: 'La orilla de las botas',
        description:
          'Una franja de barro endurecido, con seis pares de botas alineadas y atadas. Las huellas se pierden en el agua.',
        secret:
          'Los hilos de lana verde de las botas llevan al taller de Junco; con un buen rastreo se puede seguir hasta su isla sin cruzar los bajíos.',
      },
      {
        id: 'c8ae69b7-c8c9-4c14-a7e8-cd1a7964c86a',
        mapId: null,
        name: 'La ermita hundida',
        description:
          'Capilla semihundida, medio cubierta de musgo. Un altar de piedra conserva panes secos y panales.',
        secret:
          'Una trampilla bajo el altar guarda las ofrendas de las barqueras de generaciones: monedas, anillos y cuentas.',
      },
      {
        id: '6f7169e0-96da-4804-95eb-9813b913010a',
        mapId: null,
        name: 'La isla de los sauces',
        description:
          'Terreno firme rodeado de agua oscura. Una cabaña sobre pilotes, una hoguera apagada y seis pares de huellas que entran y ninguna que sale.',
        secret:
          'Bajo la cabaña, en un hueco seco, Junco guarda sus ahorros: bolsas de monedas de viajeros de muchos años.',
      },
    ],
    npcs: [
      {
        id: 'e80be2a9-2221-4aa5-a933-823b6004d577',
        name: 'Nerea Vado',
        portrait: 'gente-marinera',
        role: 'Jefa de las barqueras de Cañamar',
        personality: 'Práctica, dura y generosa con su gente. Se ríe de todo para no llorar.',
        goal: 'Recuperar a las personas desaparecidas, entre ellas su hija Lía, y que las barcas vuelvan a salir de noche.',
        secret:
          'Hace años, de joven, Nerea hizo un trato con Junco: un paso seguro a cambio de que nadie la buscara. Teme que ahora cobre más de lo pactado.',
      },
      {
        id: 'a731d293-4771-4f10-804e-81b0e5836767',
        name: 'Tomeu Garza',
        portrait: 'gente-mercader',
        role: 'Mercader superviviente',
        personality: 'Nervioso, hablador y orgulloso. Nunca admite que tuvo miedo.',
        goal: 'Que le devuelvan sus botas y su mercancía, y olvidar lo que vio.',
        secret:
          'Junco lo dejó marchar para que lo contara. Lleva en el bolsillo una ficha de junco y no lo sabe.',
      },
      {
        id: 'f5325ac5-f85f-47a5-8c27-796e454ff02b',
        name: 'Abuela Junco',
        portrait: 'gente-anciana',
        role: 'Saga cetrina guardiana de la ciénaga',
        personality:
          'Cariñosa y cruel como una abuela: ofrece sopa mientras amenaza. Le gusta que le cuenten historias.',
        goal: 'Proteger el pantano de la desecación y que se respeten los pactos antiguos.',
        secret:
          'Las botas son las anclas del hechizo que duerme a las personas. No quiere hacerles daño: les ha prometido despertarlas cuando el barón se vaya.',
      },
      {
        id: 'd6b82299-0442-40b2-81b8-ccfb0d79f2e7',
        name: 'Ilario Sauce',
        portrait: 'gente-senor-noble',
        role: 'Agrimensor al servicio del barón',
        personality: 'Educado, ingenioso y bastante cobarde. Cita fórmulas para sentirse seguro.',
        goal: 'Terminar el mapa y cobrar, sin volver a pisar el barro.',
        secret:
          'Se ha escondido en la ermita hundida. Sabe cuántos canales hay que cerrar y que el plan del barón inundaría Cañamar en la primera crecida.',
      },
    ],
    encounters: [
      {
        id: '83709877-0123-4a46-8d85-43bed8fdc1ee',
        placeId: 'fed9a472-8ed8-4de0-af38-4aee61b52364',
        foeList: [{ monsterId: 'giant-frog', count: 3 }],
        title: 'Las ranas del canal',
        foes: '3 × Rana gigante',
        notes:
          'En el primer tramo de los bajíos. Atacan desde el agua a quien camina por el borde. Huyen si matan a una. Se pueden esquivar con una vara de sondeo.',
      },
      {
        id: 'f8527452-5687-40c4-8d24-1f4ddb01722f',
        placeId: 'fed9a472-8ed8-4de0-af38-4aee61b52364',
        foeList: [{ monsterId: 'crocodile', count: 1 }],
        title: 'El canal estrecho',
        foes: '1 × Cocodrilo',
        notes:
          'En el segundo tramo de los bajíos. Acecha donde la barca tiene que pasar de a una. Se aleja si le lanzan carne o se le asusta con fuego.',
      },
      {
        id: '46cecbbd-00fd-4a7b-a419-0ae9b9c474e7',
        placeId: 'fed9a472-8ed8-4de0-af38-4aee61b52364',
        foeList: [
          { monsterId: 'will-o-wisp', count: 1 },
          { monsterId: 'sprite', count: 2 },
        ],
        title: 'Las luces que guían',
        foes: '1 × Fuego fatuo; 2 × Duende',
        notes:
          'En el tercer tramo de los bajíos. El fuego fatuo se oculta tras la niebla y atrae. Los duendes lo acompañan y bromean. Si alguien les cuenta algo gracioso o una verdad pequeña, ceden el paso.',
      },
      {
        id: 'f9b274a6-2394-41e6-a4a0-2158ebba98a1',
        placeId: '6f7169e0-96da-4804-95eb-9813b913010a',
        foeList: [
          { monsterId: 'green-hag', count: 1, name: 'Abuela Junco' },
          { monsterId: 'will-o-wisp', count: 2 },
        ],
        title: 'La guardiana de la ciénaga',
        foes: '1 × Saga cetrina (Abuela Junco); 2 × Fuego fatuo',
        notes:
          'En su cabaña. Junco prefiere hablar antes que luchar. Si se pelea, los fuegos fatuos apagan sus luces y atacan por sorpresa. Si muere la saga, las personas dormidas despiertan descalzas y confusas.',
      },
    ],
    treasures: [
      {
        id: '0566b219-d61f-4a85-b7c3-0cad25ed1c2e',
        name: 'Ahorros de Junco',
        where: 'Hueco seco bajo la cabaña',
        notes: 'Unas 120 monedas de plata y 40 de oro de viajeros de muchas épocas.',
      },
      {
        id: 'afe96a9d-a51e-4e99-9ef6-348c4b4d31c4',
        name: 'Ofrendas de la ermita',
        where: 'Trampilla bajo el altar',
        notes:
          'Anillos de latón, cuentas de ámbar y un amuleto de junco que da ventaja contra el miedo una vez al día.',
      },
      {
        id: '0b455d91-fe6f-41ae-8d67-91ebbff4c1ae',
        name: 'Mapa del barón',
        where: 'Taberna de Cañamar o ermita hundida',
        notes:
          'Con los canales anotados. Entregarlo a las barqueras vale su gratitud; entregarlo al barón, 100 monedas de oro.',
      },
    ],
    secrets: [
      {
        id: '3e5d0622-f8b1-49f9-b20e-633f5375c9f0',
        text: 'Las personas desaparecidas están vivas, dormidas en la cabaña de Abuela Junco.',
        revealWhen: 'Al seguir el hilo de lana de las botas o al llegar a la isla de los sauces.',
      },
      {
        id: '4cde9335-7094-4258-8a33-8523f94ff280',
        text: 'Las luces las envía Junco para frenar la desecación que prepara el barón, no por maldad.',
        revealWhen: 'Si hablan con el duende de la ermita o encuentran el mapa del barón.',
      },
      {
        id: '4a126ec8-4e99-431e-8377-5a0aa01ad449',
        text: 'Cada par de botas es un ancla del hechizo: mientras estén atadas, su dueña o dueño no despierta.',
        revealWhen: 'Si Junco lo explica, o si alguien desata unas botas y su pie reacciona.',
      },
      {
        id: '1eb85ce2-ff67-4e1e-8d53-860076f31577',
        text: 'El plan del barón inundaría Cañamar en la primera crecida fuerte.',
        revealWhen: 'Si Ilario Sauce confiesa, o si estudian el mapa con atención.',
      },
      {
        id: '6d84541c-95aa-41e1-afdf-d582184e986a',
        text: 'Nerea Vado pactó con Junco hace años para que su familia cruzara a salvo.',
        revealWhen: 'Si el grupo menciona la ficha de junco a Nerea o a Tomeu.',
      },
    ],
  },
};
