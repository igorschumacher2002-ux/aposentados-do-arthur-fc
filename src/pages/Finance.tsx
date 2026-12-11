import { CalendarPlus, Check, CheckCheck, Copy, MessageCircle, RotateCcw, Undo2, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/players';
import { cn, confirm, EmptyState, PageHeader, toast } from '../components/ui';
import { adminName, CLUB_NAME } from '../domain/club';
import { chargeMessage, collectedInMonth, debts, formatMoney, gameDays, gamePayment, gameSummary, monthLabel, monthOf, parseMoney, type Attendee, type GameDay } from '../domain/finance';
import { formatDate } from '../domain/share';
import { copyText } from '../lib/browser';
import { navigate } from '../lib/router';
import { todayIso, useAppStore } from '../store/useAppStore';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const weekday = (iso: string) => WEEKDAYS[new Date(`${iso}T12:00:00`).getDay()] ?? '';
const shortDate = (iso: string) => formatDate(iso).slice(0, 5);

function MoneyField({ id, label, cents, onSave, hint }: { id: string; label: string; cents: number; onSave: (c: number) => void; hint?: string }) {
  const [text, setText] = useState((cents / 100).toFixed(2).replace('.', ','));
  const [error, setError] = useState(false);
  useEffect(() => setText((cents / 100).toFixed(2).replace('.', ',')), [cents]);
  const commit = () => {
    const v = parseMoney(text);
    if (v === null) return setError(true);
    setError(false);
    setText((v / 100).toFixed(2).replace('.', ','));
    if (v !== cents) onSave(v);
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
      {error ? <span className="text-sm text-danger">Use só números, como 160 ou 160,00.</span> : hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string | number; sub: string; tone?: 'accent' | 'warn' }) {
  return (
    <div className="card flex min-w-0 flex-col gap-1 px-4 py-4">
      <span className="label">{label}</span>
      <span className={cn('tnum truncate font-display text-[32px] font-extrabold leading-none sm:text-4xl', tone === 'accent' && 'text-accent', tone === 'warn' && 'text-warn')}>{value}</span>
      <span className="text-sm text-muted">{sub}</span>
    </div>
  );
}

function GameCard({ day, pix }: { day: GameDay; pix: string }) {
  const { finance, setGameCost, setGamePaid } = useAppStore();
  const summary = gameSummary(day, finance.payments);
  const pending = day.attendees.filter((a) => !gamePayment(finance.payments, day.date, a.id));
  const label = `${weekday(day.date).toLowerCase()}, ${formatDate(day.date)}`;
  const message = chargeMessage(CLUB_NAME, day, label, pending.map((a) => a.name), pix);
  const pct = day.attendees.length ? Math.round((summary.paid / day.attendees.length) * 100) : 0;
  const rows = [...day.attendees].sort((a, b) => Number(!!gamePayment(finance.payments, day.date, a.id)) - Number(!!gamePayment(finance.payments, day.date, b.id)));

  const mark = (people: Attendee[], paid: boolean) => {
    setGamePaid(day.date, people, paid);
    if (people.length === 1) toast(paid ? `${people[0].name} pagou ${formatMoney(day.share)}.` : `Pagamento de ${people[0].name} desfeito.`, paid ? 'success' : 'info');
    else toast(`${people.length} pagamentos marcados.`);
  };

  return (
    <section className="card overflow-hidden" aria-label={`Jogo de ${label}`}>
      <div className="grid gap-4 border-b border-line p-4 sm:grid-cols-[1fr_auto] sm:p-5">
        <div className="min-w-0">
          <p className="label">
            {weekday(day.date)} · {formatDate(day.date)}
          </p>
          <h2 className="truncate text-2xl font-bold uppercase">{day.matchName || 'Jogo do dia'}</h2>
          <p className="text-sm text-muted">
            {day.attendees.length} jogador{day.attendees.length === 1 ? '' : 'es'} · {summary.paid} pago{summary.paid === 1 ? '' : 's'} · {summary.pending} pendente{summary.pending === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-accent/10 px-4 py-3 sm:flex-col sm:items-end sm:gap-0 sm:text-right">
          <span className="tnum font-display text-4xl font-extrabold leading-none text-accent">{formatMoney(day.share)}</span>
          <span className="text-sm text-muted">
            por jogador
            <span className="block tnum">
              {formatMoney(day.cost)} ÷ {day.attendees.length}
            </span>
          </span>
        </div>
      </div>

      <div className="grid gap-4 border-b border-line p-4 sm:grid-cols-2 sm:p-5">
        <div className="flex flex-col gap-2">
          <MoneyField
            id={`cost-${day.date}`}
            label="Quadra neste jogo"
            cents={day.cost}
            hint={day.customCost ? 'Valor mudado só neste jogo.' : 'Valor padrão. Mude se este jogo custou diferente.'}
            onSave={(v) => {
              setGameCost(day.date, v === finance.courtFee ? null : v);
              toast(`Quadra de ${shortDate(day.date)}: ${formatMoney(v)}.`);
            }}
          />
          {day.customCost && (
            <button className="btn btn-sm btn-ghost self-start" onClick={() => setGameCost(day.date, null)}>
              <RotateCcw size={14} /> Voltar ao padrão ({formatMoney(finance.courtFee)})
            </button>
          )}
        </div>
        <div className="flex flex-col justify-between gap-3">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="font-semibold">Recebido</span>
              <span className="tnum">
                <strong className="text-accent">{formatMoney(summary.collected)}</strong> de {formatMoney(day.share * day.attendees.length)}
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuenow={pct} aria-valuemax={100} aria-label="Pagamentos do jogo">
              <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
          {pending.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-sm" onClick={async () => toast((await copyText(message)) ? 'Cobrança copiada.' : 'Não foi possível copiar.', 'success')}>
                <Copy size={15} /> Copiar cobrança
              </button>
              <a className="btn btn-sm" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                <MessageCircle size={15} /> WhatsApp
              </a>
              <button
                className="btn btn-sm btn-ghost"
                onClick={async () => {
                  if (await confirm({ title: 'Todos pagaram?', message: `Marca os ${pending.length} pendentes deste jogo como pagos.`, confirmLabel: 'Marcar todos' })) mark(pending, true);
                }}
              >
                <CheckCheck size={15} /> Todos pagaram
              </button>
            </div>
          )}
        </div>
      </div>

      <ul>
        {rows.map((a) => {
          const pay = gamePayment(finance.payments, day.date, a.id);
          return (
            <li key={a.id} className={cn('flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0', pay && 'bg-accent/[0.04]')}>
              <Avatar player={{ name: a.name }} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {a.name} {a.isGuest && <span className="chip ml-1 align-middle">Convidado</span>}
                </p>
                <p className="truncate text-xs text-muted">
                  {pay ? `${formatMoney(pay.amount)} · ${new Date(pay.at).toLocaleDateString('pt-BR')}${pay.by ? ` · ${adminName(pay.by)}` : ''}` : `Deve ${formatMoney(day.share)}`}
                </p>
              </div>
              {pay ? (
                <button className="btn btn-sm btn-ghost" onClick={() => mark([a], false)} aria-label={`Desfazer pagamento de ${a.name}`}>
                  <span className="chip chip-accent">Pago</span>
                  <Undo2 size={15} />
                </button>
              ) : (
                <button className="btn btn-sm btn-primary" onClick={() => mark([a], true)}>
                  <Check size={15} /> Pagou
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Finance() {
  const { finance, history, setCourtFee, setGamePaid } = useAppStore();
  const days = useMemo(() => gameDays(history, finance), [history, finance]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pix, setPix] = useState(() => {
    try {
      return localStorage.getItem('aposentados:pix') ?? '';
    } catch {
      return '';
    }
  });

  const day = days.find((d) => d.date === selected) ?? days[0];
  const owing = useMemo(() => debts(days, finance.payments), [days, finance.payments]);
  const month = monthOf(todayIso());
  const toReceive = owing.reduce((s, d) => s + d.amount, 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Financeiro" subtitle="O valor da quadra é dividido entre todos que foram em cada jogo." />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={`Recebido ${monthLabel(month, true)}`} value={formatMoney(collectedInMonth(finance.payments, month))} sub="jogos deste mês" tone="accent" />
        <Tile label="A receber" value={formatMoney(toReceive)} sub="somando todos os jogos" tone={toReceive ? 'warn' : undefined} />
        <Tile label="Devendo" value={owing.length} sub={owing.length === 1 ? 'pessoa' : 'pessoas'} />
        <Tile label="Último jogo" value={days[0] ? formatMoney(days[0].share) : '—'} sub={days[0] ? `por jogador · ${shortDate(days[0].date)}` : 'nenhum jogo ainda'} />
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <MoneyField
          id="court-fee"
          label="Valor da quadra (padrão)"
          cents={finance.courtFee}
          hint="Usado em todo jogo, a não ser que você mude no próprio jogo."
          onSave={(v) => {
            setCourtFee(v);
            toast(`Quadra: ${formatMoney(v)} por jogo.`);
          }}
        />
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
          <span className="text-xs text-muted">Vai no fim da mensagem de cobrança.</span>
        </label>
      </section>

      {!day ? (
        <EmptyState icon={<Wallet size={30} />} title="Nenhum jogo ainda" text="Cada jogo aparece aqui depois que os times são sorteados em Jogo do dia. Aí é só marcar quem pagou.">
          <button className="btn btn-primary" onClick={() => navigate('partida')}>
            <CalendarPlus size={17} /> Jogo do dia
          </button>
        </EmptyState>
      ) : (
        <>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Jogos">
            {days.map((d) => {
              const s = gameSummary(d, finance.payments);
              const active = d.date === day.date;
              return (
                <button
                  key={d.date}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelected(d.date)}
                  className={cn(
                    'flex flex-none flex-col items-start rounded-2xl border px-3.5 py-2 text-left transition',
                    active ? 'border-accent bg-accent/15' : 'border-line bg-surface hover:border-accent/60',
                  )}
                >
                  <span className={cn('font-display text-lg font-bold uppercase leading-tight', active && 'text-accent')}>{shortDate(d.date)}</span>
                  <span className={cn('tnum text-xs font-semibold', s.pending ? 'text-warn' : 'text-accent')}>{s.pending ? `${s.paid}/${d.attendees.length} pagos` : 'Tudo pago'}</span>
                </button>
              );
            })}
          </div>
          <GameCard key={day.date} day={day} pix={pix} />
        </>
      )}

      {owing.length > 0 && (
        <section className="card overflow-hidden">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-2xl font-bold uppercase">Quem está devendo</h2>
            <p className="text-sm text-muted">Somando todos os jogos em aberto.</p>
          </div>
          <ul>
            {owing.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                <Avatar player={{ name: d.name }} size={36} />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate font-semibold">
                    {d.name} {d.isGuest && <span className="chip ml-1 align-middle">Convidado</span>}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {d.dates.length} jogo{d.dates.length === 1 ? '' : 's'}: {d.dates.map(shortDate).join(', ')}
                  </p>
                </div>
                <span className="tnum font-display text-xl font-extrabold text-warn">{formatMoney(d.amount)}</span>
                <button
                  className="btn btn-sm"
                  onClick={async () => {
                    if (!(await confirm({ title: `${d.name} quitou?`, message: `Marca ${d.dates.length} jogo${d.dates.length === 1 ? '' : 's'} como pago${d.dates.length === 1 ? '' : 's'} (${formatMoney(d.amount)}).`, confirmLabel: 'Quitar' })))
                      return;
                    for (const date of d.dates) setGamePaid(date, [{ id: d.id, name: d.name, isGuest: d.isGuest }], true);
                    toast(`${d.name} quitou ${formatMoney(d.amount)}.`);
                  }}
                >
                  <CheckCheck size={15} /> Quitar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
