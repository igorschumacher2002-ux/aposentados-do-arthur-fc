/** Financeiro: mensalidades do elenco e diárias de convidados. Funções puras. */
import type { DrawRecord, Payment, PaymentStatus, Player } from './types';

export type MonthlyState = PaymentStatus | 'pendente';

/** "2026-12-10" → "2026-12". */
export const monthOf = (date: string) => date.slice(0, 7);

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function monthLabel(month: string, short = false): string {
  const [y, m] = month.split('-').map(Number);
  const name = MONTHS[m - 1] ?? '';
  return short ? `${name.slice(0, 3)}/${String(y).slice(2)}` : `${name} de ${y}`;
}

/** Centavos → "R$ 50,00". */
export const formatMoney = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** "50", "50,5", "R$ 1.234,56" → centavos; null se inválido. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.');
  if (!clean) return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export function monthlyPayment(payments: Payment[], playerId: string, month: string): Payment | undefined {
  return payments.find((p) => p.kind === 'mensalidade' && p.playerId === playerId && p.month === month);
}

export function monthlyState(payments: Payment[], playerId: string, month: string): MonthlyState {
  return monthlyPayment(payments, playerId, month)?.status ?? 'pendente';
}

export interface MonthSummary {
  total: number;
  paid: number;
  exempt: number;
  pending: number;
  /** Centavos recebidos de mensalidades e diárias. */
  collected: number;
  /** Centavos que faltam receber (mensalidades pendentes + diárias pendentes). */
  pendingAmount: number;
  guestsPaid: number;
  guestsPending: number;
}

export interface GuestDay {
  recordId: string;
  date: string;
  matchName: string;
  guest: Player;
}

/** Convidados que jogaram no mês, um por dia de jogo. */
export function guestsOfMonth(history: DrawRecord[], month: string): GuestDay[] {
  const out: GuestDay[] = [];
  for (const r of history) {
    if (monthOf(r.match.date || '') !== month) continue;
    for (const g of r.players) if (g.isGuest) out.push({ recordId: r.id, date: r.match.date, matchName: r.match.name, guest: g });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.guest.name.localeCompare(b.guest.name, 'pt-BR'));
}

export function guestPayment(payments: Payment[], recordId: string, guestId: string): Payment | undefined {
  return payments.find((p) => p.kind === 'diaria' && p.recordId === recordId && p.guestId === guestId);
}

export function monthSummary(players: Player[], payments: Payment[], history: DrawRecord[], month: string, monthlyFee: number, guestFee: number): MonthSummary {
  const s: MonthSummary = { total: players.length, paid: 0, exempt: 0, pending: 0, collected: 0, pendingAmount: 0, guestsPaid: 0, guestsPending: 0 };
  for (const p of players) {
    const pay = monthlyPayment(payments, p.id, month);
    if (pay?.status === 'pago') {
      s.paid++;
      s.collected += pay.amount;
    } else if (pay?.status === 'isento') s.exempt++;
    else {
      s.pending++;
      s.pendingAmount += monthlyFee;
    }
  }
  for (const g of guestsOfMonth(history, month)) {
    const pay = guestPayment(payments, g.recordId, g.guest.id);
    if (pay?.status === 'pago') {
      s.guestsPaid++;
      s.collected += pay.amount;
    } else if (pay?.status !== 'isento') {
      s.guestsPending++;
      s.pendingAmount += guestFee;
    }
  }
  return s;
}

/** Mensagem de cobrança para o grupo do WhatsApp. */
export function chargeMessage(club: string, month: string, fee: number, pendingNames: string[], pix?: string): string {
  const lines = [`⚽ *${club}*`, `Mensalidade de ${monthLabel(month)}: ${formatMoney(fee)}`, '', `Ainda não pagaram (${pendingNames.length}):`, ...pendingNames.map((n) => `• ${n}`)];
  if (pix?.trim()) lines.push('', `Pix: ${pix.trim()}`);
  return lines.join('\n');
}
