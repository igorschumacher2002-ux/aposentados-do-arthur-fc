/** Edições manuais do resultado (troca e movimentação). Funções puras. */

export interface Lineup {
  teams: string[][];
  reserves: string[];
}

export type Place = number | 'bench';

export function placeOf(l: Lineup, id: string): Place | null {
  const t = l.teams.findIndex((ids) => ids.includes(id));
  if (t >= 0) return t;
  return l.reserves.includes(id) ? 'bench' : null;
}

const clone = (l: Lineup): Lineup => ({ teams: l.teams.map((t) => t.slice()), reserves: l.reserves.slice() });
const listAt = (l: Lineup, p: Place) => (p === 'bench' ? l.reserves : l.teams[p]);

/** Troca dois jogadores de lugar (entre times ou entre time e banco). */
export function swapPlayers(l: Lineup, a: string, b: string): Lineup {
  const pa = placeOf(l, a);
  const pb = placeOf(l, b);
  if (pa === null || pb === null || a === b) return l;
  const next = clone(l);
  const la = listAt(next, pa);
  const lb = listAt(next, pb);
  const ia = la.indexOf(a);
  const ib = lb.indexOf(b);
  la[ia] = b;
  lb[ib] = a;
  return next;
}

/** Move um jogador para outro time ou para o banco. */
export function movePlayer(l: Lineup, id: string, target: Place): Lineup {
  const from = placeOf(l, id);
  if (from === null || from === target) return l;
  if (target !== 'bench' && !l.teams[target]) return l;
  const next = clone(l);
  const src = listAt(next, from);
  src.splice(src.indexOf(id), 1);
  listAt(next, target).push(id);
  return next;
}
