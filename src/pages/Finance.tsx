import { Check, ChevronLeft, ChevronRight, Copy, MessageCircle, Search, Undo2, UserPlus, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/players';
import { cn, EmptyState, PageHeader, toast } from '../components/ui';
import { adminName, CLUB_NAME } from '../domain/club';
import { displayName } from '../domain/draw';
import { nameKey } from '../domain/players';
import { chargeMessage, formatMoney, guestPayment, guestsOfMonth, monthLabel, monthlyPayment, monthOf, monthSummary, parseMoney, shiftMonth, type MonthlyState } from '../domain/finance';
import { formatDate } from '../domain/share';
import { copyText } from '../lib/browser';
import { navigate } from '../lib/router';
import { todayIso, useAppStore } from '../store/useAppStore';

type Filter = 'todos' | 'pendente' | 'pago' | 'isento';

const STATE_STYLE: Record<MonthlyState, string> = {
  pago: 'chip-accent',
  isento: '',
  pendente: 'chip-warn',
};
const STATE_LABEL: Record<MonthlyState, string> = { pago: 'Pago', isento: 'Isento', pendente: 'Pendente' };

function MoneyField({ id, label, cents, onSave }: { id: string; label: string; cents: number; onSave: (c: number) => void }) {
  const [text, setText] = useState((cents / 100).toFixed(2).replace('.', ','));
  const [error, setError] = useState(false);
  const commit = () => {
    const v = parseMoney(text);
    if (v === null) return setError(true);
    setError(false);
    setText((v / 100).toFixed(2).replace('.', ','));
    if (v !== cents) {
      onSave(v);
      toast(`${label} atualizada para ${formatMoney(v)}.`);
    }
  };
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="label">{label}</span>
      <span className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">R$</span>
        <input
          id={id}
          className="input tnum !pl-10 font-semibold"
          inputMode="decimal"
          value={text}
          aria-invalid={error}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </span>
      {error && <span className="text-sm text-danger">Use só números, como 50 ou 50,00.</span>}
    </label>
  );
}

export function Finance() {
  const { players, finance, history, setFees, setMonthly, setGuestPaid } = useAppStore();
  const [month, setMonth] = useState(monthOf(todayIso()));
  const [filter, setFilter] = useState<Filter>('todos');
  const [query, setQuery] = useState('');
  const [pix, setPix] = useState(() => {
    try {
      return localStorage.getItem('aposentados:pix') ?? '';
    } catch {
      return '';
    }
  });

  const summary = monthSummary(players, finance.payments, history, month, finance.monthlyFee, finance.guestFee);
  const guests = guestsOfMonth(history, month);
  const rows = useMemo(() => {
    const q = nameKey(query);
    return players
      .map((p) => {
        const pay = monthlyPayment(finance.payments, p.id, month);
        return { p, pay, state: (pay?.status ?? 'pendente') as MonthlyState };
      })
      .filter((r) => filter === 'todos' || r.state === filter)
      .filter((r) => !q || nameKey(r.p.name).includes(q) || nameKey(r.p.nickname ?? '').includes(q))
      .sort((a, b) => {
        const order = { pendente: 0, pago: 1, isento: 2 };
        return order[a.state] - order[b.state] || a.p.name.localeCompare(b.p.name, 'pt-BR');
      });
  }, [players, finance.payments, month, filter, query]);

  const pendingNames = players.filter((p) => !monthlyPayment(finance.payments, p.id, month)).map(displayName);
  const message = chargeMessage(CLUB_NAME, month, finance.monthlyFee, pendingNames, pix);
  const pct = summary.total ? Math.round(((summary.paid + summary.exempt) / summary.total) * 100) : 0;

  const mark = (id: string, name: string, state: MonthlyState) => {
    setMonthly(id, month, state);
    toast(state === 'pendente' ? `${name}: pagamento desfeito.` : `${name}: ${state === 'pago' ? 'mensalidade paga' : 'isento'} em ${monthLabel(month, true)}.`, state === 'pendente' ? 'info' : 'success');
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Financeiro" subtitle="Mensalidades do elenco e diárias dos convidados.">
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
          <button className="btn btn-ghost btn-icon" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-36 text-center font-display text-lg font-bold uppercase">{monthLabel(month)}</span>
          <button className="btn btn-ghost btn-icon" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight size={18} />
          </button>
        </div>
      </PageHeader>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card flex flex-col gap-1 px-4 py-4">
          <span className="label">Arrecadado</span>
          <span className="tnum font-display text-4xl font-extrabold leading-none text-accent">{formatMoney(summary.collected)}</span>
          <span className="text-sm text-muted">mensalidades e diárias</span>
        </div>
        <div className="card flex flex-col gap-1 px-4 py-4">
          <span className="label">A receber</span>
          <span className={cn('tnum font-display text-4xl font-extrabold leading-none', summary.pendingAmount ? 'text-warn' : '')}>{formatMoney(summary.pendingAmount)}</span>
          <span className="text-sm text-muted">
            {summary.pending} mensalidade{summary.pending === 1 ? '' : 's'} · {summary.guestsPending} diária{summary.guestsPending === 1 ? '' : 's'}
          </span>
        </div>
        <div className="card col-span-2 flex flex-col justify-between gap-2 px-4 py-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="label">Mensalidades em dia</span>
            <span className="tnum font-display text-2xl font-extrabold">
              {summary.paid + summary.exempt}/{summary.total}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuenow={pct} aria-valuemax={100} aria-label="Mensalidades em dia">
            <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-sm text-muted">
            {summary.paid} pago{summary.paid === 1 ? '' : 's'} · {summary.exempt} isento{summary.exempt === 1 ? '' : 's'} · {summary.pending} pendente{summary.pending === 1 ? '' : 's'}
          </span>
        </div>
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-3">
        <MoneyField key={`m${finance.monthlyFee}`} id="fee-monthly" label="Mensalidade" cents={finance.monthlyFee} onSave={(v) => setFees({ monthlyFee: v })} />
        <MoneyField key={`g${finance.guestFee}`} id="fee-guest" label="Diária do convidado" cents={finance.guestFee} onSave={(v) => setFees({ guestFee: v })} />
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="label">Chave Pix para cobrança</span>
          <input
            id="fee-pix"
            className="input"
            placeholder="Opcional"
            value={pix}
            onChange={(e) => {
              setPix(e.target.value);
              try {
                localStorage.setItem('aposentados:pix', e.target.value);
              } catch {
                /* sem armazenamento */
              }
            }}
          />
        </label>
        {!finance.monthlyFee && <p className="text-sm text-warn sm:col-span-3">Defina o valor da mensalidade para o app calcular quanto falta receber.</p>}
      </section>

      {players.length === 0 ? (
        <EmptyState icon={<Wallet size={30} />} title="Sem jogadores no elenco" text="Cadastre os jogadores para controlar quem pagou a mensalidade.">
          <button className="btn btn-primary" onClick={() => navigate('jogadores')}>
            <UserPlus size={17} /> Cadastrar jogadores
          </button>
        </EmptyState>
      ) : (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <h2 className="mr-auto text-2xl font-bold uppercase">Mensalidades</h2>
            {pendingNames.length > 0 && (
              <>
                <button className="btn btn-sm" onClick={async () => toast((await copyText(message)) ? 'Cobrança copiada.' : 'Não foi possível copiar.', 'success')}>
                  <Copy size={15} /> Copiar cobrança
                </button>
                <a className="btn btn-sm" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                  <MessageCircle size={15} /> Cobrar no WhatsApp
                </a>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <div className="relative min-w-0 flex-1 basis-48">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input id="finance-search" type="search" className="input !h-9 !pl-9" placeholder="Pesquisar" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="flex gap-1 rounded-xl border border-line bg-bg p-1" role="tablist" aria-label="Filtrar">
              {(['todos', 'pendente', 'pago', 'isento'] as Filter[]).map((f) => (
                <button
                  key={f}
                  role="tab"
                  aria-selected={filter === f}
                  className={cn('rounded-lg px-2.5 py-1 text-sm font-semibold capitalize transition', filter === f ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink')}
                  onClick={() => setFilter(f)}
                >
                  {f === 'todos' ? 'Todos' : STATE_LABEL[f] + 's'}
                </button>
              ))}
            </div>
          </div>
          <ul>
            {rows.map(({ p, pay, state }) => (
              <li key={p.id} className={cn('flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0', state === 'pago' && 'bg-accent/[0.04]')}>
                <Avatar player={p} size={38} />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate font-semibold">{displayName(p)}</p>
                  <p className="text-xs text-muted">
                    {pay
                      ? `${pay.status === 'pago' ? `${formatMoney(pay.amount)} · ` : ''}${new Date(pay.at).toLocaleDateString('pt-BR')}${pay.by ? ` · ${adminName(pay.by)}` : ''}`
                      : finance.monthlyFee
                        ? `Deve ${formatMoney(finance.monthlyFee)}`
                        : 'Pendente'}
                  </p>
                </div>
                <span className={cn('chip', STATE_STYLE[state])}>{STATE_LABEL[state]}</span>
                <div className="flex gap-1.5">
                  {state === 'pendente' ? (
                    <>
                      <button className="btn btn-sm btn-primary" onClick={() => mark(p.id, displayName(p), 'pago')}>
                        <Check size={15} /> Pagou
                      </button>
                      <button className="btn btn-sm btn-ghost" onClick={() => mark(p.id, displayName(p), 'isento')} title="Não paga este mês (lesionado, viagem…)">
                        Isentar
                      </button>
                    </>
                  ) : (
                    <button className="btn btn-sm btn-ghost" onClick={() => mark(p.id, displayName(p), 'pendente')}>
                      <Undo2 size={15} /> Desfazer
                    </button>
                  )}
                </div>
              </li>
            ))}
            {rows.length === 0 && <li className="px-4 py-8 text-center text-muted">Ninguém nesta lista.</li>}
          </ul>
        </section>
      )}

      <section className="card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-2xl font-bold uppercase">Diárias dos convidados</h2>
          <p className="text-sm text-muted">Convidados que entraram nos times em {monthLabel(month)}.</p>
        </div>
        {guests.length === 0 ? (
          <p className="px-4 py-8 text-center text-muted">Nenhum convidado jogou neste mês. Convidados são adicionados em “Jogo do dia”.</p>
        ) : (
          <ul>
            {guests.map(({ recordId, date, matchName, guest }) => {
              const pay = guestPayment(finance.payments, recordId, guest.id);
              return (
                <li key={recordId + guest.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                  <Avatar player={guest} size={34} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate font-semibold">
                      {guest.name} <span className="chip ml-1 align-middle">Convidado</span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {formatDate(date)} · {matchName}
                      {pay && ` · ${formatMoney(pay.amount)} recebido por ${adminName(pay.by)}`}
                    </p>
                  </div>
                  {pay ? (
                    <>
                      <span className="chip chip-accent">Pago</span>
                      <button className="btn btn-sm btn-ghost" onClick={() => setGuestPaid(recordId, guest, false)}>
                        <Undo2 size={15} /> Desfazer
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="chip chip-warn">Pendente</span>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setGuestPaid(recordId, guest, true);
                          toast(`Diária de ${guest.name} recebida.`);
                        }}
                      >
                        <Check size={15} /> Pagou
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
