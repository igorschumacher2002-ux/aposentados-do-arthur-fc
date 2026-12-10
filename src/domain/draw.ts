/**
 * Algoritmo de sorteio — função pura, sem dependência de interface.
 *
 * Prioridades (da mais forte para a mais fraca):
 *  1. Tamanho dos times e jogadores bloqueados.
 *  2. Goleiros distribuídos da forma mais equilibrada possível.
 *  3. Regras "manter juntos" / "separar".
 *  4. Equilíbrio por posição e por nível técnico (opcionais).
 * Tudo o que não é determinado por essas regras é aleatório.
 */
import { pick, shuffle, type Rng } from '../lib/rng';
import type { DrawConfig, Issue, Player, PlayerGroup } from './types';

export const DEFAULT_LEVEL = 3;
export const isGK = (p: Player) => p.isGoalkeeper || p.position === 'GOL';
export const displayName = (p: Player) => p.nickname?.trim() || p.name;
export const levelOf = (p: Player) => p.level ?? DEFAULT_LEVEL;

export function teamName(config: Pick<DrawConfig, 'teamNames'>, i: number): string {
  const custom = config.teamNames[i]?.trim();
  if (custom) return custom;
  return i < 26 ? `Time ${String.fromCharCode(65 + i)}` : `Time ${i + 1}`;
}

export type Locks = Record<string, number | 'bench'>;

export interface DrawInput {
  players: Player[];
  config: DrawConfig;
  /** Jogadores que vão direto para o banco, sem disputar vaga. */
  forcedBench?: string[];
  /** Jogadores bloqueados: permanecem no time (índice) ou no banco. */
  locks?: Locks;
  rng?: Rng;
}

export interface DrawOutput {
  teams: string[][];
  reserves: string[];
  issues: Issue[];
}

export class DrawError extends Error {}

const W_GK = 1e6;
const W_RULE = 1e4;
const W_POS = 3;
const W_LEVEL = 1;
const RESTARTS = 10;

const listNames = (ids: string[], byId: Map<string, Player>) =>
  ids
    .map((id) => byId.get(id))
    .filter((p): p is Player => !!p)
    .map(displayName)
    .join(', ');

/** Mantém apenas membros presentes; grupos com menos de 2 membros são ignorados. */
function liveGroups(groups: PlayerGroup[], present: Set<string>): string[][] {
  return groups.map((g) => g.playerIds.filter((id) => present.has(id))).filter((ids) => ids.length >= 2);
}

/** Verificações feitas antes do sorteio: erros impedem, avisos explicam conflitos e faltas. */
export function precheck(input: DrawInput): Issue[] {
  const { players, config } = input;
  const issues: Issue[] = [];
  const T = config.teamCount;
  const cap = config.playersPerTeam;
  const forced = new Set(input.forcedBench ?? []);
  const pool = players.filter((p) => !forced.has(p.id));
  const byId = new Map(players.map((p) => [p.id, p]));
  const present = new Set(pool.map((p) => p.id));

  if (!Number.isInteger(T) || T < 2) {
    issues.push({ level: 'error', code: 'teams', message: 'Defina pelo menos 2 times.' });
    return issues;
  }
  if (!Number.isInteger(cap) || cap < 1) {
    issues.push({ level: 'error', code: 'size', message: 'Cada time precisa de pelo menos 1 jogador.' });
    return issues;
  }
  if (pool.length < T) {
    const missing = T - pool.length;
    issues.push({
      level: 'error',
      code: 'players',
      message: `São necessários pelo menos ${T} jogadores para formar ${T} times. ${
        missing === 1 ? 'Falta 1 jogador' : `Faltam ${missing} jogadores`
      }.`,
    });
    return issues;
  }

  const slots = T * cap;
  if (pool.length < slots) {
    const missing = slots - pool.length;
    issues.push({
      level: 'warning',
      code: 'missing-players',
      message: `${missing === 1 ? 'Falta 1 jogador' : `Faltam ${missing} jogadores`} para completar ${T} times de ${cap}. Os times serão formados com menos jogadores.`,
    });
  } else if (pool.length > slots && !config.allowReserves) {
    issues.push({
      level: 'warning',
      code: 'overflow',
      message: `Há ${pool.length - slots} jogador(es) além das vagas e os reservas estão desativados: todos serão distribuídos e os times terão mais de ${cap} jogadores.`,
    });
  }

  const gks = pool.filter(isGK);
  if (gks.length === 0) {
    issues.push({ level: 'info', code: 'gk-none', message: 'Nenhum goleiro identificado entre os participantes.' });
  } else if (gks.length < T) {
    issues.push({
      level: 'warning',
      code: 'gk-insufficient',
      message: `Há apenas ${gks.length} goleiro${gks.length > 1 ? 's' : ''} para ${T} times: não há goleiros suficientes para todos os times.`,
    });
  }

  const together = liveGroups(config.keepTogether, present);
  const apart = liveGroups(config.keepApart, present);
  const teamSize = Math.min(cap, Math.ceil(pool.length / T));
  const maxGkPerTeam = Math.ceil(gks.length / T);

  for (const g of together) {
    if (g.length > teamSize && (config.allowReserves || pool.length <= slots)) {
      issues.push({
        level: 'warning',
        code: 'conflict-together-size',
        message: `Não é possível manter juntos ${listNames(g, byId)}: o grupo tem ${g.length} jogadores e cada time comporta ${teamSize}.`,
      });
    }
    const groupGks = g.filter((id) => isGK(byId.get(id)!)).length;
    if (groupGks >= 2 && groupGks > maxGkPerTeam) {
      issues.push({
        level: 'warning',
        code: 'conflict-together-gk',
        message: `${listNames(g, byId)} não poderão ficar todos juntos: o grupo tem ${groupGks} goleiros e a distribuição equilibrada de goleiros tem prioridade.`,
      });
    }
    for (const a of apart) {
      const shared = a.filter((id) => g.includes(id));
      if (shared.length >= 2) {
        issues.push({
          level: 'warning',
          code: 'conflict-rules',
          message: `Regras em conflito: ${listNames(shared, byId)} estão marcados para ficar juntos e também para ficar separados.`,
        });
      }
    }
  }
  for (const a of apart) {
    if (a.length > T) {
      issues.push({
        level: 'warning',
        code: 'conflict-apart-size',
        message: `Não é possível separar totalmente ${listNames(a, byId)}: são ${a.length} jogadores para apenas ${T} times.`,
      });
    }
  }
  for (const g of config.keepTogether) {
    const members = g.playerIds.filter((id) => byId.has(id));
    const benched = members.filter((id) => forced.has(id));
    if (benched.length && benched.length < members.length) {
      issues.push({
        level: 'warning',
        code: 'conflict-together-bench',
        message: `${listNames(benched, byId)} está marcado como reserva e não ficará no mesmo time do restante do grupo (${listNames(members, byId)}).`,
      });
    }
  }

  if (config.balanceLevels) {
    const unrated = pool.filter((p) => !p.level).length;
    if (unrated > 0) {
      issues.push({
        level: 'info',
        code: 'level-missing',
        message: `${unrated} jogador${unrated > 1 ? 'es' : ''} sem nível técnico ${unrated > 1 ? 'foram considerados' : 'foi considerado'} nível ${DEFAULT_LEVEL} no equilíbrio.`,
      });
    }
  }
  if (config.balancePositions && !pool.some((p) => p.position)) {
    issues.push({
      level: 'info',
      code: 'position-missing',
      message: 'Nenhum participante tem posição cadastrada; o equilíbrio por posição não terá efeito.',
    });
  }
  return issues;
}

/** Custo de uma distribuição: quanto menor, mais as regras e os equilíbrios são respeitados. */
export function computeCost(teams: string[][], byId: Map<string, Player>, config: DrawConfig): number {
  const T = teams.length;
  const teamOf = new Map<string, number>();
  teams.forEach((ids, t) => ids.forEach((id) => teamOf.set(id, t)));
  let cost = 0;

  for (const ids of teams) {
    let gk = 0;
    for (const id of ids) if (isGK(byId.get(id)!)) gk++;
    cost += W_GK * gk * gk;
  }

  for (const g of config.keepTogether) {
    const m = g.playerIds.filter((id) => teamOf.has(id));
    for (let i = 0; i < m.length; i++)
      for (let j = i + 1; j < m.length; j++) if (teamOf.get(m[i]) !== teamOf.get(m[j])) cost += W_RULE;
  }
  for (const g of config.keepApart) {
    const m = g.playerIds.filter((id) => teamOf.has(id));
    for (let i = 0; i < m.length; i++)
      for (let j = i + 1; j < m.length; j++) if (teamOf.get(m[i]) === teamOf.get(m[j])) cost += W_RULE;
  }

  if (config.balancePositions) {
    const counts = new Map<string, number[]>();
    teams.forEach((ids, t) => {
      for (const id of ids) {
        const pos = byId.get(id)!.position;
        if (!pos) continue;
        let arr = counts.get(pos);
        if (!arr) counts.set(pos, (arr = new Array(T).fill(0)));
        arr[t]++;
      }
    });
    for (const arr of counts.values()) for (const c of arr) cost += W_POS * c * c;
  }

  if (config.balanceLevels) {
    let total = 0;
    let n = 0;
    const sums = teams.map((ids) => {
      let s = 0;
      for (const id of ids) s += levelOf(byId.get(id)!);
      total += s;
      n += ids.length;
      return s;
    });
    const avg = n ? total / n : 0;
    sums.forEach((s, t) => {
      const d = s - teams[t].length * avg;
      cost += W_LEVEL * d * d;
    });
  }
  return cost;
}

function computeSizes(n: number, T: number, lockedCounts: number[], rng: Rng): number[] {
  const base = Math.floor(n / T);
  const rem = n % T;
  const order = shuffle(
    Array.from({ length: T }, (_, i) => i),
    rng,
  ).sort((a, b) => lockedCounts[b] - lockedCounts[a]);
  const sizes = new Array<number>(T).fill(base);
  for (let k = 0; k < rem; k++) sizes[order[k]]++;
  // Um time com mais bloqueados do que vagas "toma" vaga do time com mais folga.
  for (let t = 0; t < T; t++) {
    while (sizes[t] < lockedCounts[t]) {
      let donor = -1;
      let slack = 0;
      for (let u = 0; u < T; u++) {
        const s = sizes[u] - lockedCounts[u];
        if (u !== t && s > slack) {
          slack = s;
          donor = u;
        }
      }
      if (donor < 0) break;
      sizes[donor]--;
      sizes[t]++;
    }
  }
  return sizes;
}

export function drawTeams(input: DrawInput): DrawOutput {
  const rng = input.rng ?? Math.random;
  const { players, config } = input;
  const issues = precheck(input);
  const fatal = issues.find((i) => i.level === 'error');
  if (fatal) throw new DrawError(fatal.message);

  const T = config.teamCount;
  const byId = new Map(players.map((p) => [p.id, p]));
  const forced = new Set((input.forcedBench ?? []).filter((id) => byId.has(id)));
  const locks = input.locks ?? {};
  const pool = players.filter((p) => !forced.has(p.id));
  const lockedBench = pool.filter((p) => locks[p.id] === 'bench').map((p) => p.id);
  const active = pool.filter((p) => locks[p.id] !== 'bench');

  const lockedTeams: string[][] = Array.from({ length: T }, () => []);
  const free: Player[] = [];
  for (const p of active) {
    const l = locks[p.id];
    if (typeof l === 'number' && l >= 0 && l < T) lockedTeams[l].push(p.id);
    else free.push(p);
  }
  const lockedIds = new Set(lockedTeams.flat());

  // --- Reservas -----------------------------------------------------------
  const slots = T * config.playersPerTeam;
  const benchCount = config.allowReserves ? Math.min(free.length, Math.max(0, active.length - slots)) : 0;
  let bench: string[] = [];
  if (benchCount > 0) {
    const lockedGk = [...lockedIds].filter((id) => isGK(byId.get(id)!)).length;
    const freeGk = shuffle(free.filter(isGK), rng);
    const needGk = Math.max(0, Math.min(T, freeGk.length + lockedGk) - lockedGk);
    const keptGk = new Set(freeGk.slice(0, needGk).map((p) => p.id));
    const grouped = new Set(config.keepTogether.flatMap((g) => g.playerIds));
    // Goleiros necessários e grupos "manter juntos" só vão para o banco se não houver alternativa.
    const order = [
      ...shuffle(free.filter((p) => !keptGk.has(p.id) && !grouped.has(p.id)), rng),
      ...shuffle(free.filter((p) => !keptGk.has(p.id) && grouped.has(p.id)), rng),
      ...shuffle(free.filter((p) => keptGk.has(p.id)), rng),
    ];
    bench = shuffle(order.slice(0, benchCount).map((p) => p.id), rng);
  }
  const benchSet = new Set(bench);
  const toPlace = free.filter((p) => !benchSet.has(p.id));

  // --- Distribuição -------------------------------------------------------
  const n = active.length - bench.length;
  const lockedCounts = lockedTeams.map((t) => t.length);
  let best: string[][] | null = null;
  let bestCost = Infinity;
  const candidates: { teams: string[][]; cost: number }[] = [];

  for (let r = 0; r < RESTARTS; r++) {
    const sizes = computeSizes(n, T, lockedCounts, rng);
    const teams = lockedTeams.map((t) => t.slice());
    const gkCount = teams.map((t) => t.filter((id) => isGK(byId.get(id)!)).length);
    const withSpace = () => teams.map((_, t) => t).filter((t) => teams[t].length < sizes[t]);

    // Goleiros primeiro: cada um vai para o time com menos goleiros (empate decidido na sorte).
    for (const p of shuffle(toPlace.filter(isGK), rng)) {
      const open = withSpace();
      const min = Math.min(...open.map((t) => gkCount[t]));
      const t = pick(open.filter((t) => gkCount[t] === min), rng);
      teams[t].push(p.id);
      gkCount[t]++;
    }
    for (const p of shuffle(toPlace.filter((p) => !isGK(p)), rng)) {
      teams[pick(withSpace(), rng)].push(p.id);
    }

    const cost = improve(teams, byId, config, lockedIds, rng);
    candidates.push({ teams, cost });
    if (cost < bestCost) {
      bestCost = cost;
      best = teams;
    }
  }
  // Entre as melhores distribuições (quase empatadas), a escolha é aleatória.
  const good = candidates.filter((c) => c.cost <= bestCost + 2.5);
  const chosen = good.length ? pick(good, rng).teams : best!;
  const teams = chosen.map((ids) => shuffle(ids, rng).sort((a, b) => Number(isGK(byId.get(b)!)) - Number(isGK(byId.get(a)!))));

  issues.push(...ruleViolations(teams, [...bench, ...lockedBench, ...forced], byId, config));
  return { teams, reserves: [...lockedBench, ...bench, ...forced], issues };
}

/** Busca local por trocas: só aceita trocas que reduzem o custo; times mantêm o tamanho. */
function improve(teams: string[][], byId: Map<string, Player>, config: DrawConfig, locked: Set<string>, rng: Rng): number {
  let cur = computeCost(teams, byId, config);
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 50) {
    improved = false;
    const pairs: [number, number, number, number][] = [];
    for (let i = 0; i < teams.length; i++)
      for (let j = i + 1; j < teams.length; j++)
        for (let a = 0; a < teams[i].length; a++) {
          if (locked.has(teams[i][a])) continue;
          for (let b = 0; b < teams[j].length; b++) if (!locked.has(teams[j][b])) pairs.push([i, a, j, b]);
        }
    for (const [i, a, j, b] of shuffle(pairs, rng)) {
      const x = teams[i][a];
      const y = teams[j][b];
      teams[i][a] = y;
      teams[j][b] = x;
      const c = computeCost(teams, byId, config);
      if (c < cur - 1e-9) {
        cur = c;
        improved = true;
      } else {
        teams[i][a] = x;
        teams[j][b] = y;
      }
    }
  }
  return cur;
}

/** Regras que não puderam ser cumpridas no resultado final, com o motivo. */
export function ruleViolations(teams: string[][], reserves: string[], byId: Map<string, Player>, config: DrawConfig): Issue[] {
  const out: Issue[] = [];
  const teamOf = new Map<string, number>();
  teams.forEach((ids, t) => ids.forEach((id) => teamOf.set(id, t)));
  const benched = new Set(reserves);

  for (const g of config.keepTogether) {
    const m = g.playerIds.filter((id) => byId.has(id));
    if (m.length < 2) continue;
    const playing = m.filter((id) => teamOf.has(id));
    const out_ = m.filter((id) => benched.has(id));
    const split = new Set(playing.map((id) => teamOf.get(id))).size > 1;
    if (!split && !(out_.length && playing.length)) continue;
    const gks = m.filter((id) => isGK(byId.get(id)!)).length;
    const reason =
      out_.length && playing.length
        ? `${listNames(out_, byId)} ficou na reserva`
        : gks >= 2
          ? 'a distribuição equilibrada de goleiros tem prioridade'
          : 'há conflito com outras regras, bloqueios ou com o tamanho dos times';
    out.push({ level: 'warning', code: 'rule-together', message: `Não foi possível manter juntos ${listNames(m, byId)}: ${reason}.` });
  }
  for (const g of config.keepApart) {
    const m = g.playerIds.filter((id) => teamOf.has(id));
    const seen = new Set<number>();
    let clash = false;
    for (const id of m) {
      const t = teamOf.get(id)!;
      if (seen.has(t)) clash = true;
      seen.add(t);
    }
    if (clash) {
      const reason = m.length > teams.length ? `são ${m.length} jogadores para ${teams.length} times` : 'há conflito com outras regras ou bloqueios';
      out.push({ level: 'warning', code: 'rule-apart', message: `Não foi possível separar totalmente ${listNames(m, byId)}: ${reason}.` });
    }
  }
  return out;
}
