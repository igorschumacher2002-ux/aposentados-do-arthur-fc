/** Modelo de dados do app do Aposentados do Arthur F.C. Nada aqui depende de React ou do navegador. */

export type PositionId = 'GOL' | 'ZAG' | 'LAT' | 'VOL' | 'MC' | 'MEI' | 'PON' | 'ATA';
export type Level = 1 | 2 | 3 | 4 | 5;

export interface Player {
  id: string;
  name: string;
  nickname?: string;
  /** Data URL de uma imagem pequena (já redimensionada). */
  avatar?: string;
  position?: PositionId;
  isGoalkeeper: boolean;
  level?: Level;
  /** 'auto' (padrão): o nível acompanha as estatísticas; 'manual': definido pelo organizador. */
  levelMode?: 'auto' | 'manual';
  /** Convidado: existe só na escalação do dia, não fica no elenco. */
  isGuest?: boolean;
  createdAt: number;
}

/** Um lançamento de estatísticas: um dia de jogo de um jogador. */
export interface StatEntry {
  id: string;
  playerId: string;
  date: string;
  games: number;
  goals: number;
  assists: number;
  /** Sorteio (dia de jogo) que originou o lançamento, quando veio da súmula. */
  recordId?: string;
  /** Presidente que lançou. */
  by?: string;
  createdAt: number;
  updatedAt: number;
}

/** Presidente conectado. */
export interface Session {
  adminId: string;
}

export type PaymentStatus = 'pago' | 'isento';

export interface Payment {
  id: string;
  /** "jogo": parte da quadra de um jogo. Os outros tipos são de versões antigas e são ignorados. */
  kind: 'jogo' | 'mensalidade' | 'diaria';
  /** Data do jogo (AAAA-MM-DD). */
  date?: string;
  /** Jogador do elenco ou convidado que pagou. */
  personId?: string;
  personName?: string;
  /** Campos de versões antigas. */
  playerId?: string;
  month?: string;
  recordId?: string;
  guestId?: string;
  guestName?: string;
  status: PaymentStatus;
  /** Valor em centavos. */
  amount: number;
  at: number;
  by: string;
}

export interface Finance {
  /** Valor padrão da quadra por jogo, em centavos. */
  courtFee: number;
  /** Valor da quadra mudado só em um jogo (data → centavos). */
  gameCosts: Record<string, number>;
  payments: Payment[];
}

export type PlayerInput = Omit<Player, 'id' | 'createdAt' | 'isGuest'>;

export interface PlayerGroup {
  id: string;
  playerIds: string[];
}

export interface DrawConfig {
  teamCount: number;
  playersPerTeam: number;
  /** Nomes personalizados; posições vazias usam "Time A", "Time B"... */
  teamNames: string[];
  balanceGoalkeepers: boolean;
  balancePositions: boolean;
  balanceLevels: boolean;
  keepTogether: PlayerGroup[];
  keepApart: PlayerGroup[];
  /** Quando há mais jogadores que vagas, os excedentes viram reservas. */
  allowReserves: boolean;
  /** Jogadores marcados como reserva disputam vaga nos times (true) ou vão direto ao banco (false). */
  includeReservesInDraw: boolean;
}

export interface MatchInfo {
  name: string;
  date: string;
  time: string;
  location: string;
}

export interface MatchDraft {
  match: MatchInfo;
  participantIds: string[];
  /** Participantes marcados previamente como reserva. */
  benchIds: string[];
  /** Convidados do dia (não ficam no elenco). */
  guests: Player[];
  config: DrawConfig;
}

export interface TeamResult {
  name: string;
  color: string;
  playerIds: string[];
}

export interface ChangeLog {
  at: number;
  text: string;
}

export interface DrawRecord {
  id: string;
  match: MatchInfo;
  createdAt: number;
  updatedAt: number;
  config: DrawConfig;
  /** Cópia dos participantes no momento do sorteio (o histórico sobrevive a edições/exclusões). */
  players: Player[];
  benchIds: string[];
  teams: TeamResult[];
  reserves: string[];
  /** Resultado de um sorteio feito apenas entre os reservas. */
  reserveTeams?: TeamResult[];
  lockedIds: string[];
  issues: Issue[];
  changes: ChangeLog[];
  drawCount: number;
  /** Presidente que fez o sorteio. */
  createdBy?: string;
}

export interface Settings {
  theme: 'dark' | 'light';
  animation: boolean;
  defaultTeamCount: number;
  defaultPlayersPerTeam: number;
  /** Hash do PIN de cada presidente (id → hash). */
  adminPins: Record<string, string>;
}

export interface Issue {
  level: 'error' | 'warning' | 'info';
  code: string;
  message: string;
}

export interface AppData {
  version: 1;
  players: Player[];
  stats: StatEntry[];
  finance: Finance;
  draft: MatchDraft;
  history: DrawRecord[];
  currentId: string | null;
  settings: Settings;
}
