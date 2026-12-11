import { CopyPlus, Eye, History as HistoryIcon, Settings2, Shuffle, Trash2, Users } from 'lucide-react';
import { confirm, EmptyState, PageHeader, toast } from '../components/ui';
import { displayName, isGK } from '../domain/draw';
import { matchSubtitle } from '../domain/share';
import { navigate } from '../lib/router';
import { useAppStore } from '../store/useAppStore';

export function History() {
  const { history, openRecord, deleteRecord, reuseFromRecord, clearHistory } = useAppStore();

  const remove = async (id: string, name: string) => {
    if (await confirm({ title: 'Excluir este sorteio?', message: <>O sorteio de <strong className="text-ink">{name}</strong> será removido do histórico. Esta ação não pode ser desfeita.</>, confirmLabel: 'Excluir', danger: true })) {
      deleteRecord(id);
      toast('Sorteio excluído do histórico.');
    }
  };
  const reuse = (id: string, what: Parameters<typeof reuseFromRecord>[1], message: string) => {
    reuseFromRecord(id, what);
    toast(message);
    navigate('partida');
  };

  return (
    <div>
      <PageHeader title="Histórico" subtitle={history.length ? `${history.length} sorteio${history.length === 1 ? '' : 's'} salvo${history.length === 1 ? '' : 's'}` : undefined}>
        {history.length > 1 && (
          <button
            className="btn btn-ghost"
            onClick={async () => {
              if (await confirm({ title: 'Apagar todo o histórico?', message: 'Todos os sorteios salvos serão removidos. Os jogadores cadastrados continuam.', confirmLabel: 'Apagar tudo', danger: true })) {
                clearHistory();
                toast('Histórico apagado.');
              }
            }}
          >
            <Trash2 size={16} /> Apagar tudo
          </button>
        )}
      </PageHeader>

      {history.length === 0 ? (
        <EmptyState icon={<HistoryIcon size={30} />} title="Nenhum sorteio no histórico" text="Cada sorteio fica salvo aqui com os times, reservas, regras usadas e trocas manuais.">
          <button className="btn btn-primary" onClick={() => navigate('partida')}>
            <Shuffle size={17} /> Fazer o primeiro sorteio
          </button>
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {history.map((r) => {
            const byId = new Map(r.players.map((p) => [p.id, p]));
            const manual = r.changes.filter((c) => !c.text.startsWith('Novo sorteio') && !c.text.startsWith('Sorteio entre')).length;
            return (
              <li key={r.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-3xl font-extrabold uppercase">{r.match.name}</h2>
                    <p className="text-sm text-muted">
                      {[matchSubtitle(r.match), `sorteado em ${new Date(r.createdAt).toLocaleDateString('pt-BR')}`].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="chip">{r.players.length} jogadores</span>
                    {r.reserves.length > 0 && <span className="chip">{r.reserves.length} reservas</span>}
                    {r.config.balanceLevels && <span className="chip chip-accent">Nível</span>}
                    {r.config.balancePositions && <span className="chip chip-accent">Posições</span>}
                    {manual > 0 && <span className="chip chip-warn">{manual} troca{manual === 1 ? '' : 's'}</span>}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[...r.teams, ...(r.reserves.length ? [{ name: 'Reservas', color: '#a8a290', playerIds: r.reserves }] : [])].map((t) => (
                    <div key={t.name} className="rounded-xl border border-line bg-bg p-3">
                      <p className="mb-1 flex items-center gap-2 font-display text-lg font-bold uppercase">
                        <span className="h-3 w-3 flex-none rounded-full" style={{ background: t.color }} />
                        <span className="truncate">{t.name}</span>
                        <span className="tnum ml-auto text-sm text-muted">{t.playerIds.length}</span>
                      </p>
                      <p className="text-sm text-muted">
                        {t.playerIds
                          .map((id) => byId.get(id))
                          .filter(Boolean)
                          .map((p) => displayName(p!) + (isGK(p!) ? ' 🧤' : '') + (p!.isGuest ? ' (conv.)' : ''))
                          .join(', ')}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      openRecord(r.id);
                      navigate('sorteio');
                    }}
                  >
                    <Eye size={15} /> Visualizar
                  </button>
                  <button className="btn btn-sm" onClick={() => reuse(r.id, { participants: true, config: false, match: false }, 'Participantes carregados na nova partida.')}>
                    <Users size={15} /> Reutilizar participantes
                  </button>
                  <button className="btn btn-sm" onClick={() => reuse(r.id, { participants: false, config: true, match: false }, 'Configurações carregadas na nova partida.')}>
                    <Settings2 size={15} /> Repetir configurações
                  </button>
                  <button className="btn btn-sm" onClick={() => reuse(r.id, { participants: true, config: true, match: true }, 'Partida duplicada: confira a data e sorteie.')}>
                    <CopyPlus size={15} /> Duplicar partida
                  </button>
                  <button className="btn btn-sm btn-ghost ml-auto hover:!text-danger" onClick={() => remove(r.id, r.match.name)}>
                    <Trash2 size={15} /> Excluir
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
