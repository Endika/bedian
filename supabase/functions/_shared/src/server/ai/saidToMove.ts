// Generated from src/server/ai/saidToMove.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Beginnings of the words, with no accents, by which a player says that somebody walks. */
const WALKS: readonly string[] =
  'abalanz,acerc,acerqu,alej,ando,andamos,andar,apart,aproxim,arrastr,atraves,atravies,avanc,avanz,bajamos,bajar,bajo,camin,coloc,coloqu,corr,cruzamos,cruzar,cruzo,cubr,deslic,desliz,desplac,desplaz,dirig,dirij,entramos,entrar,entro,escabull,escal,escap,escond,flanque,huimos,huir,huy,lleg,me echo,me lanzo,me pongo,me voy,mov,muev,ocult,paso al,paso entre,paso junto,paso por,pasos,persegu,persig,posicion,refugi,repleg,replieg,retir,retroced,rode,salgo,salimos,salir,salt,situ,subimos,subir,subo,trep,un paso,vamos al,vamos hacia,vamos hasta,vengo,voy al,voy hacia,voy hasta,voy junto'.split(
    ',',
  );

/** The yes to a game master who asked whether they move. */
const AGREES = /^\s*(s[ií]|vale|ok|okay|claro|adelante|hazlo|venga|dale|de acuerdo)\s*(\p{P}|$)/iu;

const plainWords = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();

const walks = (words: string): boolean => WALKS.some((walk) => ` ${words}`.includes(` ${walk}`));

const CLAUSES = /\p{P}|\s(?:y|e|luego|despu[eé]s|entonces)\s/iu;

/** Whether a player writes of one walk and then of another, as who comes closer, strikes and leaves. */
export const saysTwoWalks = (wrote: string): boolean =>
  wrote.split(CLAUSES).filter((clause) => walks(plainWords(clause))).length > 1;

/** Whether the words that the model quotes are of the player, and say that somebody walks. */
export function saidToMove(quoted: string, wrote: string): boolean {
  const words = plainWords(quoted);
  if (!` ${plainWords(wrote)} `.includes(` ${words} `)) return false;
  return AGREES.test(wrote) || walks(words);
}

/** Whether a player says, by its name in the rules, that they take the action that spares them the blows of leaving. */
export const saysDisengage = (wrote: string): boolean =>
  ` ${plainWords(wrote)}`.includes(' destrab');

const ASIDE = [' apart', ' atras', ' retroced', ' retir', ' alej'];
const CASTS = [' lanz', ' conjur', ' hechiz'];

/** Whether a player steps back or aside and casts from there. */
export function castsFromAside(wrote: string): boolean {
  const words = ` ${plainWords(wrote)}`;
  return [ASIDE, CASTS].every((starts) => starts.some((start) => words.includes(start)));
}
