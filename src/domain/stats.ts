/**
 * Estatísticas dos jogadores e nível automático. Funções puras.
 *
 * Cada lançamento registra quantos jogos o jogador disputou em um dia,
 * quantos gols fez e quantas assistências deu. O nível automático vem do
 * índice de participação: (gols + 0,75 × assistências) ÷ jogos.
 */
import type { Level, Player, StatEntry } from './types';

/** Jogos mínimos para o nível passar a ser calculado pelas estatísticas. */
export const MIN_GAMES_FOR_AUTO_LEVEL = 3;
export const ASSIST_WEIGHT = 0.75;

/** Índice mínimo para cada nível (o nível 1 começa em 0). */
export const LEVEL_THRESHOLDS: { level: Level; min: number }[] = [
  { level: 1, min: 0 },
  { level: 2, min: 0.3 },
  { level: 3, min: 0.7 },
  { level: 4, min: 1.2 },
  { level: 5, min: 2 },
];

export interface StatInput {
  date: string;
  games: number;
  goals: number;
  assists: number;
}

export interface PlayerTotals {
  entries: number;
  games: number;
  goals: number;
  assists: number;
  goalsPerGame: number;
  assistsPerGame: number;
  /** Índice de participação: (gols + 0,75 × assistências) ÷ jogos. */
  index: number;
}

export const LIMITS = { games: 30, goals: 99, assists: 99 };

/** Valida um lançamento; devolve a mensagem de erro ou null. */
export function validateStat(input: StatInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return 'Informe a data do jogo.';
  const ints = [input.games, input.goals, input.assists];
  if (ints.some((n) => !Number.isInteger(n) || n < 0)) return 'Use apenas números inteiros, sem valores negativos.';
  if (input.games < 1) return 'Informe pelo menos 1 jogo.';
  if (input.games > LIMITS.games) return `No máximo ${LIMITS.games} jogos por lançamento.`;
  if (input.goals > LIMITS.goals || input.assists > LIMITS.assists) return `No máximo ${LIMITS.goals} gols e ${LIMITS.assists} assistências por lançamento.`;
  return null;
}

export function totalsOf(entries: StatEntry[]): PlayerTotals {
  let games = 0;
  let goals = 0;
  let assists = 0;
  for (const e of entries) {
    games += e.games;
    goals += e.goals;
    assists += e.assists;
  }
  return {
    entries: entries.length,
    games,
    goals,
    assists,
    goalsPerGame: games ? goals / games : 0,
    assistsPerGame: games ? assists / games : 0,
    index: games ? (goals + ASSIST_WEIGHT * assists) / games : 0,
  };
}

export function levelFromIndex(index: number): Level {
  let level: Level = 1;
  for (const t of LEVEL_THRESHOLDS) if (index >= t.min) level = t.level;
  return level;
}

export type AutoLevelStatus =
  | { kind: 'manual' }
  | { kind: 'goalkeeper' }
  | { kind: 'warming-up'; gamesLeft: number }
  | { kind: 'auto'; level: Level; next: { level: Level; min: number } | null };

/** Diz se o nível do jogador é calculado e, se for, qual é. */
export function autoLevelStatus(player: Pick<Player, 'levelMode' | 'isGoalkeeper' | 'position'>, totals: PlayerTotals): AutoLevelStatus {
  if (player.levelMode === 'manual') return { kind: 'manual' };
  if (player.isGoalkeeper || player.position === 'GOL') return { kind: 'goalkeeper' };
  if (totals.games < MIN_GAMES_FOR_AUTO_LEVEL) return { kind: 'warming-up', gamesLeft: MIN_GAMES_FOR_AUTO_LEVEL - totals.games };
  const level = levelFromIndex(totals.index);
  const next = LEVEL_THRESHOLDS.find((t) => t.level === level + 1) ?? null;
  return { kind: 'auto', level, next };
}

/** Nível que o jogador deve ter depois de uma mudança nas estatísticas. */
export function effectiveLevel(player: Player, entries: StatEntry[]): Level | undefined {
  const s = autoLevelStatus(player, totalsOf(entries));
  return s.kind === 'auto' ? s.level : player.level;
}

export const formatAvg = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Hash simples (FNV-1a) para não guardar códigos de acesso em texto puro. */
export function hashPin(pin: string, salt: string): string {
  let h = 0x811c9dc5;
  for (const ch of `${salt}:${pin}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export const isValidPin = (pin: string) => /^\d{4,6}$/.test(pin);
