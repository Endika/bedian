import { withBase } from '../../application/navigation/paths';
import { PageHeader } from '../layout/PageHeader';

const CONTACT = 'endika2@gmail.com';

export function Privacy() {
  return (
    <div class="prose">
      <PageHeader title="Política de privacidad" />

      <h2>Quién se encarga de tus datos</h2>
      <p>
        Bedian es un proyecto personal de Endika, que es la persona responsable del tratamiento.
      </p>

      <h2>Qué datos tratamos</h2>
      <p>
        Tu email, tu nombre visible y la fecha en que creaste la cuenta. Al registrarte, tu nombre
        visible es «Alma errante» con un número, nunca algo sacado de tu email; puedes cambiarlo
        cuando quieras. Lo ven las personas que se sientan contigo en una campaña. La contraseña
        solo se guarda cifrada de forma irreversible (un hash), nunca en claro. El proveedor de
        cuentas conserva registros de seguridad con tu IP y tu navegador cuando entras. La web se
        aloja en GitHub Pages, que también registra las IP de quien la visita. No usamos cookies de
        seguimiento. Para encontrar fallos y vigilar lo que cuesta la inteligencia artificial,
        nuestro servidor apunta en PostHog cada vez que la usa: la tarea, el modelo, el tamaño, el
        coste, lo que tarda y el código del error si falla. También se apuntan los fallos del
        servidor y los de la web en tu navegador: el tipo de fallo, el punto del código, la pantalla
        y la versión. Nunca se apunta quién eres, en qué campaña juegas ni nada de lo que escribes,
        y si tu navegador pide que no se te rastree, no manda nada. Si creas personajes, guardamos
        sus fichas, incluido el texto libre y opcional de personalidad (rasgos, ideales, vínculos,
        defectos y relaciones): están en nuestra base de datos, en la UE, y solo las ves tú. Si
        creas mapas, guardamos sus datos (nombre, rejilla, muros, zonas, luces y fichas) en las
        mismas condiciones. Tu navegador guarda la sesión para que no tengas que entrar cada vez, y
        el tema que eliges. Si abres una mesa de pruebas o una campaña, guardamos su título, el
        perfil de reglas y quién participa y con qué papel (de momento, solo tú), en la misma base
        de datos, y solo ven la campaña quienes participan. Al descargar tus datos ves tus campañas
        y cuántas personas participan en cada una, nunca sus identificadores. Cada tirada de dados
        se hace en nuestro servidor y se guarda con quién la hizo, la notación, el motivo que
        escribas (hasta 80 caracteres), el resultado y la fecha; la ven quienes participan en la
        campaña y se incluye en tu descarga. Si eliges una tirada oculta (solo para ti o para el
        máster), el grupo ve solo un sello, una huella que no revela el resultado; el resultado y
        una clave aleatoria se guardan aparte, solo los lee quien puede (tú, o quienes hacen de
        máster en las tiradas para el máster) y salen al público únicamente cuando el máster las
        revela. Tu descarga incluye los resultados ocultos de tus propias tiradas, nunca los de
        tiradas ajenas. Si el máster activa los dados físicos, puedes anotar lo que salió en dados
        de verdad: se guarda y se descarga como cualquier otra tirada, marcada como «dado físico», y
        es siempre pública. Si subes imágenes, como el fondo de un mapa, tu navegador las recodifica
        antes de enviarlas (así no llevan los datos de la cámara ni la ubicación) y se guardan como
        ficheros privados: los ves tú y, si los usas en una mesa, quienes participan en ella. La
        lista de tus ficheros se incluye en tu descarga. Lo que ocurre en una mesa se anota en el
        registro de la partida: tus mensajes del chat (lo que hace tu personaje, lo que dice y tus
        comentarios fuera de personaje), con la fecha y quién los escribió. Lo ven quienes
        participan en la mesa, o solo el máster o la persona a quien va dirigido cuando así se
        indica; nadie lo modifica y se descarga en tu archivo, con lo que escribiste o se te dirigió
        a ti. Se borra con la campaña o con tu cuenta. Si nos mandas un mensaje con el pergamino,
        guardamos lo que escribes y, salvo que quites la marca, lo que tenías en pantalla en ese
        momento: la página, la versión de la web, tu navegador, el tamaño de tu pantalla, las
        últimas peticiones y errores de la web y, si estabas en una mesa, el tablero, el combate y
        las últimas líneas del registro tal como los veías. Solo lo lee la persona responsable, para
        encontrar fallos y mejorar el juego; se incluye en tu descarga y se borra con tu cuenta.
      </p>

      <h2>Para qué los usamos</h2>
      <p>Para crear tu cuenta, dejarte entrar y guardar tus partidas.</p>

      <h2>Por qué podemos hacerlo</h2>
      <p>
        Porque necesitamos esos datos para darte el servicio que pides (artículo 6.1.b del RGPD).
      </p>

      <h2>Quién más interviene</h2>
      <p>
        Supabase (Unión Europea) aloja las cuentas y la base de datos en una región de la UE, con
        cláusulas contractuales tipo para cualquier acceso desde fuera de la UE. Si entras con
        Google, Google nos facilita tu email y aplica su propia política. Si juegas con el máster de
        inteligencia artificial, Amazon Bedrock (Unión Europea) procesa el texto de juego; el
        detalle está en «Inteligencia artificial», más abajo. Cloudflare (R2, con jurisdicción de la
        Unión Europea) guarda los ficheros que subes y actúa como encargado del tratamiento. Además,
        Cloudflare Turnstile comprueba en el registro, el inicio de sesión y la recuperación de
        contraseña que quien usa la web es una persona; para ello Cloudflare trata datos técnicos de
        tu navegador, según su{' '}
        <a href="https://www.cloudflare.com/turnstile-privacy-policy/" rel="noopener noreferrer">
          política de privacidad de Turnstile
        </a>
        . PostHog (Unión Europea) guarda esas medidas y esos fallos, sin nada que diga de quién son.
        Cuando el fallo es de la web, le llega la IP de tu conexión, como a cualquier servidor, y le
        pedimos que no la guarde con el fallo.
      </p>

      <h2>Inteligencia artificial</h2>
      <p>
        Cuando usas la inteligencia artificial (el máster, los acompañantes o la ayuda para escribir
        una campaña o un mapa), el texto de juego (lo que escribes en la partida, lo que narra el
        máster y tus fichas de personaje, no los datos de tu cuenta) se envía a Amazon Bedrock
        (AWS), en una región de la Unión Europea, que actúa como encargado del tratamiento. Nunca
        enviamos tu email ni tu contraseña. Según las condiciones de AWS, esos textos no se usan
        para entrenar modelos. Evita escribir datos personales, tuyos o de otras personas, en el
        texto de juego. Puedes jugar con una persona como máster, sin enviar nada, y borrar tu
        cuenta cuando quieras, como se explica en «Tus derechos».
      </p>

      <h2>Cuánto tiempo los guardamos</h2>
      <p>
        Mientras tengas la cuenta. Al borrarla se eliminan al instante tu cuenta, tu perfil, tus
        personajes, tus mapas, tus campañas, tus tiradas y los mensajes que nos hayas mandado, con
        los de la mesa; los registros técnicos de seguridad del proveedor (IP y fecha de acceso) se
        borran solos pasado un tiempo limitado. Tus ficheros se borran del almacén antes que la
        cuenta.
      </p>

      <h2>Tus derechos</h2>
      <p>
        Puedes borrar y descargar tus datos, personajes, mapas, campañas y tiradas incluidos
        (también los mensajes de la mesa), desde «<a href={withBase('/cuenta')}>Mi cuenta</a>
        », donde también cambias tu nombre visible. Para cualquier otra petición, como la limitación
        del tratamiento o la oposición a él, escribe a <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        También puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
      </p>
    </div>
  );
}
