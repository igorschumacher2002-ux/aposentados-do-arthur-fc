import type { Level, PositionId } from './types';

export interface PositionDef {
  id: PositionId;
  label: string;
  short: string;
  /** Linha no campo, do gol (0) ao ataque (5). */
  line: number;
}

export const POSITIONS: PositionDef[] = [
  { id: 'GOL', label: 'Goleiro', short: 'GOL', line: 0 },
  { id: 'ZAG', label: 'Zagueiro', short: 'ZAG', line: 1 },
  { id: 'LAT', label: 'Lateral', short: 'LAT', line: 1 },
  { id: 'VOL', label: 'Volante', short: 'VOL', line: 2 },
  { id: 'MC', label: 'Meio-campo', short: 'MC', line: 3 },
  { id: 'MEI', label: 'Meia-atacante', short: 'MEI', line: 4 },
  { id: 'PON', label: 'Ponta', short: 'PON', line: 5 },
  { id: 'ATA', label: 'Atacante', short: 'ATA', line: 5 },
];

export const POSITION_BY_ID = Object.fromEntries(POSITIONS.map((p) => [p.id, p])) as Record<PositionId, PositionDef>;

export const LEVELS: { value: Level; label: string }[] = [
  { value: 1, label: 'Iniciante' },
  { value: 2, label: 'Intermediário' },
  { value: 3, label: 'Bom' },
  { value: 4, label: 'Muito bom' },
  { value: 5, label: 'Excelente' },
];

export const TEAM_COLORS = ['#3b82f6', '#f59e0b', '#f43f5e', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316', '#ec4899'];

export const teamColor = (i: number) => TEAM_COLORS[i % TEAM_COLORS.length];
