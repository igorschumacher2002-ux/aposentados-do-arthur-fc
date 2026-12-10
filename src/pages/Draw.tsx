import { ArrowLeftRight, ClipboardList, Copy, Eraser, Image as ImageIcon, LayoutList, Lock, MessageCircle, RefreshCw, Shirt, Shuffle, X } from 'lucide-react';
import { MatchSheetModal } from '../components/sheet';
import { adminName } from '../domain/club';
import { useEffect, useMemo, useState } from 'react';
import { canShowPitch, DrawAnimation, LineupCard, Pitch, PrintButton, ShareModal, whatsappUrl, type EditApi } from '../components/draw';
import { cn, confirm, EmptyState, IssueList, PageHeader, toast } from '../components/ui';
import { balanceSnapshot } from '../domain/balance';
import { displayName } from '../domain/draw';
import { placeOf, type Place } from '../domain/editing';
import { formatDrawText, formatTeamText, matchSubtitle } from '../domain/share';
import { copyText } from '../lib/browser';
import { navigate } from '../lib/router';
import { useAppStore, useCurrentRecord } from '../store/useAppStore';

const BENCH_COLOR = '#8fa69a';

export function Draw() {
  const record = useCurrentRecord();
  const s = useAppStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<'lista' | 'campo'>('lista');
  const [sharing, setSharing] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reserveTeams, setReserveTeams] = useState(2);

  const byId = useMemo(() => new Map((record?.players ?? []).map((p) => [p.id, p])), [record?.players]);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const animating = !!record && s.pendingAnim && s.settings.animation && !reduced;

  useEffect(() => {
    if (s.pendingAnim && !animating) s.consumeAnim();
  }, [s, animating]);
  useEffect(() => setSelectedId(null), [record?.id, record?.drawCount]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelectedId(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!record) {
    return (
      <div>
        <PageHeader title="Sorteio" />
        <EmptyState icon={<Shuffle size={30} />} title="Nenhum sorteio aberto" text="Monte uma partida e sorteie os times. O resultado aparece aqui, pronto para editar e compartilhar.">
          <button className="btn btn-primary" onClick={() => navigate('partida')}>
            <Shuffle size={17} /> Montar partida
          </button>
          {s.history.length > 0 && (
            <button className="btn" onClick={() => navigate('historico')}>
              Ver histórico
            </button>
          )}
        </EmptyState>
      </div>
    );
  }

  if (animating) return <DrawAnimation record={record} onDone={s.consumeAnim} />;

  const lineup = { teams: record.teams.map((t) => t.playerIds), reserves: record.reserves };
  const report = (impact: string | null) => impact && toast(impact, 'warn');

  const edit: EditApi = {
    selectedId,
    lockedIds: record.lockedIds,
    onPick(id) {
      if (!selectedId) return setSelectedId(id);
      if (selectedId === id) return setSelectedId(null);
      if (placeOf(lineup, selectedId) === placeOf(lineup, id)) return setSelectedId(id);
      report(s.swap(selectedId, id));
      setSelectedId(null);
    },
    onMoveHere(place: Place) {
      if (!selectedId) return;
      report(s.move(selectedId, place));
      setSelectedId(null);
    },
    onDropOn(dragId, target) {
      if (target.id && placeOf(lineup, dragId) !== target.place) report(s.swap(dragId, target.id));
      else if (!target.id) report(s.move(dragId, target.place));
      setSelectedId(null);
    },
    onToggleLock: s.toggleLock,
  };

  const text = formatDrawText(record);
  const copy = async (t: string, ok: string) => toast((await copyText(t)) ? ok : 'Não foi possível copiar neste navegador.', 'success');
  const redraw = (keep: boolean) => {
    const res = s.redraw(keep);
    if (!res.ok) toast(res.error, 'error');
  };
  const clear = async () => {
    if (await confirm({ title: 'Limpar o resultado?', message: 'A tela de sorteio será esvaziada. Este sorteio continua salvo no histórico.', confirmLabel: 'Limpar' })) {
      s.clearResult();
      toast('Resultado limpo.');
    }
  };

  const snap = balanceSnapshot(lineup.teams, byId);
  const anyRated = record.players.some((p) => p.level);
  const pitchReady = record.teams.some((t) => canShowPitch(t.playerIds, byId));
  const selected = selectedId ? byId.get(selectedId) : null;
  const cols = record.teams.length === 2 ? 'md:grid-cols-2' : record.teams.length === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2';

  return (
    <div>
      <PageHeader
        title={record.match.name}
        subtitle={[matchSubtitle(record.match), record.createdBy && `sorteado por ${adminName(record.createdBy)}`].filter(Boolean).join(' · ') || undefined}
      >
        <button className="btn btn-primary" onClick={() => setSheet(true)}>
          <ClipboardList size={16} /> Lançar súmula
        </button>
        <button className="btn" onClick={() => redraw(false)}>
          <RefreshCw size={16} /> Sortear novamente
        </button>
        {record.lockedIds.length > 0 && (
          <button className="btn" onClick={() => redraw(true)}>
            <Lock size={16} /> Refazer mantendo {record.lockedIds.length} bloqueado{record.lockedIds.length === 1 ? '' : 's'}
          </button>
        )}
      </PageHeader>

      {/* Cabeçalho da impressão */}
      <div className="mb-4 hidden print:block">
        <h1 className="text-3xl font-extrabold uppercase">{record.match.name}</h1>
        <p>{matchSubtitle(record.match)}</p>
      </div>

      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <button className="btn" onClick={() => copy(text, 'Resultado copiado.')}>
          <Copy size={16} /> Copiar resultado
        </button>
        <a className="btn" href={whatsappUrl(text)} target="_blank" rel="noreferrer">
          <MessageCircle size={16} /> WhatsApp
        </a>
        <button className="btn" onClick={() => setSharing(true)}>
          <ImageIcon size={16} /> Gerar arte / imagem
        </button>
        <PrintButton />
        <button className="btn btn-ghost ml-auto" onClick={clear}>
          <Eraser size={16} /> Limpar resultado
        </button>
      </div>

      <div className="mb-4 flex flex-col gap-3">
        <IssueList issues={record.issues.filter((i) => i.level !== 'info')} />
        <div className="no-print flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm">
          {selected ? (
            <>
              <span className="flex min-w-0 items-center gap-2 font-semibold text-accent">
                <ArrowLeftRight size={16} className="flex-none" />
                <span className="min-w-0">{displayName(selected)} selecionado — toque em outro jogador para trocar, ou em “Mover para…”.</span>
              </span>
              <button className="btn btn-sm btn-ghost ml-auto" onClick={() => setSelectedId(null)}>
                <X size={14} /> Cancelar
              </button>
            </>
          ) : (
            <>
              <span className="text-muted">Toque em dois jogadores para trocá-los, ou arraste entre os times. O cadeado mantém o jogador no próximo sorteio.</span>
              <span className="ml-auto flex flex-wrap gap-2">
                <span className={cn('chip', snap.gkSpread <= 1 ? 'chip-accent' : 'chip-warn')}>Goleiros {snap.gkSpread <= 1 ? 'equilibrados' : 'desequilibrados'}</span>
                {anyRated && (
                  <span className={cn('chip', snap.levelSpread <= 2 ? 'chip-accent' : 'chip-warn')} title="Diferença entre a maior e a menor soma de nível (sem nível conta como 3)">
                    Diferença de nível {snap.levelSpread}
                  </span>
                )}
              </span>
            </>
          )}
        </div>
      </div>

      {pitchReady && (
        <div className="no-print mb-4 inline-flex gap-1 rounded-xl border border-line bg-surface p-1" role="tablist" aria-label="Visualização">
          {(
            [
              ['lista', 'Lista', LayoutList],
              ['campo', 'Campo', Shirt],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              role="tab"
              aria-selected={view === id}
              className={cn('flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition', view === id ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink')}
              onClick={() => setView(id)}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      )}

      <div className={cn('grid items-start gap-4', cols)}>
        {record.teams.map((t, i) =>
          view === 'campo' && pitchReady && canShowPitch(t.playerIds, byId) ? (
            <Pitch key={i} title={t.name} color={t.color} ids={t.playerIds} byId={byId} />
          ) : (
            <LineupCard
              key={i}
              title={t.name}
              color={t.color}
              ids={t.playerIds}
              byId={byId}
              place={i}
              edit={edit}
              onCopy={() => copy(formatTeamText(t, byId, i), `Escalação do ${t.name} copiada.`)}
              emptyText="Arraste jogadores para este time."
            />
          ),
        )}
      </div>

      <div className="mt-4">
        <LineupCard
          title="Reservas"
          color={BENCH_COLOR}
          ids={record.reserves}
          byId={byId}
          place="bench"
          edit={edit}
          emptyText="Sem reservas. Arraste um jogador para cá para colocá-lo no banco."
          footer={
            record.reserves.length >= 2 ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    const res = s.drawReserves(Math.min(reserveTeams, record.reserves.length));
                    if (!res.ok) toast(res.error, 'error');
                  }}
                >
                  <Shuffle size={15} /> Sortear só os reservas
                </button>
                <label className="flex items-center gap-2 text-sm text-muted">
                  em
                  <select id="reserve-teams" className="input !h-[34px] !w-auto" value={Math.min(reserveTeams, record.reserves.length)} onChange={(e) => setReserveTeams(Number(e.target.value))}>
                    {Array.from({ length: Math.min(4, record.reserves.length) - 1 }, (_, k) => k + 2).map((n) => (
                      <option key={n} value={n}>
                        {n} times
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-sm text-muted">Para substituir alguém, toque no reserva e depois no titular.</span>
              </div>
            ) : record.reserves.length === 1 ? (
              <span className="text-sm text-muted">Para substituir alguém, toque no reserva e depois no titular.</span>
            ) : undefined
          }
        />
      </div>

      {record.reserveTeams && record.reserveTeams.length > 0 && (
        <section className="mt-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-2xl font-bold uppercase">Sorteio entre os reservas</h2>
            <button className="btn btn-sm btn-ghost no-print" onClick={s.clearReserveTeams}>
              <X size={15} /> Remover
            </button>
          </div>
          <div className="grid items-start gap-4 md:grid-cols-2">
            {record.reserveTeams.map((t, i) => (
              <LineupCard key={i} title={t.name} color={t.color} ids={t.playerIds.filter((id) => record.reserves.includes(id))} byId={byId} />
            ))}
          </div>
        </section>
      )}

      <details className="card no-print mt-5 px-5 py-4">
        <summary className="cursor-pointer font-display text-xl font-bold uppercase">Configurações usadas e alterações</summary>
        <div className="mt-3 grid gap-5 text-sm md:grid-cols-2">
          <div>
            <p className="label mb-2">Configurações</p>
            <ul className="flex flex-col gap-1 text-muted">
              <li>
                {record.config.teamCount} times de {record.config.playersPerTeam} · {record.players.length} participantes
              </li>
              <li>Goleiros equilibrados: sim</li>
              <li>Equilíbrio por posição: {record.config.balancePositions ? 'sim' : 'não'}</li>
              <li>Equilíbrio por nível: {record.config.balanceLevels ? 'sim' : 'não'}</li>
              <li>Reservas: {record.config.allowReserves ? 'permitidos' : 'não permitidos'}</li>
              {(['keepTogether', 'keepApart'] as const).map((k) =>
                record.config[k].map((g) => (
                  <li key={g.id}>
                    {k === 'keepTogether' ? 'Juntos' : 'Separados'}:{' '}
                    {g.playerIds
                      .map((id) => byId.get(id))
                      .filter(Boolean)
                      .map((p) => displayName(p!))
                      .join(', ')}
                  </li>
                )),
              )}
              {record.issues
                .filter((i) => i.level === 'info')
                .map((i) => (
                  <li key={i.code}>{i.message}</li>
                ))}
            </ul>
          </div>
          <div>
            <p className="label mb-2">Alterações ({record.changes.length})</p>
            {record.changes.length ? (
              <ol className="flex max-h-56 flex-col gap-1 overflow-y-auto text-muted">
                {record.changes.map((c, i) => (
                  <li key={i}>
                    <span className="tnum mr-2 opacity-70">{new Date(c.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    {c.text}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted">Nenhuma alteração manual.</p>
            )}
          </div>
        </div>
      </details>

      {sharing && <ShareModal record={record} onClose={() => setSharing(false)} />}
      {sheet && <MatchSheetModal record={record} onClose={() => setSheet(false)} />}
    </div>
  );
}
