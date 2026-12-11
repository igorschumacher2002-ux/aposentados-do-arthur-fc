import { create } from 'zustand';
import { storage } from '../data/storage';
import { checkClubKey, CloudSync, readClubKey, writeClubKey, type CloudStatus } from '../data/cloud';
import { cloudConfigured } from '../data/cloudConfig';
import { balanceSnapshot, describeImpact } from '../domain/balance';
import { displayName, drawTeams, DrawError, ruleViolations, teamName, type Locks } from '../domain/draw';
import { movePlayer, placeOf, swapPlayers, type Lineup, type Place } from '../domain/editing';
import { findDuplicate, nameKey, normalizeName } from '../domain/players';
import { teamColor } from '../domain/positions';
import { formatDate } from '../domain/share';
import { effectiveLevel, hashPin, isValidPin, validateStat, type StatInput } from '../domain/stats';
import { ADMINS, adminName, CLUB_NAME } from '../domain/club';
import { DEFAULT_COURT_FEE, gameDays, gamePayment, type Attendee } from '../domain/finance';
import type { AppData, DrawConfig, DrawRecord, Finance, Issue, Level, MatchDraft, MatchInfo, Player, PlayerInput, Session, Settings, StatEntry, TeamResult } from '../domain/types';
import { uid } from '../lib/rng';

const DEFAULT_SETTINGS: Settings = { theme: 'dark', animation: true, defaultTeamCount: 2, defaultPlayersPerTeam: 6, adminPins: {} };
const DEFAULT_FINANCE: Finance = { courtFee: DEFAULT_COURT_FEE, gameCosts: {}, payments: [] };

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const defaultConfig = (s: Settings): DrawConfig => ({
  teamCount: s.defaultTeamCount,
  playersPerTeam: s.defaultPlayersPerTeam,
  teamNames: [],
  balanceGoalkeepers: true,
  balancePositions: false,
  balanceLevels: false,
  keepTogether: [],
  keepApart: [],
  allowReserves: true,
  includeReservesInDraw: true,
});

const newDraft = (s: Settings): MatchDraft => ({
  match: { name: '', date: todayIso(), time: '', location: '' },
  participantIds: [],
  benchIds: [],
  guests: [],
  config: defaultConfig(s),
});

type Result<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };

interface AppState {
  ready: boolean;
  saveError: string | null;
  /** Situação da sincronização com o banco do clube. */
  cloud: CloudStatus;
  /** Falta digitar a senha do clube neste aparelho. */
  needClubKey: boolean;
  pendingAnim: boolean;
  players: Player[];
  stats: StatEntry[];
  finance: Finance;
  draft: MatchDraft;
  history: DrawRecord[];
  currentId: string | null;
  settings: Settings;
  /** Presidente conectado; null = tela de acesso. */
  session: Session | null;
  /** Perfil aberto na tela de perfil. */
  profileId: string | null;

  init(): Promise<void>;
  connectClub(key: string): Promise<Result>;
  // acesso (presidentes)
  loginAdmin(adminId: string, pin: string): boolean;
  createAdminPin(adminId: string, pin: string): Result;
  changeMyPin(current: string, next: string): Result;
  resetAdminPin(adminId: string): void;
  logout(): void;
  openProfile(id: string): void;
  // financeiro
  setCourtFee(cents: number): void;
  /** Valor da quadra só neste jogo; null volta ao valor padrão. */
  setGameCost(date: string, cents: number | null): void;
  setGamePaid(date: string, people: Attendee[], paid: boolean): void;
  // convidados
  addGuest(input: { name: string; isGoalkeeper: boolean; level?: Level; position?: Player['position'] }): Result<{ guest: Player }>;
  removeGuest(id: string): void;
  // súmula do dia
  saveMatchStats(recordId: string, rows: { playerId: string; games: number; goals: number; assists: number }[]): Result<{ saved: number; changes: { name: string; change: LevelChange }[] }>;
  // estatísticas
  addStat(playerId: string, input: StatInput): Result<{ level?: LevelChange }>;
  updateStat(id: string, input: StatInput): Result<{ level?: LevelChange }>;
  deleteStat(id: string): { level?: LevelChange };
  // jogadores
  addPlayer(input: PlayerInput): Result<{ player: Player }>;
  addPlayers(list: { name: string; isGoalkeeper: boolean }[], selectForMatch?: boolean): { added: number; skipped: number };
  updatePlayer(id: string, input: PlayerInput): Result;
  removePlayers(ids: string[]): void;
  // partida
  setMatch(patch: Partial<MatchInfo>): void;
  setConfig(patch: Partial<DrawConfig>): void;
  toggleParticipant(id: string): void;
  setParticipants(ids: string[]): void;
  toggleBench(id: string): void;
  addGroup(kind: 'keepTogether' | 'keepApart', ids: string[]): void;
  removeGroup(kind: 'keepTogether' | 'keepApart', id: string): void;
  resetDraft(): void;
  // sorteio
  runDraw(): Result;
  redraw(keepLocks: boolean): Result;
  swap(a: string, b: string): string | null;
  move(id: string, target: Place): string | null;
  toggleLock(id: string): void;
  drawReserves(teamCount: number): Result;
  clearReserveTeams(): void;
  clearResult(): void;
  consumeAnim(): void;
  // histórico
  openRecord(id: string): void;
  deleteRecord(id: string): void;
  clearHistory(): void;
  reuseFromRecord(id: string, what: { participants: boolean; config: boolean; match: boolean }): void;
  // configurações e dados
  setSettings(patch: Partial<Settings>): void;
  exportData(): string;
  importData(json: string): Result;
  resetAll(): void;
}

export interface LevelChange {
  from?: Level;
  to?: Level;
}

const SESSION_KEY = 'racha-facil:presidente';
function readSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
function writeSession(s: Session | null) {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* sessionStorage indisponível */
  }
}

/** Mantém a sessão só se o presidente existe e já tem PIN. */
function resolveSession(settings: Settings, saved: Session | null): Session | null {
  return saved && ADMINS.some((a) => a.id === saved.adminId) && settings.adminPins[saved.adminId] ? saved : null;
}

let cloud: CloudSync | null = null;

const pinSalt = (adminId: string) => `presidente:${adminId}`;
export const GUEST_PREFIX = 'convidado-';

const snapshot = (s: AppState): AppData => ({
  version: 1,
  players: s.players,
  stats: s.stats,
  finance: s.finance,
  draft: s.draft,
  history: s.history,
  currentId: s.currentId,
  settings: s.settings,
});

/** Aceita dados salvos por versões anteriores ou incompletos sem quebrar a aplicação. */
function hydrate(data: Partial<AppData> | null): Pick<AppState, 'players' | 'stats' | 'finance' | 'draft' | 'history' | 'currentId' | 'settings'> {
  const raw = (data?.settings ?? {}) as Partial<Settings> & { organizerPinHash?: string };
  const { organizerPinHash: _old, ...rest } = raw;
  void _old;
  const settings: Settings = { ...DEFAULT_SETTINGS, ...rest, adminPins: { ...(rest.adminPins ?? {}) } };
  const players = Array.isArray(data?.players)
    ? data!.players!.filter((p) => p && p.id && p.name && !p.isGuest).map(({ pinHash: _pin, ...p }: Player & { pinHash?: string }) => (void _pin, p))
    : [];
  const f = data?.finance;
  const finance: Finance = {
    courtFee: Number.isFinite(f?.courtFee) ? f!.courtFee : DEFAULT_COURT_FEE,
    gameCosts: f?.gameCosts && typeof f.gameCosts === 'object' ? { ...f.gameCosts } : {},
    payments: Array.isArray(f?.payments) ? f!.payments.filter((x) => x && x.id && x.kind === 'jogo' && x.date && x.personId) : [],
  };
  const ids = new Set(players.map((p) => p.id));
  const stats = Array.isArray(data?.stats) ? data!.stats!.filter((e) => e && e.id && ids.has(e.playerId) && validateStat(e) === null) : [];
  const history = Array.isArray(data?.history) ? data!.history!.filter((r) => r && r.id && Array.isArray(r.teams)) : [];
  const base = newDraft(settings);
  const d = data?.draft;
  const draft: MatchDraft = d
    ? {
        match: { ...base.match, ...d.match },
        participantIds: (d.participantIds ?? []).filter((id) => players.some((p) => p.id === id)),
        benchIds: d.benchIds ?? [],
        guests: Array.isArray(d.guests) ? d.guests.filter((g) => g && g.id && g.name).map((g) => ({ ...g, isGuest: true })) : [],
        config: { ...base.config, ...d.config },
      }
    : base;
  const currentId = history.some((r) => r.id === data?.currentId) ? data!.currentId! : null;
  return { players, stats, finance, draft, history, currentId, settings };
}

const lineupOf = (r: DrawRecord): Lineup => ({ teams: r.teams.map((t) => t.playerIds), reserves: r.reserves });
const placeLabel = (r: DrawRecord, p: Place | null) => (p === 'bench' || p === null ? 'Reservas' : r.teams[p].name);

export const useAppStore = create<AppState>((set, get) => {
  /** Aplica uma edição ao sorteio aberto e registra a alteração no histórico. */
  const editCurrentById = (id: string, fn: (r: DrawRecord) => DrawRecord) =>
    set((s) => ({ history: s.history.map((r) => (r.id === id ? { ...fn(r), updatedAt: Date.now() } : r)) }));

  const editCurrent = (fn: (r: DrawRecord) => DrawRecord) =>
    set((s) => ({
      history: s.history.map((r) => (r.id === s.currentId ? { ...fn(r), updatedAt: Date.now() } : r)),
    }));

  const applyLineup = (r: DrawRecord, l: Lineup, log: string): DrawRecord => {
    const byId = new Map(r.players.map((p) => [p.id, p]));
    const keep = r.issues.filter((i) => !i.code.startsWith('rule-'));
    return {
      ...r,
      teams: r.teams.map((t, i) => ({ ...t, playerIds: l.teams[i] })),
      reserves: l.reserves,
      issues: [...keep, ...ruleViolations(l.teams, l.reserves, byId, r.config)],
      changes: [...r.changes, { at: Date.now(), text: log }],
    };
  };

  const manualEdit = (next: (l: Lineup) => Lineup, log: (r: DrawRecord) => string): string | null => {
    const r = get().history.find((x) => x.id === get().currentId);
    if (!r) return null;
    const before = lineupOf(r);
    const after = next(before);
    if (after === before) return null;
    const byId = new Map(r.players.map((p) => [p.id, p]));
    const impact = describeImpact(balanceSnapshot(before.teams, byId), balanceSnapshot(after.teams, byId), r.config);
    editCurrent((rec) => applyLineup(rec, after, log(rec) + (impact ? ' (equilíbrio piorou)' : '')));
    return impact;
  };

  /** Grava um novo conjunto de lançamentos e recalcula o nível do jogador. */
  const commitStats = (playerId: string, stats: StatEntry[]): LevelChange | undefined => {
    const player = get().players.find((p) => p.id === playerId);
    if (!player) return undefined;
    const level = effectiveLevel(
      player,
      stats.filter((e) => e.playerId === playerId),
    );
    set((s) => ({ stats, players: level === player.level ? s.players : s.players.map((p) => (p.id === playerId ? { ...p, level } : p)) }));
    return level === player.level ? undefined : { from: player.level, to: level };
  };

  /** Só presidentes conectados alteram estatísticas. */
  const mayEditStats = (_playerId: string) => !!get().session;
  const me = () => get().session?.adminId ?? '';

  const startCloud = async (key: string) => {
    cloud?.stop();
    cloud = new CloudSync(key, {
      getData: () => snapshot(get()),
      applyData: (d) =>
        set((s) => ({
          players: d.players,
          stats: d.stats,
          finance: d.finance,
          draft: d.draft,
          history: d.history,
          currentId: d.currentId,
          settings: d.settings,
          session: resolveSession(d.settings, s.session),
        })),
      setStatus: (cloudStatus) => get().cloud !== cloudStatus && set({ cloud: cloudStatus }),
      onDenied: () => {
        cloud?.stop();
        cloud = null;
        writeClubKey(null);
        writeSession(null);
        set({ needClubKey: true, cloud: 'off', session: null });
      },
    });
    // Sem resposta em 8 s, abre com os dados do aparelho e continua tentando.
    await Promise.race([cloud.start(), new Promise((r) => setTimeout(r, 8000))]);
  };

  return {
    ready: false,
    saveError: null,
    cloud: 'off',
    needClubKey: false,
    pendingAnim: false,
    session: null,
    profileId: null,
    stats: [],
    finance: DEFAULT_FINANCE,
    players: [],
    history: [],
    currentId: null,
    settings: DEFAULT_SETTINGS,
    draft: newDraft(DEFAULT_SETTINGS),

    async init() {
      const data = hydrate(await storage.load());
      set({ ...data, session: resolveSession(data.settings, readSession()), profileId: null });
      if (cloudConfigured()) {
        const key = readClubKey();
        if (key) await startCloud(key);
        else set({ needClubKey: true });
      }
      set({ ready: true });
    },
    async connectClub(key) {
      const clean = key.trim();
      if (!clean) return { ok: false, error: 'Digite a senha do clube.' };
      const res = await checkClubKey(clean);
      if (res === 'denied') return { ok: false, error: 'Senha do clube incorreta.' };
      if (res === 'offline') return { ok: false, error: 'Sem conexão com a internet. Tente de novo.' };
      if (res === 'setup') return { ok: false, error: 'O banco do clube ainda não foi configurado (veja supabase/setup.sql).' };
      writeClubKey(clean);
      await startCloud(clean);
      set({ needClubKey: false });
      return { ok: true };
    },

    loginAdmin(adminId, pin) {
      const hash = get().settings.adminPins[adminId];
      if (!hash || hashPin(pin, pinSalt(adminId)) !== hash) return false;
      const session: Session = { adminId };
      writeSession(session);
      set({ session });
      return true;
    },
    createAdminPin(adminId, pin) {
      if (!ADMINS.some((a) => a.id === adminId)) return { ok: false, error: 'Presidente não encontrado.' };
      if (get().settings.adminPins[adminId]) return { ok: false, error: 'Este presidente já tem PIN. Entre com ele.' };
      if (!isValidPin(pin)) return { ok: false, error: 'O PIN deve ter de 4 a 6 números.' };
      const session: Session = { adminId };
      writeSession(session);
      set((s) => ({ session, settings: { ...s.settings, adminPins: { ...s.settings.adminPins, [adminId]: hashPin(pin, pinSalt(adminId)) } } }));
      return { ok: true };
    },
    changeMyPin(current, next) {
      const id = me();
      if (!id) return { ok: false, error: 'Entre novamente para trocar o PIN.' };
      if (hashPin(current, pinSalt(id)) !== get().settings.adminPins[id]) return { ok: false, error: 'O PIN atual está incorreto.' };
      if (!isValidPin(next)) return { ok: false, error: 'O novo PIN deve ter de 4 a 6 números.' };
      set((s) => ({ settings: { ...s.settings, adminPins: { ...s.settings.adminPins, [id]: hashPin(next, pinSalt(id)) } } }));
      return { ok: true };
    },
    resetAdminPin(adminId) {
      if (!get().session || adminId === me()) return;
      set((s) => {
        const pins = { ...s.settings.adminPins };
        delete pins[adminId];
        return { settings: { ...s.settings, adminPins: pins } };
      });
    },
    logout() {
      writeSession(null);
      set({ session: null, profileId: null });
    },

    setCourtFee: (cents) => get().session && set((s) => ({ finance: { ...s.finance, courtFee: cents } })),
    setGameCost(date, cents) {
      if (!get().session) return;
      set((s) => {
        const gameCosts = { ...s.finance.gameCosts };
        if (cents === null) delete gameCosts[date];
        else gameCosts[date] = cents;
        return { finance: { ...s.finance, gameCosts } };
      });
    },
    setGamePaid(date, people, paid) {
      if (!get().session) return;
      set((s) => {
        const day = gameDays(s.history, s.finance).find((d) => d.date === date);
        const ids = new Set(people.map((p) => p.id));
        const rest = s.finance.payments.filter((p) => !(p.kind === 'jogo' && p.date === date && p.personId && ids.has(p.personId)));
        const added = paid
          ? people.map((a) => ({
              id: uid(),
              kind: 'jogo' as const,
              date,
              personId: a.id,
              personName: a.name,
              status: 'pago' as const,
              amount: gamePayment(s.finance.payments, date, a.id)?.amount ?? day?.share ?? 0,
              at: Date.now(),
              by: me(),
            }))
          : [];
        return { finance: { ...s.finance, payments: [...rest, ...added] } };
      });
    },

    addGuest(input) {
      const name = normalizeName(input.name);
      if (!name) return { ok: false, error: 'Informe o nome do convidado.' };
      const { players, draft } = get();
      if (findDuplicate(players, name)) return { ok: false, error: `${name} já é do elenco. Selecione na lista de jogadores.` };
      if (findDuplicate(draft.guests, name)) return { ok: false, error: `${name} já está entre os convidados.` };
      const guest: Player = { ...input, name, id: GUEST_PREFIX + uid(), isGuest: true, levelMode: 'manual', createdAt: Date.now() };
      set((s) => ({ draft: { ...s.draft, guests: [...s.draft.guests, guest] } }));
      return { ok: true, guest };
    },
    removeGuest: (id) =>
      set((s) => ({
        draft: {
          ...s.draft,
          guests: s.draft.guests.filter((g) => g.id !== id),
          benchIds: s.draft.benchIds.filter((x) => x !== id),
          config: {
            ...s.draft.config,
            keepTogether: s.draft.config.keepTogether.map((g) => ({ ...g, playerIds: g.playerIds.filter((x) => x !== id) })).filter((g) => g.playerIds.length >= 2),
            keepApart: s.draft.config.keepApart.map((g) => ({ ...g, playerIds: g.playerIds.filter((x) => x !== id) })).filter((g) => g.playerIds.length >= 2),
          },
        },
      })),

    saveMatchStats(recordId, rows) {
      if (!get().session) return { ok: false, error: 'Entre como presidente para lançar a súmula.' };
      const record = get().history.find((r) => r.id === recordId);
      if (!record) return { ok: false, error: 'Sorteio não encontrado.' };
      const date = record.match.date || todayIso();
      const now = Date.now();
      const valid = rows.filter((r) => get().players.some((p) => p.id === r.playerId) && r.games > 0);
      for (const r of valid) {
        const error = validateStat({ date, ...r });
        if (error) return { ok: false, error };
      }
      // A súmula substitui o que já tinha sido lançado para este dia de jogo.
      let stats = get().stats.filter((e) => e.recordId !== recordId);
      stats = [...stats, ...valid.map((r): StatEntry => ({ id: uid(), playerId: r.playerId, date, games: r.games, goals: r.goals, assists: r.assists, recordId, by: me(), createdAt: now, updatedAt: now }))];
      const touched = new Set([...valid.map((r) => r.playerId), ...get().stats.filter((e) => e.recordId === recordId).map((e) => e.playerId)]);
      const changes: { name: string; change: LevelChange }[] = [];
      set({ stats });
      for (const id of touched) {
        const change = commitStats(id, get().stats);
        const p = get().players.find((x) => x.id === id);
        if (change && p) changes.push({ name: p.nickname || p.name, change });
      }
      editCurrentById(recordId, (r) => ({ ...r, changes: [...r.changes, { at: now, text: `Súmula lançada por ${adminName(me())}: ${valid.length} jogador(es)` }] }));
      return { ok: true, saved: valid.length, changes };
    },
    openProfile(id) {
      set({ profileId: id });
    },

    addStat(playerId, input) {
      if (!mayEditStats(playerId)) return { ok: false, error: 'Só os presidentes lançam estatísticas.' };
      const error = validateStat(input);
      if (error) return { ok: false, error };
      const now = Date.now();
      const entry: StatEntry = { ...input, id: uid(), playerId, by: me(), createdAt: now, updatedAt: now };
      return { ok: true, level: commitStats(playerId, [...get().stats, entry]) };
    },
    updateStat(id, input) {
      const old = get().stats.find((e) => e.id === id);
      if (!old) return { ok: false, error: 'Lançamento não encontrado.' };
      if (!mayEditStats(old.playerId)) return { ok: false, error: 'Só os presidentes editam estatísticas.' };
      const error = validateStat(input);
      if (error) return { ok: false, error };
      const stats = get().stats.map((e) => (e.id === id ? { ...e, ...input, by: me(), updatedAt: Date.now() } : e));
      return { ok: true, level: commitStats(old.playerId, stats) };
    },
    deleteStat(id) {
      const old = get().stats.find((e) => e.id === id);
      if (!old || !mayEditStats(old.playerId)) return {};
      return { level: commitStats(old.playerId, get().stats.filter((e) => e.id !== id)) };
    },

    addPlayer(input) {
      const name = normalizeName(input.name);
      if (!name) return { ok: false, error: 'Informe o nome do jogador.' };
      if (findDuplicate(get().players, name)) return { ok: false, error: `Já existe um jogador chamado "${name}".` };
      const player: Player = { ...input, name, id: uid(), createdAt: Date.now() };
      set((s) => ({ players: [...s.players, player] }));
      return { ok: true, player };
    },

    addPlayers(list, selectForMatch = false) {
      const existing = new Map(get().players.map((p) => [nameKey(p.name), p.id]));
      const created: Player[] = [];
      const selected: string[] = [];
      let skipped = 0;
      for (const item of list) {
        const name = normalizeName(item.name);
        const key = nameKey(name);
        if (!name) continue;
        const dup = existing.get(key);
        if (dup) {
          skipped++;
          selected.push(dup);
          continue;
        }
        const p: Player = { id: uid(), name, isGoalkeeper: item.isGoalkeeper, createdAt: Date.now() + created.length };
        existing.set(key, p.id);
        created.push(p);
        selected.push(p.id);
      }
      set((s) => ({
        players: [...s.players, ...created],
        draft: selectForMatch ? { ...s.draft, participantIds: [...new Set([...s.draft.participantIds, ...selected])] } : s.draft,
      }));
      return { added: created.length, skipped };
    },

    updatePlayer(id, input) {
      const name = normalizeName(input.name);
      if (!name) return { ok: false, error: 'Informe o nome do jogador.' };
      if (findDuplicate(get().players, name, id)) return { ok: false, error: `Já existe um jogador chamado "${name}".` };
      set((s) => ({
        players: s.players.map((p) => {
          if (p.id !== id) return p;
          const next = { ...p, ...input, name };
          return { ...next, level: effectiveLevel(next, s.stats.filter((e) => e.playerId === id)) };
        }),
      }));
      return { ok: true };
    },

    removePlayers(ids) {
      const gone = new Set(ids);
      const prune = (groups: DrawConfig['keepTogether']) =>
        groups.map((g) => ({ ...g, playerIds: g.playerIds.filter((id) => !gone.has(id)) })).filter((g) => g.playerIds.length >= 2);
      set((s) => ({
        players: s.players.filter((p) => !gone.has(p.id)),
        stats: s.stats.filter((e) => !gone.has(e.playerId)),
        profileId: s.profileId && gone.has(s.profileId) ? null : s.profileId,
        draft: {
          ...s.draft,
          participantIds: s.draft.participantIds.filter((id) => !gone.has(id)),
          benchIds: s.draft.benchIds.filter((id) => !gone.has(id)),
          config: { ...s.draft.config, keepTogether: prune(s.draft.config.keepTogether), keepApart: prune(s.draft.config.keepApart) },
        },
      }));
    },

    setMatch: (patch) => set((s) => ({ draft: { ...s.draft, match: { ...s.draft.match, ...patch } } })),
    setConfig: (patch) => set((s) => ({ draft: { ...s.draft, config: { ...s.draft.config, ...patch } } })),
    toggleParticipant: (id) =>
      set((s) => {
        const on = s.draft.participantIds.includes(id);
        return {
          draft: {
            ...s.draft,
            participantIds: on ? s.draft.participantIds.filter((x) => x !== id) : [...s.draft.participantIds, id],
            benchIds: on ? s.draft.benchIds.filter((x) => x !== id) : s.draft.benchIds,
          },
        };
      }),
    setParticipants: (ids) =>
      set((s) => ({ draft: { ...s.draft, participantIds: ids, benchIds: s.draft.benchIds.filter((id) => ids.includes(id)) } })),
    toggleBench: (id) =>
      set((s) => ({
        draft: {
          ...s.draft,
          benchIds: s.draft.benchIds.includes(id) ? s.draft.benchIds.filter((x) => x !== id) : [...s.draft.benchIds, id],
        },
      })),
    addGroup: (kind, ids) =>
      set((s) => ({ draft: { ...s.draft, config: { ...s.draft.config, [kind]: [...s.draft.config[kind], { id: uid(), playerIds: ids }] } } })),
    removeGroup: (kind, id) =>
      set((s) => ({ draft: { ...s.draft, config: { ...s.draft.config, [kind]: s.draft.config[kind].filter((g) => g.id !== id) } } })),
    resetDraft: () => set((s) => ({ draft: newDraft(s.settings) })),

    runDraw() {
      const { draft, players } = get();
      const selected = new Set([...draft.participantIds, ...draft.guests.map((g) => g.id)]);
      const participants = [...players.filter((p) => selected.has(p.id)), ...draft.guests];
      const benchIds = draft.config.allowReserves ? draft.benchIds.filter((id) => selected.has(id)) : [];
      const forcedBench = draft.config.includeReservesInDraw ? [] : benchIds;
      try {
        const out = drawTeams({ players: participants, config: draft.config, forcedBench });
        const now = Date.now();
        const record: DrawRecord = {
          id: uid(),
          match: { ...draft.match, name: draft.match.name.trim() || `Partida de ${formatDate(draft.match.date || todayIso())}` },
          createdAt: now,
          updatedAt: now,
          config: draft.config,
          players: participants,
          benchIds,
          teams: out.teams.map((ids, i): TeamResult => ({ name: teamName(draft.config, i), color: teamColor(i), playerIds: ids })),
          reserves: out.reserves,
          lockedIds: [],
          issues: out.issues,
          changes: [],
          drawCount: 1,
          createdBy: me(),
        };
        set((s) => ({ history: [record, ...s.history], currentId: record.id, pendingAnim: true }));
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof DrawError ? e.message : 'Não foi possível realizar o sorteio.' };
      }
    },

    redraw(keepLocks) {
      const r = get().history.find((x) => x.id === get().currentId);
      if (!r) return { ok: false, error: 'Nenhum sorteio aberto.' };
      const locks: Locks = {};
      if (keepLocks) {
        const l = lineupOf(r);
        for (const id of r.lockedIds) {
          const place = placeOf(l, id);
          if (place !== null) locks[id] = place;
        }
      }
      const forcedBench = r.config.includeReservesInDraw ? [] : r.benchIds.filter((id) => !(id in locks));
      try {
        const out = drawTeams({ players: r.players, config: r.config, forcedBench, locks });
        editCurrent((rec) => ({
          ...rec,
          teams: rec.teams.map((t, i) => ({ ...t, playerIds: out.teams[i] })),
          reserves: out.reserves,
          reserveTeams: undefined,
          lockedIds: keepLocks ? rec.lockedIds : [],
          issues: out.issues,
          drawCount: rec.drawCount + 1,
          changes: [
            ...rec.changes,
            { at: Date.now(), text: keepLocks && rec.lockedIds.length ? `Novo sorteio mantendo ${rec.lockedIds.length} bloqueado(s)` : 'Novo sorteio' },
          ],
        }));
        set({ pendingAnim: true });
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof DrawError ? e.message : 'Não foi possível realizar o sorteio.' };
      }
    },

    swap(a, b) {
      return manualEdit(
        (l) => swapPlayers(l, a, b),
        (r) => {
          const byId = new Map(r.players.map((p) => [p.id, p]));
          const l = lineupOf(r);
          return `Troca: ${displayName(byId.get(a)!)} (${placeLabel(r, placeOf(l, a))}) ⇄ ${displayName(byId.get(b)!)} (${placeLabel(r, placeOf(l, b))})`;
        },
      );
    },

    move(id, target) {
      return manualEdit(
        (l) => movePlayer(l, id, target),
        (r) => {
          const p = r.players.find((x) => x.id === id)!;
          return `${displayName(p)}: ${placeLabel(r, placeOf(lineupOf(r), id))} → ${placeLabel(r, target)}`;
        },
      );
    },

    toggleLock: (id) =>
      editCurrent((r) => ({ ...r, lockedIds: r.lockedIds.includes(id) ? r.lockedIds.filter((x) => x !== id) : [...r.lockedIds, id] })),

    drawReserves(teamCount) {
      const r = get().history.find((x) => x.id === get().currentId);
      if (!r) return { ok: false, error: 'Nenhum sorteio aberto.' };
      const reserves = r.players.filter((p) => r.reserves.includes(p.id));
      try {
        const config: DrawConfig = {
          ...r.config,
          teamCount,
          playersPerTeam: Math.ceil(reserves.length / teamCount),
          teamNames: [],
          keepTogether: [],
          keepApart: [],
          allowReserves: false,
        };
        const out = drawTeams({ players: reserves, config });
        editCurrent((rec) => ({
          ...rec,
          reserveTeams: out.teams.map((ids, i) => ({ name: `Reservas ${i + 1}`, color: teamColor(rec.teams.length + i), playerIds: ids })),
          changes: [...rec.changes, { at: Date.now(), text: `Sorteio entre os reservas (${teamCount} times)` }],
        }));
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof DrawError ? e.message : 'Não foi possível sortear os reservas.' };
      }
    },
    clearReserveTeams: () => editCurrent((r) => ({ ...r, reserveTeams: undefined })),
    clearResult: () => set({ currentId: null, pendingAnim: false }),
    consumeAnim: () => set({ pendingAnim: false }),

    openRecord: (id) => set({ currentId: id, pendingAnim: false }),
    deleteRecord: (id) => set((s) => ({ history: s.history.filter((r) => r.id !== id), currentId: s.currentId === id ? null : s.currentId })),
    clearHistory: () => set({ history: [], currentId: null }),

    reuseFromRecord(id, what) {
      const r = get().history.find((x) => x.id === id);
      if (!r) return;
      // Jogadores do histórico que já foram excluídos do cadastro são recriados.
      let players = get().players;
      const idMap = new Map<string, string>();
      const guests = r.players.filter((p) => p.isGuest);
      for (const g of guests) idMap.set(g.id, g.id);
      if (what.participants || what.config) {
        const added: Player[] = [];
        for (const p of r.players.filter((x) => !x.isGuest)) {
          const found = players.find((x) => x.id === p.id) ?? findDuplicate(players, p.name) ?? added.find((x) => nameKey(x.name) === nameKey(p.name));
          if (found) idMap.set(p.id, found.id);
          else if (what.participants) {
            const copy = { ...p, id: uid(), createdAt: Date.now() + added.length };
            added.push(copy);
            idMap.set(p.id, copy.id);
          }
        }
        players = [...players, ...added];
      }
      const mapIds = (ids: string[]) => ids.map((x) => idMap.get(x)).filter((x): x is string => !!x);
      const mapGroups = (groups: DrawConfig['keepTogether']) =>
        groups.map((g) => ({ id: uid(), playerIds: mapIds(g.playerIds) })).filter((g) => g.playerIds.length >= 2);
      set((s) => {
        const draft = { ...s.draft };
        if (what.participants) {
          draft.participantIds = mapIds(r.players.filter((p) => !p.isGuest).map((p) => p.id));
          draft.guests = guests;
          draft.benchIds = mapIds(r.benchIds);
        }
        if (what.config) {
          draft.config = { ...r.config, keepTogether: mapGroups(r.config.keepTogether), keepApart: mapGroups(r.config.keepApart) };
        }
        if (what.match) draft.match = { ...r.match, date: todayIso() };
        return { players, draft };
      });
    },

    setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
    exportData: () => JSON.stringify(snapshot(get()), null, 2),
    importData(json) {
      try {
        const data = JSON.parse(json);
        if (!data || typeof data !== 'object' || !Array.isArray(data.players)) throw new Error('formato');
        const next = hydrate(data);
        const session = resolveSession(next.settings, get().session);
        writeSession(session);
        set({ ...next, pendingAnim: false, session, profileId: null });
        return { ok: true };
      } catch {
        return { ok: false, error: `Arquivo inválido. Use um backup exportado pelo app do ${CLUB_NAME}.` };
      }
    },
    resetAll() {
      void storage.clear();
      writeSession(null);
      set({ ...hydrate(null), pendingAnim: false, session: null, profileId: null });
    },
  };
});

// Persistência: qualquer mudança nos dados é gravada imediatamente no aparelho
// e, com o banco do clube configurado, enviada para os outros aparelhos.
let last: AppData | null = null;
useAppStore.subscribe((s) => {
  if (!s.ready) return;
  const data = snapshot(s);
  if (last && (Object.keys(data) as (keyof AppData)[]).every((k) => data[k] === last![k])) return;
  last = data;
  cloud?.notifyLocalChange();
  storage
    .save(data)
    .then(() => s.saveError && useAppStore.setState({ saveError: null }))
    .catch(() => useAppStore.setState({ saveError: 'Não foi possível salvar os dados neste navegador (armazenamento cheio ou bloqueado).' }));
});

export const useCurrentRecord = () => useAppStore((s) => s.history.find((r) => r.id === s.currentId) ?? null);
export type { Issue };
