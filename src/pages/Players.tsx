import { CalendarPlus, Check, LayoutGrid, List, ListPlus, Pencil, Plus, Search, Trash2, UserPlus, Users, Wallet, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar, ImportModal, LevelStars, PlayerFormModal, PlayerTags } from '../components/players';
import { StatEntryModal } from '../components/stats';
import { Checkbox, cn, confirm, EmptyState, PageHeader, toast } from '../components/ui';
import { displayName, isGK } from '../domain/draw';
import { monthLabel, monthlyState, monthOf, type MonthlyState } from '../domain/finance';
import { nameKey } from '../domain/players';
import { formatAvg, totalsOf, type PlayerTotals } from '../domain/stats';
import type { Player } from '../domain/types';
import { navigate } from '../lib/router';
import { todayIso, useAppStore } from '../store/useAppStore';

type Filter = 'todos' | 'goleiros' | 'linha' | 'devendo';
type Sort = 'nome' | 'gols' | 'assist' | 'nivel' | 'jogos' | 'media';
type View = 'cards' | 'lista';

const SORTS: { id: Sort; label: string }[] = [
  { id: 'nome', label: 'Nome' },
  { id: 'gols', label: 'Mais gols' },
  { id: 'assist', label: 'Mais assistências' },
  { id: 'media', label: 'Gols por jogo' },
  { id: 'jogos', label: 'Mais jogos' },
  { id: 'nivel', label: 'Nível' },
];

const readView = (): View => {
  try {
    return localStorage.getItem('aposentados:view') === 'lista' ? 'lista' : 'cards';
  } catch {
    return 'cards';
  }
};

function FeeChip({ state, onToggle, month }: { state: MonthlyState; onToggle: () => void; month: string }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={cn('chip !h-7 transition hover:brightness-110', state === 'pago' ? 'chip-accent' : state === 'isento' ? '' : 'chip-warn')}
      title={state === 'pendente' ? 'Toque para marcar como pago' : 'Toque para desfazer'}
      aria-label={`Mensalidade de ${monthLabel(month)}: ${state}. ${state === 'pendente' ? 'Marcar como paga' : 'Desfazer'}`}
    >
      <Wallet size={12} /> {monthLabel(month, true)} · {state === 'pago' ? 'Pago' : state === 'isento' ? 'Isento' : 'Deve'}
    </button>
  );
}

function StatCell({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div className="flex flex-col items-center rounded-lg bg-bg px-1 py-1.5">
      <span className={cn('tnum font-display text-xl font-extrabold leading-none', strong && 'text-accent')}>{value}</span>
      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</span>
    </div>
  );
}

export function Players() {
  const { players, stats, finance, removePlayers, draft, setParticipants, openProfile, setMonthly } = useAppStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const [sort, setSort] = useState<Sort>('nome');
  const [view, setViewState] = useState<View>(readView);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Player | 'new' | null>(null);
  const [launching, setLaunching] = useState<Player | null>(null);
  const [importing, setImporting] = useState(false);
  const month = monthOf(todayIso());

  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem('aposentados:view', v);
    } catch {
      /* sem armazenamento */
    }
  };

  const totals = useMemo(() => {
    const m = new Map<string, PlayerTotals>();
    for (const p of players) m.set(p.id, totalsOf(stats.filter((e) => e.playerId === p.id)));
    return m;
  }, [players, stats]);

  const list = useMemo(() => {
    const q = nameKey(query);
    const t = (p: Player) => totals.get(p.id)!;
    const by: Record<Sort, (a: Player, b: Player) => number> = {
      nome: () => 0,
      gols: (a, b) => t(b).goals - t(a).goals,
      assist: (a, b) => t(b).assists - t(a).assists,
      media: (a, b) => t(b).goalsPerGame - t(a).goalsPerGame,
      jogos: (a, b) => t(b).games - t(a).games,
      nivel: (a, b) => (b.level ?? 0) - (a.level ?? 0),
    };
    return players
      .filter((p) =>
        filter === 'goleiros' ? isGK(p) : filter === 'linha' ? !isGK(p) : filter === 'devendo' ? monthlyState(finance.payments, p.id, month) === 'pendente' : true,
      )
      .filter((p) => !q || nameKey(p.name).includes(q) || nameKey(p.nickname ?? '').includes(q))
      .sort((a, b) => by[sort](a, b) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [players, query, filter, sort, totals, finance.payments, month]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allVisible = list.length > 0 && list.every((p) => selected.has(p.id));
  const open = (p: Player) => {
    openProfile(p.id);
    navigate('perfil');
  };
  const toggleFee = (p: Player) => {
    const state = monthlyState(finance.payments, p.id, month);
    const next = state === 'pendente' ? 'pago' : 'pendente';
    setMonthly(p.id, month, next);
    toast(next === 'pago' ? `${displayName(p)} pagou ${monthLabel(month)}.` : `Pagamento de ${displayName(p)} desfeito.`, next === 'pago' ? 'success' : 'info');
  };

  const remove = async (ids: string[]) => {
    const names = players.filter((p) => ids.includes(p.id)).map((p) => p.name);
    const ok = await confirm({
      title: ids.length === 1 ? 'Excluir jogador?' : `Excluir ${ids.length} jogadores?`,
      message: (
        <>
          {ids.length === 1 ? <strong className="text-ink">{names[0]}</strong> : 'Os jogadores selecionados'} {ids.length === 1 ? 'sai' : 'saem'} do elenco, junto com gols, assistências e
          pagamentos. Times já salvos no histórico não mudam.
        </>
      ),
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    removePlayers(ids);
    setSelected(new Set());
    toast(ids.length === 1 ? `${names[0]} excluído.` : `${ids.length} jogadores excluídos.`);
  };

  const gks = players.filter(isGK).length;
  const owing = players.filter((p) => monthlyState(finance.payments, p.id, month) === 'pendente').length;

  return (
    <div>
      <PageHeader title="Jogadores" subtitle={players.length ? `${players.length} no elenco · ${gks} goleiro${gks === 1 ? '' : 's'} · ${owing} devendo ${monthLabel(month, true)}` : 'O elenco fica salvo para todos os jogos.'}>
        <button className="btn" onClick={() => setImporting(true)}>
          <ListPlus size={17} /> Adicionar vários
        </button>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <UserPlus size={17} /> Novo jogador
        </button>
      </PageHeader>

      {players.length === 0 ? (
        <EmptyState icon={<Users size={30} />} title="Elenco vazio" text="Cadastre um por um ou cole a lista do grupo. Posição e nível são opcionais.">
          <button className="btn btn-primary" onClick={() => setEditing('new')}>
            <UserPlus size={17} /> Novo jogador
          </button>
          <button className="btn" onClick={() => setImporting(true)}>
            <ListPlus size={17} /> Colar lista de nomes
          </button>
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 basis-56">
              <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input id="players-search" className="input !pl-10" type="search" placeholder="Pesquisar pelo nome ou apelido" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <label className="flex items-center gap-2">
              <span className="sr-only">Ordenar por</span>
              <select id="players-sort" className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-1 rounded-xl border border-line bg-surface p-1" role="tablist" aria-label="Visualização">
              {(
                [
                  ['cards', LayoutGrid, 'Cards'],
                  ['lista', List, 'Lista'],
                ] as const
              ).map(([v, Icon, label]) => (
                <button key={v} role="tab" aria-selected={view === v} aria-label={label} title={label} className={cn('rounded-lg p-1.5 transition', view === v ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink')} onClick={() => setView(v)}>
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {(
              [
                ['todos', `Todos (${players.length})`],
                ['goleiros', `Goleiros (${gks})`],
                ['linha', `Linha (${players.length - gks})`],
                ['devendo', `Devendo ${monthLabel(month, true)} (${owing})`],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button
                key={f}
                aria-pressed={filter === f}
                className={cn('rounded-full border px-3 py-1 text-sm font-semibold transition', filter === f ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink')}
                onClick={() => setFilter(f)}
              >
                {label}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-2 text-sm text-muted">
              <Checkbox checked={allVisible} label="Selecionar todos da lista" onChange={() => setSelected(allVisible ? new Set() : new Set(list.map((p) => p.id)))} />
              Selecionar todos
            </span>
          </div>

          {selected.size > 0 && (
            <div className="anim-pop sticky top-[calc(env(safe-area-inset-top,0px)+64px)] z-10 mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-accent/50 bg-surface px-4 py-2.5 shadow-[var(--shadow)] lg:top-4">
              <span className="font-semibold">
                {selected.size} selecionado{selected.size === 1 ? '' : 's'}
              </span>
              <div className="ml-auto flex flex-wrap gap-2">
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setParticipants([...new Set([...draft.participantIds, ...selected])]);
                    toast(`${selected.size} jogador${selected.size === 1 ? '' : 'es'} no jogo do dia.`);
                    setSelected(new Set());
                    navigate('partida');
                  }}
                >
                  <CalendarPlus size={15} /> Jogo do dia
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    for (const id of selected) setMonthly(id, month, 'pago');
                    toast(`${selected.size} mensalidade${selected.size === 1 ? '' : 's'} de ${monthLabel(month)} marcada${selected.size === 1 ? '' : 's'} como paga${selected.size === 1 ? '' : 's'}.`);
                    setSelected(new Set());
                  }}
                >
                  <Check size={15} /> Pagaram {monthLabel(month, true)}
                </button>
                <button className="btn btn-sm btn-danger" onClick={() => remove([...selected])}>
                  <Trash2 size={15} /> Excluir
                </button>
                <button className="btn btn-sm btn-ghost btn-icon" onClick={() => setSelected(new Set())} aria-label="Limpar seleção">
                  <X size={16} />
                </button>
              </div>
            </div>
          )}

          {list.length === 0 ? (
            <p className="card px-4 py-10 text-center text-muted">Ninguém encontrado com esses filtros.</p>
          ) : view === 'cards' ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((p) => {
                const t = totals.get(p.id)!;
                const on = selected.has(p.id);
                return (
                  <li
                    key={p.id}
                    className={cn('card group relative flex cursor-pointer flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:border-accent/60', on && 'border-accent bg-accent/[0.06]')}
                    onClick={() => open(p)}
                  >
                    <div className="absolute right-3 top-3">
                      <Checkbox checked={on} onChange={() => toggle(p.id)} label={`Selecionar ${p.name}`} />
                    </div>
                    <div className="flex items-center gap-3 pr-8">
                      <Avatar player={p} size={52} ring={isGK(p) ? 'var(--gk)' : undefined} />
                      <div className="min-w-0">
                        <p className="truncate font-display text-2xl font-extrabold uppercase leading-tight">{displayName(p)}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PlayerTags player={p} />
                          <LevelStars level={p.level} />
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      <StatCell label="Jogos" value={t.games} />
                      <StatCell label="Gols" value={t.goals} />
                      <StatCell label="Assist." value={t.assists} />
                      <StatCell label="G/J" value={formatAvg(t.goalsPerGame)} strong />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <FeeChip state={monthlyState(finance.payments, p.id, month)} onToggle={() => toggleFee(p)} month={month} />
                      <div className="ml-auto flex gap-1">
                        <button
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLaunching(p);
                          }}
                        >
                          <Plus size={14} /> Lançar
                        </button>
                        <button
                          className="btn btn-ghost btn-icon"
                          aria-label={`Editar ${p.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing(p);
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="card overflow-hidden">
              {list.map((p) => {
                const t = totals.get(p.id)!;
                return (
                  <li
                    key={p.id}
                    className={cn('flex cursor-pointer items-center gap-3 border-b border-line px-4 py-2.5 transition last:border-b-0 hover:bg-surface2/60', selected.has(p.id) && 'bg-accent/[0.06]')}
                    onClick={() => open(p)}
                  >
                    <Checkbox checked={selected.has(p.id)} onChange={() => toggle(p.id)} label={`Selecionar ${p.name}`} />
                    <Avatar player={p} size={38} ring={isGK(p) ? 'var(--gk)' : undefined} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{displayName(p)}</p>
                      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                        <PlayerTags player={p} />
                        <span className="tnum">
                          {t.games}J · {t.goals}G · {t.assists}A
                        </span>
                      </div>
                    </div>
                    <span className="hidden sm:block">
                      <FeeChip state={monthlyState(finance.payments, p.id, month)} onToggle={() => toggleFee(p)} month={month} />
                    </span>
                    <button
                      className="btn btn-ghost btn-icon"
                      aria-label={`Lançar jogo de ${p.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setLaunching(p);
                      }}
                    >
                      <Plus size={16} />
                    </button>
                    <button
                      className="btn btn-ghost btn-icon hover:!text-danger"
                      aria-label={`Excluir ${p.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        remove([p.id]);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {editing && <PlayerFormModal player={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {launching && <StatEntryModal player={launching} own={false} onClose={() => setLaunching(null)} />}
      {importing && <ImportModal onClose={() => setImporting(false)} />}
    </div>
  );
}
