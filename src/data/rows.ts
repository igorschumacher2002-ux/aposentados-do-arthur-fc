/**
 * Converte os dados do app em "linhas" independentes (um jogador, um
 * lançamento, um pagamento, um sorteio...) e de volta. Cada linha é
 * sincronizada separadamente, então dois presidentes mexendo em coisas
 * diferentes ao mesmo tempo não apagam o trabalho um do outro.
 */
import type { AppData, DrawRecord, Payment, Player, Settings, StatEntry } from '../domain/types';

/** chave ("player:abc") → JSON canônico */
export type RowMap = Map<string, string>;

const cache = new WeakMap<object, string>();

function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as object).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (x !== undefined) out[k] = canon(x);
    }
    return out;
  }
  return v;
}

/** JSON com as chaves em ordem: o mesmo valor sempre gera o mesmo texto. */
export function stable(v: unknown): string {
  if (v && typeof v === 'object') {
    const hit = cache.get(v as object);
    if (hit !== undefined) return hit;
    const s = JSON.stringify(canon(v));
    cache.set(v as object, s);
    return s;
  }
  return JSON.stringify(v ?? null);
}

export function toRows(d: AppData): RowMap {
  const m: RowMap = new Map();
  for (const p of d.players) m.set(`player:${p.id}`, stable(p));
  for (const e of d.stats) m.set(`stat:${e.id}`, stable(e));
  for (const x of d.finance.payments) m.set(`payment:${x.id}`, stable(x));
  for (const r of d.history) m.set(`draw:${r.id}`, stable(r));
  for (const [id, hash] of Object.entries(d.settings.adminPins)) if (hash) m.set(`pin:${id}`, stable(hash));
  const { adminPins: _pins, ...settings } = d.settings;
  void _pins;
  m.set('meta:settings', stable(settings));
  m.set('meta:fees', stable({ courtFee: d.finance.courtFee, gameCosts: d.finance.gameCosts }));
  m.set('meta:draft', stable(d.draft));
  m.set('meta:current', stable(d.currentId));
  return m;
}

/** Monta os dados do app a partir das linhas. O que faltar vem de `base`. */
export function fromRows(m: RowMap, base: AppData): AppData {
  const players: Player[] = [];
  const stats: StatEntry[] = [];
  const payments: Payment[] = [];
  const history: DrawRecord[] = [];
  const adminPins: Record<string, string> = {};
  let settings: Omit<Settings, 'adminPins'> | undefined;
  let fees: { courtFee?: number; gameCosts?: Record<string, number> } | undefined;
  let draft: AppData['draft'] | undefined;
  let currentId: string | null | undefined;

  for (const [key, json] of m) {
    const i = key.indexOf(':');
    const kind = key.slice(0, i);
    const id = key.slice(i + 1);
    let v: unknown;
    try {
      v = JSON.parse(json);
    } catch {
      continue;
    }
    if (v === undefined) continue;
    switch (kind) {
      case 'player': players.push(v as Player); break;
      case 'stat': stats.push(v as StatEntry); break;
      case 'payment': payments.push(v as Payment); break;
      case 'draw': history.push(v as DrawRecord); break;
      case 'pin': if (typeof v === 'string') adminPins[id] = v; break;
      case 'meta':
        if (id === 'settings') settings = v as typeof settings;
        else if (id === 'fees') fees = v as typeof fees;
        else if (id === 'draft') draft = v as typeof draft;
        else if (id === 'current') currentId = v as string | null;
        break;
    }
  }

  players.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  stats.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  payments.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  history.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  const { adminPins: _b, ...baseSettings } = base.settings;
  void _b;
  const cur = currentId === undefined ? base.currentId : currentId;

  return {
    version: 1,
    players,
    stats,
    finance: {
      courtFee: Number.isFinite(fees?.courtFee) ? fees!.courtFee! : base.finance.courtFee,
      gameCosts: fees?.gameCosts && typeof fees.gameCosts === 'object' ? fees.gameCosts : base.finance.gameCosts,
      payments: payments.filter((p) => p.kind === 'jogo'),
    },
    draft: draft ?? base.draft,
    history,
    currentId: cur && history.some((r) => r.id === cur) ? cur : null,
    settings: { ...baseSettings, ...settings, adminPins },
  };
}

export interface RemoteRow {
  chave: string;
  dados: unknown;
  apagado: boolean;
  rev: number;
}

export interface MergeResult {
  /** Linhas que o servidor tem agora (o que já foi sincronizado). */
  synced: RowMap;
  /** Linhas locais depois de aplicar as mudanças remotas. */
  local: RowMap;
  changed: boolean;
}

/**
 * Aplica linhas vindas do servidor. Uma linha que este aparelho alterou e
 * ainda não enviou fica com a versão local (ela será enviada em seguida).
 */
export function mergeRemote(local: RowMap, synced: RowMap, rows: RemoteRow[]): MergeResult {
  const nextSynced = new Map(synced);
  const nextLocal = new Map(local);
  let changed = false;
  for (const r of rows) {
    const remote = r.apagado || r.dados === null ? undefined : stable(r.dados);
    const known = nextSynced.get(r.chave);
    if (remote === known) continue;
    const pending = local.get(r.chave) !== synced.get(r.chave);
    if (remote === undefined) nextSynced.delete(r.chave);
    else nextSynced.set(r.chave, remote);
    if (pending) continue;
    if (remote === undefined) nextLocal.delete(r.chave);
    else nextLocal.set(r.chave, remote);
    changed = true;
  }
  return { synced: nextSynced, local: nextLocal, changed };
}

/** O que precisa ser enviado: linhas novas ou alteradas e linhas apagadas. */
export function pendingChanges(local: RowMap, synced: RowMap): { chave: string; json: string | null }[] {
  const out: { chave: string; json: string | null }[] = [];
  for (const [k, v] of local) if (synced.get(k) !== v) out.push({ chave: k, json: v });
  for (const k of synced.keys()) if (!local.has(k)) out.push({ chave: k, json: null });
  return out;
}
