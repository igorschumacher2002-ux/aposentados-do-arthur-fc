import { isGK, levelOf } from './draw';
import type { DrawConfig, Player, PositionId } from './types';

export interface TeamStats {
  count: number;
  goalkeepers: number;
  /** Soma dos níveis cadastrados (sem estimar quem não tem nível). */
  levelSum: number;
  rated: number;
  /** Soma usada no equilíbrio: quem não tem nível conta como nível 3. */
  balanceSum: number;
  positions: Partial<Record<PositionId, number>>;
}

export function teamStats(ids: string[], byId: Map<string, Player>): TeamStats {
  const s: TeamStats = { count: 0, goalkeepers: 0, levelSum: 0, rated: 0, balanceSum: 0, positions: {} };
  for (const id of ids) {
    const p = byId.get(id);
    if (!p) continue;
    s.count++;
    if (isGK(p)) s.goalkeepers++;
    if (p.level) {
      s.levelSum += p.level;
      s.rated++;
    }
    s.balanceSum += levelOf(p);
    if (p.position) s.positions[p.position] = (s.positions[p.position] ?? 0) + 1;
  }
  return s;
}

export interface BalanceSnapshot {
  gkSpread: number;
  levelSpread: number;
  positionSpread: number;
}

const spread = (v: number[]) => (v.length ? Math.max(...v) - Math.min(...v) : 0);

export function balanceSnapshot(teams: string[][], byId: Map<string, Player>): BalanceSnapshot {
  const stats = teams.map((t) => teamStats(t, byId));
  const positions = new Set(stats.flatMap((s) => Object.keys(s.positions) as PositionId[]));
  let positionSpread = 0;
  for (const pos of positions) positionSpread += spread(stats.map((s) => s.positions[pos] ?? 0));
  return {
    gkSpread: spread(stats.map((s) => s.goalkeepers)),
    levelSpread: spread(stats.map((s) => s.balanceSum)),
    positionSpread,
  };
}

/** Descreve como uma alteração manual piorou o equilíbrio; null se não piorou. */
export function describeImpact(before: BalanceSnapshot, after: BalanceSnapshot, config: DrawConfig): string | null {
  const parts: string[] = [];
  if (after.gkSpread > before.gkSpread && after.gkSpread > 1) parts.push('os goleiros ficaram mal distribuídos');
  if (config.balanceLevels && after.levelSpread > before.levelSpread)
    parts.push(`a diferença de nível entre os times passou de ${before.levelSpread} para ${after.levelSpread}`);
  if (config.balancePositions && after.positionSpread > before.positionSpread) parts.push('as posições ficaram menos equilibradas');
  return parts.length ? `Times menos equilibrados: ${parts.join(' e ')}.` : null;
}
