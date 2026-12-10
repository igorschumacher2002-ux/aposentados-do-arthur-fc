import { ArrowLeft, Pencil, Plus, Trash2, TrendingUp, Users, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar, GkBadge, LevelStars, PlayerFormModal } from '../components/players';
import { announceLevel, StatEntryModal } from '../components/stats';
import { adminName } from '../domain/club';
import { formatMoney, monthLabel, monthlyPayment, monthOf, shiftMonth, type MonthlyState } from '../domain/finance';
import { cn, confirm, EmptyState, toast } from '../components/ui';
import { isGK } from '../domain/draw';
import { LEVELS, POSITION_BY_ID } from '../domain/positions';
import { formatDate } from '../domain/share';
import { autoLevelStatus, formatAvg, LEVEL_THRESHOLDS, MIN_GAMES_FOR_AUTO_LEVEL, totalsOf } from '../domain/stats';
import type { StatEntry } from '../domain/types';
import { navigate } from '../lib/router';
import { todayIso, useAppStore } from '../store/useAppStore';

function Tile({ label, value, strong, className }: { label: string; value: string | number; strong?: boolean; className?: string }) {
  return (
    <div className={cn('card flex flex-col gap-1 px-4 py-3.5', className)}>
      <span className="label">{label}</span>
      <span className={cn('tnum font-display text-4xl font-extrabold leading-none', strong && 'text-accent')}>{value}</span>
    </div>
  );
}

export function Profile() {
  const s = useAppStore();
  const player = s.players.find((p) => p.id === s.profileId);
  const entries = useMemo(
    () => s.stats.filter((e) => e.playerId === s.profileId).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [s.stats, s.profileId],
  );
  const [editing, setEditing] = useState<StatEntry | 'new' | null>(null);
  const [editPlayer, setEditPlayer] = useState(false);

  if (!player) {
    return (
      <EmptyState icon={<Users size={30} />} title="Escolha um jogador" text="Abra o perfil de um jogador na lista de jogadores para ver os números e lançar jogos.">
        <button className="btn btn-primary" onClick={() => navigate('jogadores')}>
          <Users size={17} /> Ver jogadores
        </button>
      </EmptyState>
    );
  }

  const own = false;
  const thisMonth = monthOf(todayIso());
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(thisMonth, -i));
  const totals = totalsOf(entries);
  const status = autoLevelStatus(player, totals);

  const remove = async (e: StatEntry) => {
    const ok = await confirm({
      title: 'Excluir lançamento?',
      message: `O lançamento de ${formatDate(e.date)} (${e.games} jogo${e.games === 1 ? '' : 's'}, ${e.goals} gol${e.goals === 1 ? '' : 's'}, ${e.assists} assist.) será removido e as médias recalculadas.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    const res = s.deleteStat(e.id);
    toast('Lançamento excluído.');
    announceLevel(res.level, own);
  };

  const levelCard = (() => {
    if (status.kind === 'auto') {
      const cur = LEVEL_THRESHOLDS.find((t) => t.level === status.level)!;
      const pct = status.next ? Math.min(100, ((totals.index - cur.min) / (status.next.min - cur.min)) * 100) : 100;
      return (
        <>
          <p className="text-muted">
            Índice de participação <strong className="tnum text-ink">{formatAvg(totals.index)}</strong>
            {status.next ? (
              <>
                {' '}
                · faltam <strong className="tnum text-ink">{formatAvg(status.next.min - totals.index)}</strong> para o nível {status.next.level}
              </>
            ) : (
              ' · nível máximo'
            )}
          </p>
          <div className="h-2.5 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemax={100} aria-label="Progresso até o próximo nível">
            <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-muted">Índice = (gols + 0,75 × assistências) ÷ jogos. O nível sobe ou desce conforme a média.</p>
        </>
      );
    }
    const text =
      status.kind === 'warming-up'
        ? `O nível passa a ser calculado depois de ${MIN_GAMES_FOR_AUTO_LEVEL} jogos. ${status.gamesLeft === 1 ? 'Falta 1 jogo' : `Faltam ${status.gamesLeft} jogos`}.`
        : status.kind === 'goalkeeper'
          ? 'Goleiros não têm nível automático, porque gols e assistências não medem bem o desempenho no gol. O organizador define o nível.'
          : 'Nível definido manualmente pelo organizador.';
    return <p className="text-muted">{text}</p>;
  })();

  return (
    <div className="flex flex-col gap-5">
      {(
        <button className="no-print flex items-center gap-1.5 self-start text-sm font-semibold text-muted hover:text-ink" onClick={() => navigate('jogadores')}>
          <ArrowLeft size={16} /> Jogadores
        </button>
      )}

      <section className="card grass-hero flex flex-wrap items-center gap-5 p-5 sm:p-6">
        <Avatar player={player} size={84} ring={isGK(player) ? 'var(--gk)' : 'var(--accent)'} />
        <div className="min-w-0 flex-1">
          <p className="label !text-accent">Perfil do jogador</p>
          <h1 className="truncate text-5xl font-extrabold uppercase">{player.nickname || player.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            {player.nickname && <span>{player.name}</span>}
            {isGK(player) && <GkBadge />}
            {player.position && player.position !== 'GOL' && <span className="chip">{POSITION_BY_ID[player.position].label}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary btn-lg" onClick={() => setEditing('new')}>
            <Plus size={20} /> Lançar jogo
          </button>
          {(
            <button className="btn btn-lg" onClick={() => setEditPlayer(true)}>
              <Pencil size={18} /> Editar
            </button>
          )}
        </div>
      </section>

      <section className="grid grid-cols-6 gap-3 lg:grid-cols-5">
        <Tile className="col-span-2 lg:col-span-1" label="Jogos" value={totals.games} />
        <Tile className="col-span-2 lg:col-span-1" label="Gols" value={totals.goals} />
        <Tile className="col-span-2 lg:col-span-1" label="Assist." value={totals.assists} />
        <Tile className="col-span-3 lg:col-span-1" label="Gols por jogo" value={formatAvg(totals.goalsPerGame)} strong />
        <Tile className="col-span-3 lg:col-span-1" label="Assist. por jogo" value={formatAvg(totals.assistsPerGame)} strong />
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="card flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
                <TrendingUp size={20} className="text-accent" /> Nível
              </h2>
              {player.level ? (
                <span className="flex items-center gap-2">
                  <LevelStars level={player.level} size={16} />
                  <span className="font-display text-lg font-bold uppercase">
                    {player.level} · {LEVELS[player.level - 1].label}
                  </span>
                </span>
              ) : (
                <span className="text-sm text-muted">Sem nível</span>
              )}
            </div>
            {levelCard}
          </section>

          <section className="card flex flex-col gap-3 p-5">
            <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
              <Wallet size={20} className="text-accent" /> Mensalidades
            </h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {months.map((m) => {
                const pay = monthlyPayment(s.finance.payments, player.id, m);
                const state: MonthlyState = pay?.status ?? 'pendente';
                return (
                  <li key={m}>
                    <button
                      className={cn(
                        'flex w-full flex-col items-start rounded-xl border px-3 py-2 text-left transition',
                        state === 'pago' ? 'border-accent/50 bg-accent/10' : state === 'isento' ? 'border-line bg-bg' : 'border-warn/40 bg-warn/10',
                      )}
                      title={state === 'pendente' ? 'Marcar como pago' : 'Desfazer'}
                      onClick={() => {
                        s.setMonthly(player.id, m, state === 'pendente' ? 'pago' : 'pendente');
                        toast(state === 'pendente' ? `${monthLabel(m)} marcado como pago.` : `Pagamento de ${monthLabel(m)} desfeito.`, state === 'pendente' ? 'success' : 'info');
                      }}
                    >
                      <span className="font-display text-lg font-bold uppercase">{monthLabel(m, true)}</span>
                      <span className={cn('text-xs font-semibold', state === 'pago' ? 'text-accent' : state === 'isento' ? 'text-muted' : 'text-warn')}>
                        {state === 'pago' ? `Pago${pay?.amount ? ` · ${formatMoney(pay.amount)}` : ''}` : state === 'isento' ? 'Isento' : 'Pendente'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-muted">Toque em um mês para marcar como pago ou desfazer. Isenções ficam no Financeiro.</p>
          </section>
        </div>

        <section className="card flex min-w-0 flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
            <h2 className="text-2xl font-bold uppercase">Lançamentos</h2>
            <span className="text-sm text-muted">
              {entries.length} dia{entries.length === 1 ? '' : 's'} de jogo
            </span>
          </div>
          {entries.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-5 py-10 text-center">
              <p className="max-w-sm text-muted">Nenhum jogo lançado ainda. Depois de cada pelada, registre quantos jogos, gols e assistências {own ? 'você fez' : 'o jogador fez'}.</p>
              <button className="btn btn-primary" onClick={() => setEditing('new')}>
                <Plus size={17} /> Lançar o primeiro jogo
              </button>
            </div>
          ) : (
            <ul>
              {entries.map((e) => (
                <li key={e.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
                  <span className="tnum w-24 flex-none font-display text-lg font-bold">{formatDate(e.date)}</span>
                  <span className="tnum min-w-0 flex-1 text-sm text-muted">
                    {e.by && <span className="block text-xs">lançado por {adminName(e.by)}{e.recordId ? ' na súmula' : ''}</span>}
                    <strong className="text-ink">{e.games}</strong> jogo{e.games === 1 ? '' : 's'} · <strong className="text-ink">{e.goals}</strong> gol{e.goals === 1 ? '' : 's'} ·{' '}
                    <strong className="text-ink">{e.assists}</strong> assist.
                  </span>
                  <button className="btn btn-ghost btn-icon" aria-label={`Editar lançamento de ${formatDate(e.date)}`} onClick={() => setEditing(e)}>
                    <Pencil size={15} />
                  </button>
                  <button className="btn btn-ghost btn-icon hover:!text-danger" aria-label={`Excluir lançamento de ${formatDate(e.date)}`} onClick={() => remove(e)}>
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {editing && <StatEntryModal player={player} own={own} entry={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {editPlayer && <PlayerFormModal player={player} onClose={() => setEditPlayer(false)} />}
    </div>
  );
}
