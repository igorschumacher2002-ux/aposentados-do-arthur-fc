import { Armchair, Calendar, Clock, Hand, Link2, ListPlus, MapPin, Plus, RotateCcw, Search, Shuffle, Ticket, Unlink2, UserPlus, Users, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Avatar, ImportModal, PlayerFormModal, PlayerTags } from '../components/players';
import { cn, confirm, EmptyState, Field, IssueList, Modal, PageHeader, Stepper, toast, Toggle } from '../components/ui';
import { displayName, isGK, precheck, teamName } from '../domain/draw';
import { nameKey } from '../domain/players';
import { teamColor } from '../domain/positions';
import { formatDate } from '../domain/share';
import type { Player } from '../domain/types';
import { navigate } from '../lib/router';
import { useAppStore } from '../store/useAppStore';

type GroupKind = 'keepTogether' | 'keepApart';

function GroupModal({ kind, participants, onClose }: { kind: GroupKind; participants: Player[]; onClose: () => void }) {
  const addGroup = useAppStore((s) => s.addGroup);
  const [ids, setIds] = useState<string[]>([]);
  const together = kind === 'keepTogether';
  return (
    <Modal
      title={together ? 'Manter juntos' : 'Separar jogadores'}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            disabled={ids.length < 2}
            onClick={() => {
              addGroup(kind, ids);
              onClose();
            }}
          >
            Salvar regra
          </button>
        </>
      }
    >
      <p className="mb-3 text-muted">
        {together ? 'Escolha dois ou mais jogadores que devem cair no mesmo time.' : 'Escolha dois ou mais jogadores que devem cair em times diferentes.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {participants.map((p) => {
          const on = ids.includes(p.id);
          return (
            <button
              key={p.id}
              aria-pressed={on}
              className={cn('flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold transition', on ? 'border-accent bg-accent/15 text-accent' : 'border-line hover:border-accent/60')}
              onClick={() => setIds(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])}
            >
              <Avatar player={p} size={26} />
              {displayName(p)}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export function NewMatch() {
  const s = useAppStore();
  const { players, draft } = s;
  const { config, match } = draft;
  const [query, setQuery] = useState('');
  const [quick, setQuick] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [group, setGroup] = useState<GroupKind | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = useMemo(() => new Set(draft.participantIds), [draft.participantIds]);
  const participants = useMemo(() => [...players.filter((p) => selected.has(p.id)), ...draft.guests], [players, selected, draft.guests]);
  const inMatch = new Set(participants.map((p) => p.id));
  const benchIds = config.allowReserves ? draft.benchIds.filter((id) => inMatch.has(id)) : [];
  const [guestName, setGuestName] = useState('');
  const [guestGk, setGuestGk] = useState(false);
  const [guestLevel, setGuestLevel] = useState('');
  const addGuest = (e: FormEvent) => {
    e.preventDefault();
    const res = s.addGuest({ name: guestName, isGoalkeeper: guestGk, level: guestLevel ? (Number(guestLevel) as 1 | 2 | 3 | 4 | 5) : undefined });
    if (!res.ok) return toast(res.error, 'error');
    toast(`${res.guest.name} entrou como convidado.`);
    setGuestName('');
    setGuestGk(false);
    setGuestLevel('');
  };
  const forcedBench = config.includeReservesInDraw ? [] : benchIds;
  const issues = useMemo(
    () => (participants.length ? precheck({ players: participants, config, forcedBench }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [participants, config, forcedBench.join()],
  );

  const sorted = useMemo(() => {
    const q = nameKey(query);
    return players
      .filter((p) => !q || nameKey(p.name).includes(q) || nameKey(p.nickname ?? '').includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [players, query]);

  const slots = config.teamCount * config.playersPerTeam;
  const pool = participants.length - forcedBench.length;
  const gks = participants.filter((p) => isGK(p) && !forcedBench.includes(p.id)).length;
  const missing = Math.max(0, slots - pool);
  const extra = Math.max(0, pool - slots) + forcedBench.length;
  const hasError = issues.some((i) => i.level === 'error');
  const status =
    participants.length === 0
      ? 'Selecione os jogadores da partida.'
      : hasError
        ? issues.find((i) => i.level === 'error')!.message
        : missing
          ? `${missing === 1 ? 'Falta 1 jogador' : `Faltam ${missing} jogadores`} para completar os times.`
          : extra
            ? `Times prontos para sorteio, com ${extra} reserva${extra === 1 ? '' : 's'}.`
            : 'Times prontos para sorteio.';

  const quickAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!quick.trim()) return;
    const existing = players.find((p) => nameKey(p.name) === nameKey(quick));
    if (existing) {
      if (!selected.has(existing.id)) s.toggleParticipant(existing.id);
      toast(`${existing.name} já estava cadastrado e foi selecionado.`, 'info');
    } else {
      const res = s.addPlayer({ name: quick, isGoalkeeper: false });
      if (!res.ok) return toast(res.error, 'error');
      s.toggleParticipant(res.player.id);
    }
    setQuick('');
  };

  const draw = async () => {
    if (hasError) return toast(issues.find((i) => i.level === 'error')!.message, 'error');
    const conflicts = issues.filter((i) => i.code.startsWith('conflict'));
    if (conflicts.length) {
      const ok = await confirm({
        title: 'Regras em conflito',
        message: (
          <div className="flex flex-col gap-3">
            <p>Nem todas as regras podem ser cumpridas ao mesmo tempo:</p>
            <IssueList issues={conflicts} />
            <p>Você pode ajustar as regras ou sortear assim mesmo — as regras possíveis serão respeitadas.</p>
          </div>
        ),
        confirmLabel: 'Sortear mesmo assim',
        cancelLabel: 'Ajustar regras',
      });
      if (!ok) return;
    }
    setBusy(true);
    // Dá um quadro para o indicador de carregamento aparecer antes do cálculo.
    await new Promise((r) => setTimeout(r, 30));
    const res = s.runDraw();
    setBusy(false);
    if (!res.ok) return toast(res.error, 'error');
    navigate('sorteio');
  };

  const reset = async () => {
    if (await confirm({ title: 'Recomeçar a partida?', message: 'Os dados da partida, a seleção de jogadores e as regras serão limpos. O cadastro de jogadores não é alterado.', confirmLabel: 'Recomeçar' })) {
      s.resetDraft();
      toast('Partida reiniciada.');
    }
  };

  const groupRow = (kind: GroupKind) =>
    config[kind].map((g) => {
      const names = g.playerIds.map((id) => players.find((p) => p.id === id)).filter((p): p is Player => !!p);
      const absent = names.filter((p) => !selected.has(p.id)).length;
      return (
        <li key={g.id} className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2">
          {kind === 'keepTogether' ? <Link2 size={16} className="flex-none text-accent" /> : <Unlink2 size={16} className="flex-none text-warn" />}
          <span className="min-w-0 flex-1 text-sm">
            {names.map(displayName).join(kind === 'keepTogether' ? ' + ' : ' × ')}
            {absent > 0 && <span className="text-muted"> ({absent} fora da partida)</span>}
          </span>
          <button className="btn btn-ghost btn-icon" aria-label="Remover regra" onClick={() => s.removeGroup(kind, g.id)}>
            <X size={15} />
          </button>
        </li>
      );
    });

  const summary = (
    <aside className="card flex flex-col gap-4 p-5 lg:sticky lg:top-6">
      <div>
        <p className="label">Partida</p>
        <p className="truncate text-xl font-semibold">{match.name.trim() || `Partida de ${formatDate(match.date)}`}</p>
        <p className="truncate text-sm text-muted">{[match.date && formatDate(match.date), match.time, match.location].filter(Boolean).join(' · ')}</p>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ['Jogadores', participants.length],
          ['Times', config.teamCount],
          ['Por time', config.playersPerTeam],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-bg px-2 py-3">
            <dd className="tnum font-display text-4xl font-extrabold leading-none">{v}</dd>
            <dt className="label mt-1 !text-[11px]">{k}</dt>
          </div>
        ))}
      </dl>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="font-semibold">
            <span className="tnum">{Math.min(pool, slots)}</span> de <span className="tnum">{slots}</span> vagas
          </span>
          <span className="flex items-center gap-1 text-muted">
            <Hand size={13} className={gks >= config.teamCount ? 'text-gk' : 'text-warn'} /> {gks} goleiro{gks === 1 ? '' : 's'}
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuenow={Math.min(pool, slots)} aria-valuemax={slots} aria-label="Vagas preenchidas">
          <div className={cn('h-full rounded-full transition-all duration-300', missing ? 'bg-warn' : 'bg-accent')} style={{ width: `${Math.min(100, (pool / slots) * 100)}%` }} />
        </div>
        <p className={cn('mt-2 text-sm font-semibold', hasError ? 'text-danger' : missing ? 'text-warn' : 'text-accent')}>{status}</p>
      </div>
      <IssueList issues={issues.filter((i) => i.level !== 'error' && i.code !== 'missing-players')} />
      <button className="btn btn-primary btn-lg w-full" onClick={draw} disabled={busy || participants.length === 0}>
        <Shuffle size={22} className={busy ? 'anim-spin' : ''} /> {busy ? 'Sorteando…' : 'Sortear times'}
      </button>
    </aside>
  );

  return (
    <div>
      <PageHeader title="Jogo do dia" subtitle="Defina o jogo, escolha quem vai, adicione convidados e monte os times.">
        <button className="btn btn-ghost" onClick={reset}>
          <RotateCcw size={16} /> Recomeçar
        </button>
      </PageHeader>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* Dados */}
          <section className="card p-5">
            <h2 className="mb-4 text-2xl font-bold uppercase">Dados da partida</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome da partida" className="sm:col-span-2">
                <input id="match-name" className="input" maxLength={60} placeholder="Ex.: Futebol de quarta-feira" value={match.name} onChange={(e) => s.setMatch({ name: e.target.value })} />
              </Field>
              <Field label="Data">
                <div className="relative">
                  <Calendar size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input id="match-date" type="date" className="input !pl-10" value={match.date} onChange={(e) => s.setMatch({ date: e.target.value })} />
                </div>
              </Field>
              <Field label="Horário" hint="opcional">
                <div className="relative">
                  <Clock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input id="match-time" type="time" className="input !pl-10" value={match.time} onChange={(e) => s.setMatch({ time: e.target.value })} />
                </div>
              </Field>
              <Field label="Local" hint="opcional" className="sm:col-span-2">
                <div className="relative">
                  <MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input id="match-location" className="input !pl-10" maxLength={80} placeholder="Ex.: Quadra do Parque" value={match.location} onChange={(e) => s.setMatch({ location: e.target.value })} />
                </div>
              </Field>
            </div>
          </section>

          {/* Jogadores */}
          <section className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-2xl font-bold uppercase">
                Elenco <span className="tnum text-accent">{participants.length - draft.guests.length}</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-sm" onClick={() => setImporting(true)}>
                  <ListPlus size={15} /> Colar lista
                </button>
                <button className="btn btn-sm" onClick={() => setAdding(true)}>
                  <UserPlus size={15} /> Novo jogador
                </button>
              </div>
            </div>

            <form onSubmit={quickAdd} className="mb-3 flex gap-2">
              <input id="quick-add" className="input" placeholder="Adicionar pelo nome e pressionar Enter" value={quick} maxLength={60} onChange={(e) => setQuick(e.target.value)} />
              <button className="btn btn-primary" type="submit" disabled={!quick.trim()} aria-label="Adicionar jogador">
                <Plus size={17} /> <span className="hidden sm:inline">Adicionar</span>
              </button>
            </form>

            {players.length === 0 ? (
              <EmptyState icon={<Users size={28} />} title="Sem jogadores ainda" text="Digite um nome acima, cole a lista do grupo ou cadastre com posição e nível." />
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-0 flex-1 basis-48">
                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <input id="match-search" type="search" className="input !h-9 !pl-9" placeholder="Pesquisar" value={query} onChange={(e) => setQuery(e.target.value)} />
                  </div>
                  <button className="btn btn-sm" onClick={() => s.setParticipants([...new Set([...draft.participantIds, ...sorted.map((p) => p.id)])])}>
                    Selecionar todos
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => s.setParticipants([])} disabled={!participants.length}>
                    Limpar
                  </button>
                </div>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {sorted.map((p) => {
                    const on = selected.has(p.id);
                    const benched = on && benchIds.includes(p.id);
                    return (
                      <li key={p.id} className={cn('flex items-center rounded-xl border transition', on ? 'border-accent/70 bg-accent/10' : 'border-line bg-bg')}>
                        <button className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left" aria-pressed={on} onClick={() => s.toggleParticipant(p.id)}>
                          <Avatar player={p} size={34} ring={isGK(p) ? 'var(--gk)' : undefined} />
                          <span className={cn('min-w-0 flex-1 truncate font-semibold', !on && 'text-muted')}>{displayName(p)}</span>
                          <PlayerTags player={p} />
                        </button>
                        {on && config.allowReserves && (
                          <button
                            className={cn('btn btn-icon mr-1.5 !h-8 !w-8', benched ? '!border-warn !bg-warn/20 !text-warn' : 'btn-ghost text-muted')}
                            aria-pressed={benched}
                            aria-label={`${benched ? 'Desmarcar' : 'Marcar'} ${p.name} como reserva`}
                            title={benched ? 'Marcado como reserva' : 'Marcar como reserva'}
                            onClick={() => s.toggleBench(p.id)}
                          >
                            <Armchair size={15} />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {sorted.length === 0 && <p className="py-6 text-center text-muted">Nenhum jogador encontrado para “{query}”.</p>}
              </>
            )}
          </section>

          {/* Convidados */}
          <section className="card p-5">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
                <Ticket size={20} className="text-accent" /> Convidados <span className="tnum text-accent">{draft.guests.length}</span>
              </h2>
            </div>
            <p className="mb-3 text-sm text-muted">Quem vem só hoje. O convidado entra na escalação e no sorteio, mas não fica salvo no elenco. Ele também entra na divisão da quadra no Financeiro.</p>
            <form onSubmit={addGuest} className="flex flex-wrap items-center gap-2">
              <input id="guest-name" className="input min-w-0 flex-1 basis-48" placeholder="Nome do convidado" maxLength={60} value={guestName} onChange={(e) => setGuestName(e.target.value)} />
              <select id="guest-level" className="input !w-auto" value={guestLevel} onChange={(e) => setGuestLevel(e.target.value)} aria-label="Nível do convidado">
                <option value="">Nível (opcional)</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    Nível {n}
                  </option>
                ))}
              </select>
              <label className={cn('flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold', guestGk ? 'border-gk bg-gk/10' : 'border-line')}>
                <input id="guest-gk" type="checkbox" className="h-4 w-4 accent-[var(--gk)]" checked={guestGk} onChange={(e) => setGuestGk(e.target.checked)} />
                <Hand size={15} /> Goleiro
              </label>
              <button className="btn btn-primary" type="submit" disabled={!guestName.trim()}>
                <Plus size={17} /> Adicionar
              </button>
            </form>
            {draft.guests.length > 0 && (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {draft.guests.map((g) => {
                  const benched = benchIds.includes(g.id);
                  return (
                    <li key={g.id} className="flex items-center gap-2.5 rounded-xl border border-accent/70 bg-accent/10 px-2.5 py-2">
                      <Avatar player={g} size={34} ring={isGK(g) ? 'var(--gk)' : undefined} />
                      <span className="min-w-0 flex-1 truncate font-semibold">{g.name}</span>
                      <PlayerTags player={g} />
                      {config.allowReserves && (
                        <button
                          className={cn('btn btn-icon !h-8 !w-8', benched ? '!border-warn !bg-warn/20 !text-warn' : 'btn-ghost text-muted')}
                          aria-pressed={benched}
                          aria-label={`${benched ? 'Desmarcar' : 'Marcar'} ${g.name} como reserva`}
                          onClick={() => s.toggleBench(g.id)}
                        >
                          <Armchair size={15} />
                        </button>
                      )}
                      <button className="btn btn-ghost btn-icon !h-8 !w-8" aria-label={`Remover ${g.name}`} onClick={() => s.removeGuest(g.id)}>
                        <X size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Times */}
          <section className="card p-5">
            <h2 className="mb-4 text-2xl font-bold uppercase">Times</h2>
            <div className="flex flex-wrap gap-x-10 gap-y-4">
              <div className="flex flex-col gap-1.5">
                <span className="label">Quantidade de times</span>
                <div className="flex flex-wrap items-center gap-2">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      aria-pressed={config.teamCount === n}
                      className={cn('btn !h-[42px] !w-[42px] !p-0 font-display text-xl', config.teamCount === n && 'btn-primary')}
                      onClick={() => s.setConfig({ teamCount: n })}
                    >
                      {n}
                    </button>
                  ))}
                  <span className="text-sm text-muted">ou</span>
                  <Stepper id="team-count" label="quantidade de times" value={config.teamCount} min={2} max={12} onChange={(v) => s.setConfig({ teamCount: v })} />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="label">Jogadores por time</span>
                <Stepper id="team-size" label="jogadores por time" value={config.playersPerTeam} min={1} max={30} onChange={(v) => s.setConfig({ playersPerTeam: v })} />
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {Array.from({ length: config.teamCount }, (_, i) => (
                <label key={i} className="flex items-center gap-2.5">
                  <span className="h-8 w-2 flex-none rounded-full" style={{ background: teamColor(i) }} />
                  <span className="sr-only">Nome do time {i + 1}</span>
                  <input
                    id={`team-name-${i}`}
                    className="input"
                    maxLength={24}
                    placeholder={teamName({ teamNames: [] }, i)}
                    value={config.teamNames[i] ?? ''}
                    onChange={(e) => {
                      const names = Array.from({ length: config.teamCount }, (_, k) => config.teamNames[k] ?? '');
                      names[i] = e.target.value;
                      s.setConfig({ teamNames: names });
                    }}
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Regras */}
          <section className="card p-5">
            <h2 className="mb-2 text-2xl font-bold uppercase">Regras do sorteio</h2>
            <div className="divide-y divide-line">
              <Toggle
                id="rule-gk"
                checked
                disabled
                onChange={() => {}}
                label="Equilibrar goleiros automaticamente"
                description="Sempre ativo: os goleiros são divididos entre os times da forma mais equilibrada possível."
              />
              <Toggle
                id="rule-pos"
                checked={config.balancePositions}
                onChange={(v) => s.setConfig({ balancePositions: v })}
                label="Tentar equilibrar as posições dos times"
                description="Distribui zagueiros, meias e atacantes entre os times. Quem não tem posição participa normalmente."
              />
              <Toggle
                id="rule-level"
                checked={config.balanceLevels}
                onChange={(v) => s.setConfig({ balanceLevels: v })}
                label="Equilibrar os times por nível técnico"
                description="Aproxima a soma dos níveis de cada time, sem tirar a aleatoriedade."
              />
              <Toggle
                id="rule-reserves"
                checked={config.allowReserves}
                onChange={(v) => s.setConfig({ allowReserves: v })}
                label="Permitir jogadores reservas"
                description="Se houver mais jogadores do que vagas, os excedentes são sorteados para o banco. Desativado, todos entram nos times."
              />
              {config.allowReserves && (
                <Toggle
                  id="rule-reserves-draw"
                  checked={config.includeReservesInDraw}
                  onChange={(v) => s.setConfig({ includeReservesInDraw: v })}
                  label="Incluir no sorteio quem está marcado como reserva"
                  description={
                    <>
                      Marque reservas com o ícone <Armchair size={13} className="inline -translate-y-px" /> na lista de jogadores. Desativado, eles vão direto para o banco
                      {benchIds.length ? ` (${benchIds.length} marcado${benchIds.length === 1 ? '' : 's'})` : ''}.
                    </>
                  }
                />
              )}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(['keepTogether', 'keepApart'] as GroupKind[]).map((kind) => (
                <div key={kind} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="label">{kind === 'keepTogether' ? 'Manter juntos' : 'Separar'}</span>
                    <button className="btn btn-sm" disabled={participants.length < 2} onClick={() => setGroup(kind)}>
                      <Plus size={15} /> Adicionar
                    </button>
                  </div>
                  {config[kind].length ? (
                    <ul className="flex flex-col gap-2">{groupRow(kind)}</ul>
                  ) : (
                    <p className="text-sm text-muted">{kind === 'keepTogether' ? 'Ninguém precisa cair no mesmo time.' : 'Ninguém precisa cair em times diferentes.'}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {summary}
      </div>

      {adding && <PlayerFormModal onClose={() => setAdding(false)} onSaved={(p) => s.toggleParticipant(p.id)} />}
      {importing && <ImportModal selectForMatch onClose={() => setImporting(false)} />}
      {group && <GroupModal kind={group} participants={participants} onClose={() => setGroup(null)} />}
    </div>
  );
}
