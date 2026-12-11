import { CalendarPlus, ChevronRight, History, Shuffle, Trophy, UserPlus, Users, Wallet } from 'lucide-react';
import { Crest } from '../components/AppShell';
import { adminName } from '../domain/club';
import { collectedInMonth, debts, formatMoney, gameDays, monthLabel, monthOf } from '../domain/finance';
import { useMemo, useState } from 'react';
import { Avatar, ImportModal, PlayerFormModal } from '../components/players';
import { BallIcon, EmptyState, toast } from '../components/ui';
import { isGK } from '../domain/draw';
import { nameKey } from '../domain/players';
import { matchSubtitle } from '../domain/share';
import { formatAvg, totalsOf } from '../domain/stats';
import type { Level, PositionId } from '../domain/types';
import { navigate } from '../lib/router';
import { todayIso, useAppStore } from '../store/useAppStore';

const SAMPLE: [string, PositionId | undefined, Level | undefined, boolean][] = [
  ['João', 'GOL', 4, true],
  ['André', 'GOL', 3, true],
  ['Pedro', 'ZAG', 3, false],
  ['Marcelo', 'ZAG', 4, false],
  ['Thiago', 'LAT', 3, false],
  ['Rafael', 'VOL', 4, false],
  ['Diego', 'VOL', 2, false],
  ['Lucas', 'MC', 5, false],
  ['Gabriel', 'MC', 3, false],
  ['Bruno', 'PON', 4, false],
  ['Matheus', 'PON', 2, false],
  ['Carlos', 'ATA', 5, false],
  ['Felipe', 'ATA', 3, false],
  ['Vini', undefined, undefined, false],
];

export function loadSamplePlayers(): number {
  const { addPlayer } = useAppStore.getState();
  let n = 0;
  for (const [name, position, level, isGoalkeeper] of SAMPLE) if (addPlayer({ name, position, level, isGoalkeeper }).ok) n++;
  return n;
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="card flex flex-col justify-between gap-1 px-4 py-4">
      <span className="label">{label}</span>
      <span className="tnum font-display text-5xl font-extrabold leading-none">{value}</span>
      <span className="min-h-5 truncate text-sm text-muted">{sub}</span>
    </div>
  );
}

export function Dashboard() {
  const { players, stats, history, draft, openRecord, openProfile, finance, session } = useAppStore();
  const month = monthOf(todayIso());
  const owing = useMemo(() => debts(gameDays(history, finance), finance.payments), [history, finance]);
  const toReceive = owing.reduce((t, d) => t + d.amount, 0);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const last = history[0];

  const top = useMemo(() => {
    const count = new Map<string, { name: string; n: number }>();
    for (const r of history)
      for (const p of r.players.filter((x) => !x.isGuest)) {
        const k = nameKey(p.name);
        const e = count.get(k) ?? { name: p.name, n: 0 };
        e.n++;
        count.set(k, e);
      }
    return [...count.values()].sort((a, b) => b.n - a.n).slice(0, 6);
  }, [history]);

  const scorers = useMemo(
    () =>
      players
        .map((p) => ({ p, t: totalsOf(stats.filter((e) => e.playerId === p.id)) }))
        .filter((x) => x.t.games > 0)
        .sort((a, b) => b.t.goals - a.t.goals || b.t.goalsPerGame - a.t.goalsPerGame || b.t.assists - a.t.assists)
        .slice(0, 6),
    [players, stats],
  );
  const gks = players.filter(isGK).length;
  const open = (id: string) => {
    openRecord(id);
    navigate('sorteio');
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="card grass-hero relative overflow-hidden px-5 py-6 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute right-8 top-1/2 hidden -translate-y-1/2 xl:block">
          <Crest size={176} />
        </div>
        <p className="label !text-accent">Fala, {adminName(session?.adminId) || 'presidente'}!</p>
        <h1 className="mt-1 max-w-xl text-5xl font-extrabold uppercase sm:text-6xl">Aposentados do Arthur F.C</h1>
        <p className="mt-2 max-w-lg text-muted">Monte os times do jogo, lance a súmula com gols e assistências e controle quem já pagou.</p>
        <div className="relative mt-5 flex flex-wrap gap-2">
          <button className="btn btn-primary btn-lg" onClick={() => navigate('partida')}>
            <CalendarPlus size={20} /> Jogo do dia
          </button>
          <button className="btn btn-lg" onClick={() => navigate('financeiro')}>
            <Wallet size={20} /> Financeiro
          </button>
          <button className="btn btn-lg" onClick={() => setAdding(true)}>
            <UserPlus size={20} /> Novo jogador
          </button>
        </div>
        {draft.participantIds.length + draft.guests.length > 0 && (
          <button className="mt-4 flex items-center gap-1 text-sm font-semibold text-accent" onClick={() => navigate('partida')}>
            Continuar o jogo do dia ({draft.participantIds.length + draft.guests.length} confirmados) <ChevronRight size={16} />
          </button>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Jogadores" value={players.length} sub={players.length ? `${gks} goleiro${gks === 1 ? '' : 's'}` : 'Nenhum cadastrado'} />
        <Stat label="Jogos" value={history.length} sub={last ? `último: ${last.match.name}` : 'Nenhum jogo ainda'} />
        <Stat label={`Caixa ${monthLabel(month, true)}`} value={formatMoney(collectedInMonth(finance.payments, month))} sub={toReceive ? `${formatMoney(toReceive)} a receber` : 'Nada a receber'} />
        <Stat label="Devendo" value={owing.length} sub={owing.length === 1 ? 'pessoa com jogo em aberto' : 'pessoas com jogo em aberto'} />
      </section>

      {players.length === 0 ? (
        <EmptyState icon={<Users size={30} />} title="Comece pelo elenco" text="Cadastre os jogadores uma vez e reutilize em todas as partidas. Só o nome é obrigatório.">
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            <UserPlus size={17} /> Cadastrar jogador
          </button>
          <button className="btn" onClick={() => setImporting(true)}>
            Colar lista de nomes
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              const n = loadSamplePlayers();
              toast(`${n} jogadores de exemplo adicionados. Você pode editá-los ou excluí-los em Jogadores.`);
            }}
          >
            Usar jogadores de exemplo
          </button>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="card flex flex-col gap-3 p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-2xl font-bold uppercase">Último sorteio</h2>
              {last && (
                <button className="btn btn-sm" onClick={() => open(last.id)}>
                  Abrir <ChevronRight size={15} />
                </button>
              )}
            </div>
            {last ? (
              <>
                <div>
                  <p className="text-lg font-semibold">{last.match.name}</p>
                  <p className="text-sm text-muted">{matchSubtitle(last.match)}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {last.teams.map((t) => (
                    <div key={t.name} className="rounded-xl border border-line bg-bg p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
                        <span className="font-display text-lg font-bold uppercase">{t.name}</span>
                        <span className="ml-auto text-sm text-muted">{t.playerIds.length}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {t.playerIds.map((id) => {
                          const p = last.players.find((x) => x.id === id);
                          return p ? <Avatar key={id} player={p} size={30} ring={isGK(p) ? 'var(--gk)' : undefined} /> : null;
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-start gap-3 py-4">
                <p className="text-muted">Nenhum sorteio realizado. Monte uma partida para ver os times aqui.</p>
                <button className="btn btn-primary" onClick={() => navigate('partida')}>
                  <Shuffle size={17} /> Sortear times
                </button>
              </div>
            )}
          </section>

          <section className="card flex flex-col gap-3 p-5">
            <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
              <Trophy size={20} className="text-warn" /> Mais presentes
            </h2>
            {top.length ? (
              <ol className="flex flex-col gap-2">
                {top.map((t, i) => (
                  <li key={t.name} className="flex items-center gap-3">
                    <span className="tnum w-5 font-display text-xl font-bold text-muted">{i + 1}</span>
                    <Avatar player={players.find((p) => nameKey(p.name) === nameKey(t.name)) ?? { name: t.name }} size={32} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                    <span className="tnum text-sm text-muted">
                      {t.n} partida{t.n === 1 ? '' : 's'}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-2 text-muted">O ranking de presença aparece depois do primeiro sorteio.</p>
            )}
          </section>

          <section className="card flex min-w-0 flex-col gap-3 p-5 lg:col-span-3">
            <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
              <BallIcon size={20} className="text-accent" /> Artilharia
            </h2>
            {scorers.length ? (
              <div className="overflow-x-auto">
                <table className="tnum w-full min-w-[480px] text-left text-sm">
                  <thead>
                    <tr className="label border-b border-line">
                      <th className="py-2 pr-2 font-bold">#</th>
                      <th className="py-2 pr-2 font-bold">Jogador</th>
                      <th className="py-2 pr-2 text-right font-bold">Jogos</th>
                      <th className="py-2 pr-2 text-right font-bold">Gols</th>
                      <th className="py-2 pr-2 text-right font-bold">Assist.</th>
                      <th className="py-2 text-right font-bold">Gols/jogo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scorers.map(({ p, t }, i) => (
                      <tr key={p.id} className="border-b border-line/60 last:border-b-0">
                        <td className="py-2 pr-2 font-display text-lg font-bold text-muted">{i + 1}</td>
                        <td className="py-2 pr-2">
                          <button
                            className="flex items-center gap-2.5 font-semibold hover:text-accent"
                            onClick={() => {
                              openProfile(p.id);
                              navigate('perfil');
                            }}
                          >
                            <Avatar player={p} size={28} />
                            {p.nickname || p.name}
                          </button>
                        </td>
                        <td className="py-2 pr-2 text-right">{t.games}</td>
                        <td className="py-2 pr-2 text-right font-display text-lg font-bold">{t.goals}</td>
                        <td className="py-2 pr-2 text-right">{t.assists}</td>
                        <td className="py-2 text-right text-accent">{formatAvg(t.goalsPerGame)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted">Abra o perfil de um jogador e lance os jogos, gols e assistências. A artilharia aparece aqui.</p>
            )}
          </section>

          {history.length > 1 && (
            <section className="card flex flex-col gap-3 p-5 lg:col-span-3">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold uppercase">Times anteriores</h2>
                <button className="btn btn-sm btn-ghost" onClick={() => navigate('historico')}>
                  <History size={15} /> Ver histórico
                </button>
              </div>
              <ul className="grid gap-2 md:grid-cols-2">
                {history.slice(1, 5).map((r) => (
                  <li key={r.id}>
                    <button className="flex w-full items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2.5 text-left transition hover:border-accent/60" onClick={() => open(r.id)}>
                      <BallIcon size={20} className="flex-none text-accent" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{r.match.name}</span>
                        <span className="block truncate text-sm text-muted">
                          {r.teams.map((t) => `${t.name} (${t.playerIds.length})`).join(' × ')}
                        </span>
                      </span>
                      <ChevronRight size={16} className="flex-none text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {adding && <PlayerFormModal onClose={() => setAdding(false)} />}
      {importing && <ImportModal onClose={() => setImporting(false)} />}
    </div>
  );
}
