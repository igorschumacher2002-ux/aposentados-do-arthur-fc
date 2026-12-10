/**
 * Sincronização com o Supabase. Os dados continuam salvos no aparelho (para
 * abrir rápido e funcionar sem internet) e cada mudança é enviada ao banco;
 * os outros aparelhos recebem um aviso em tempo real e buscam o que mudou.
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { AppData } from '../domain/types';
import { SUPABASE_KEY, SUPABASE_URL } from './cloudConfig';
import { fromRows, mergeRemote, pendingChanges, toRows, type RemoteRow, type RowMap } from './rows';

export type CloudStatus = 'off' | 'connecting' | 'online' | 'saving' | 'offline';
export type CheckResult = 'ok' | 'denied' | 'offline' | 'setup';

const TABLE = 'itens';
const CLUB_KEY = 'aposentados:clube';
const STATE_KEY = 'aposentados:sync';
const OVERLAP = 200;

export function readClubKey(): string | null {
  try {
    return localStorage.getItem(CLUB_KEY);
  } catch {
    return null;
  }
}
export function writeClubKey(key: string | null) {
  try {
    if (key) localStorage.setItem(CLUB_KEY, key);
    else localStorage.removeItem(CLUB_KEY);
  } catch {
    /* armazenamento indisponível */
  }
}

function makeClient(key: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'x-clube': key } },
  });
}

const isNetwork = (e: { message?: string } | null) => !!e && /fetch|network|Failed|Load failed|timeout/i.test(e.message ?? '');
/** Recusa por permissão: a senha do clube não vale mais. */
const isDenied = (e: { code?: string; message?: string } | null) => !!e && (e.code === '42501' || /row-level security|permission denied/i.test(e.message ?? ''));
const toError = (e: { code?: string; message?: string }) => (isDenied(e) ? new DeniedError(e.message) : new Error(e.message));

/** Confere a senha do clube no banco. */
export async function checkClubKey(key: string): Promise<CheckResult> {
  try {
    const { data, error } = await makeClient(key).rpc('clube_ok');
    if (error) return isNetwork(error) ? 'offline' : 'setup';
    return data === true ? 'ok' : 'denied';
  } catch {
    return 'offline';
  }
}

interface SavedState {
  url: string;
  cursor: number;
  synced: [string, string][];
}

export interface CloudHooks {
  getData(): AppData;
  applyData(data: AppData): void;
  setStatus(status: CloudStatus): void;
  /** A senha do clube deixou de valer (foi trocada no banco). */
  onDenied(): void;
}

export class CloudSync {
  private client: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private synced: RowMap = new Map();
  private cursor = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private pullTimer: ReturnType<typeof setTimeout> | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;
  private started = false;
  private stopped = false;
  private failing = false;

  constructor(
    key: string,
    private hooks: CloudHooks,
  ) {
    this.client = makeClient(key);
  }

  /** Primeira carga: junta o que está no aparelho com o que está no banco. */
  async start(): Promise<'ok' | 'offline'> {
    this.hooks.setStatus('connecting');
    const saved = this.loadState();
    try {
      if (saved) {
        this.synced = new Map(saved.synced);
        this.cursor = saved.cursor;
        await this.pullNow(true);
      } else {
        const rows = await this.fetchSince(0);
        const live = rows.filter((r) => !r.apagado);
        this.cursor = rows.reduce((m, r) => Math.max(m, r.rev), 0);
        if (live.length > 0) {
          // Aparelho novo: o banco já tem os dados do clube, então eles valem.
          const merged = mergeRemote(new Map(), new Map(), live);
          this.synced = merged.synced;
          this.hooks.applyData(fromRows(merged.local, this.hooks.getData()));
        }
        // Banco vazio: o que está neste aparelho é enviado como ponto de partida.
        this.saveState();
      }
    } catch (e) {
      this.hooks.setStatus('offline');
      if (e instanceof DeniedError) {
        this.hooks.onDenied();
        return 'offline';
      }
      this.listen();
      return 'offline';
    }
    this.started = true;
    this.listen();
    this.hooks.setStatus('online');
    this.schedulePush(0);
    return 'ok';
  }

  stop() {
    this.stopped = true;
    if (this.poll) clearInterval(this.poll);
    if (this.pushTimer) clearTimeout(this.pushTimer);
    if (this.pullTimer) clearTimeout(this.pullTimer);
    if (this.channel) void this.client.removeChannel(this.channel);
    window.removeEventListener('online', this.onOnline);
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  /** Chamado a cada mudança nos dados do app. */
  notifyLocalChange() {
    if (this.started) this.schedulePush(350);
  }

  private onOnline = () => {
    if (!this.started) void this.retryStart();
    else {
      this.schedulePull(0);
      this.schedulePush(0);
    }
  };
  private onVisible = () => {
    if (document.visibilityState === 'visible') this.onOnline();
  };

  private async retryStart() {
    if (this.stopped || this.started) return;
    await this.start();
  }

  private listen() {
    if (this.poll) return;
    window.addEventListener('online', this.onOnline);
    document.addEventListener('visibilitychange', this.onVisible);
    this.poll = setInterval(() => (this.started ? this.schedulePull(0) : void this.retryStart()), 20000);
    try {
      this.channel = this.client
        .channel('aposentados-do-arthur', { config: { broadcast: { self: false } } })
        .on('broadcast', { event: 'mudou' }, () => this.schedulePull(150))
        .subscribe();
    } catch {
      /* sem tempo real: a busca periódica cobre */
    }
  }

  private schedulePush(ms: number) {
    if (this.stopped) return;
    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      this.enqueue(() => this.pushNow());
    }, ms);
  }

  private schedulePull(ms: number) {
    if (this.stopped) return;
    if (this.pullTimer) clearTimeout(this.pullTimer);
    this.pullTimer = setTimeout(() => {
      this.pullTimer = null;
      this.enqueue(() => this.pullNow(false));
    }, ms);
  }

  private enqueue(job: () => Promise<void>) {
    this.queue = this.queue.then(job).catch((e) => this.fail(e));
  }

  private fail(e: unknown) {
    if (e instanceof DeniedError) {
      this.stop();
      this.hooks.onDenied();
      return;
    }
    this.failing = true;
    this.hooks.setStatus('offline');
    // tenta de novo daqui a pouco
    this.schedulePush(5000);
  }

  private async pushNow() {
    const local = toRows(this.hooks.getData());
    const changes = pendingChanges(local, this.synced);
    if (changes.length === 0) {
      if (this.failing) {
        this.failing = false;
        this.hooks.setStatus('online');
      }
      return;
    }
    this.hooks.setStatus('saving');
    for (let i = 0; i < changes.length; i += 200) {
      const batch = changes.slice(i, i + 200);
      const { error } = await this.client.from(TABLE).upsert(
        batch.map((c) => ({ chave: c.chave, dados: c.json === null ? null : JSON.parse(c.json), apagado: c.json === null })),
        { onConflict: 'chave' },
      );
      if (error) throw toError(error);
      for (const c of batch) {
        if (c.json === null) this.synced.delete(c.chave);
        else this.synced.set(c.chave, c.json);
      }
    }
    this.saveState();
    this.failing = false;
    this.hooks.setStatus('online');
    void this.channel?.send({ type: 'broadcast', event: 'mudou', payload: {} });
    // mudou de novo enquanto enviava?
    if (pendingChanges(toRows(this.hooks.getData()), this.synced).length) this.schedulePush(0);
  }

  private async pullNow(initial: boolean) {
    const rows = await this.fetchSince(Math.max(0, this.cursor - OVERLAP));
    for (const r of rows) this.cursor = Math.max(this.cursor, r.rev);
    const local = toRows(this.hooks.getData());
    const merged = mergeRemote(local, this.synced, rows);
    this.synced = merged.synced;
    if (merged.changed) this.hooks.applyData(fromRows(merged.local, this.hooks.getData()));
    this.saveState();
    if (!initial) {
      if (this.failing) this.failing = false;
      this.hooks.setStatus('online');
    }
  }

  private async fetchSince(after: number): Promise<RemoteRow[]> {
    const out: RemoteRow[] = [];
    let cursor = after;
    for (;;) {
      const { data, error } = await this.client.from(TABLE).select('chave,dados,apagado,rev').gt('rev', cursor).order('rev').range(0, 999);
      if (error) throw toError(error);
      const rows = (data ?? []) as RemoteRow[];
      out.push(...rows);
      if (rows.length < 1000) break;
      cursor = rows[rows.length - 1].rev;
    }
    return out;
  }

  private loadState(): SavedState | null {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      const s = raw ? (JSON.parse(raw) as SavedState) : null;
      return s && s.url === SUPABASE_URL && Array.isArray(s.synced) ? s : null;
    } catch {
      return null;
    }
  }

  private saveState() {
    try {
      const s: SavedState = { url: SUPABASE_URL, cursor: this.cursor, synced: [...this.synced] };
      localStorage.setItem(STATE_KEY, JSON.stringify(s));
    } catch {
      /* armazenamento cheio: a sincronização continua, só não lembra o estado */
    }
  }
}

/** O banco recusou a operação (senha do clube errada ou banco sem configuração). */
class DeniedError extends Error {}

export function clearCloudState() {
  try {
    localStorage.removeItem(STATE_KEY);
  } catch {
    /* ignorar */
  }
}
