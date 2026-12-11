import { ArrowLeft, Pencil, Plus, Trash2, TrendingUp, Users, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar, GkBadge, LevelStars, PlayerFormModal } from '../components/players';
import { announceLevel, StatEntryModal } from '../components/stats';
import { adminName } from '../domain/club';
import { debtOf, formatMoney, gameDays, gamePayment } from '../domain/finance';
import { cn, confirm, EmptyState, toast } from '../components/ui';
import { displayName, isGK } from '../domain/draw';
import { LEVELS, POSITION_BY_ID } from '../domain/positions';
import { formatDate } from '../domain/share';
import { autoLevelStatus, formatAvg, LEVEL_THRESHOLDS, MIN_GAMES_FOR_AUTO_LEVEL, totalsOf } from '../domain/stats';
import type { StatEntry } from '../domain/types';
import { navigate } from '../lib/router';
import { useAppStore } from '../store/useAppStore';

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
  const allDays = gameDays(s.history, s.finance);
  const myDays = allDays.filter((d) => d.attendees.some((a) => a.id === player.id)).slice(0, 6);
  const myDebt = debtOf(player.id, allDays, s.finance.payments);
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
                <Wallet size={20} className="text-accent" /> Quadra
              </h2>
              <span className={cn('chip', myDebt.amount ? 'chip-warn' : 'chip-accent')}>{myDebt.amount ? `Deve ${formatMoney(myDebt.amount)}` : 'Em dia'}</span>
            </div>
            {myDays.length === 0 ? (
              <p className="text-sm text-muted">Ainda não jogou nenhum jogo sorteado pelo app.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {myDays.map((d) => {
                  const pay = gamePayment(s.finance.payments, d.date, player.id);
                  const me = { id: player.id, name: displayName(player), isGuest: false };
                  return (
                    <li key={d.date}>
                      <button
                        className={cn('flex w-full flex-col items-start rounded-xl border px-3 py-2 text-left transition', pay ? 'border-accent/50 bg-accent/10' : 'border-warn/40 bg-warn/10')}
                        title={pay ? 'Desfazer' : 'Marcar como pago'}
                        onClick={() => {
                          s.setGamePaid(d.date, [me], !pay);
                          toast(pay ? `Pagamento de ${formatDate(d.date).slice(0, 5)} desfeito.` : `Jogo de ${formatDate(d.date).slice(0, 5)} pago.`, pay ? 'info' : 'success');
                        }}
                      >
                        <span className="font-display text-lg font-bold uppercase">{formatDate(d.date).slice(0, 5)}</span>
                        <span className={cn('tnum text-xs font-semibold', pay ? 'text-accent' : 'text-warn')}>{pay ? `Pago · ${formatMoney(pay.amount)}` : `Deve ${formatMoney(d.share)}`}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-xs text-muted">Toque em um jogo para marcar como pago ou desfazer. A quadra é dividida entre quem foi.</p>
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
