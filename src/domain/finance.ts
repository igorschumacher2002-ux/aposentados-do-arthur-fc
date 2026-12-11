/**
 * Financeiro por jogo: o valor da quadra é dividido entre todos que foram
 * naquele jogo (elenco e convidados). Funções puras.
 */
import { displayName } from './draw';
import type { DrawRecord, Finance, Payment } from './types';

/** Valor padrão da quadra, em centavos. */
export const DEFAULT_COURT_FEE = 16000;

/** "2026-12-10" → "2026-12". */
export const monthOf = (date: string) => date.slice(0, 7);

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

/** Parte de cada um, arredondada para cima no centavo (a quadra sempre fecha). */
export const shareOf = (cost: number, people: number) => (people > 0 ? Math.ceil(cost / people) : 0);

export interface Attendee {
  id: string;
  name: string;
  isGuest: boolean;
}

export interface GameDay {
  date: string;
  recordId: string;
  matchName: string;
  attendees: Attendee[];
  /** Valor da quadra neste jogo (centavos). */
  cost: number;
  /** Valor por jogador (centavos). */
  share: number;
  /** O valor foi mudado só para este jogo. */
  customCost: boolean;
}

/**
 * Um jogo por data: vale o sorteio mais recente daquele dia (sortear de novo
 * no mesmo dia não cria uma cobrança a mais). Mais recentes primeiro.
 */
export function gameDays(history: DrawRecord[], finance: Pick<Finance, 'courtFee' | 'gameCosts'>): GameDay[] {
  const byDate = new Map<string, DrawRecord>();
  for (const r of history) {
    const date = r.match?.date;
    if (!date) continue;
    const prev = byDate.get(date);
    if (!prev || r.createdAt > prev.createdAt) byDate.set(date, r);
  }
  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, r]) => {
      const custom = finance.gameCosts?.[date];
      const cost = Number.isFinite(custom) ? (custom as number) : finance.courtFee;
      const attendees = r.players
        .map((p) => ({ id: p.id, name: displayName(p), isGuest: !!p.isGuest }))
        .sort((a, b) => Number(a.isGuest) - Number(b.isGuest) || a.name.localeCompare(b.name, 'pt-BR'));
      return { date, recordId: r.id, matchName: r.match.name, attendees, cost, share: shareOf(cost, attendees.length), customCost: Number.isFinite(custom) };
    });
}

export function gamePayment(payments: Payment[], date: string, personId: string): Payment | undefined {
  return payments.find((p) => p.kind === 'jogo' && p.date === date && p.personId === personId);
}

export interface GameSummary {
  paid: number;
  pending: number;
  collected: number;
  pendingAmount: number;
}

export function gameSummary(day: GameDay, payments: Payment[]): GameSummary {
  const s: GameSummary = { paid: 0, pending: 0, collected: 0, pendingAmount: 0 };
  for (const a of day.attendees) {
    const pay = gamePayment(payments, day.date, a.id);
    if (pay) {
      s.paid++;
      s.collected += pay.amount;
    } else {
      s.pending++;
      s.pendingAmount += day.share;
    }
  }
  return s;
}

export interface Debt {
  id: string;
  name: string;
  isGuest: boolean;
  dates: string[];
  amount: number;
}

/** Quem deve, somando todos os jogos em aberto. Maior dívida primeiro. */
export function debts(days: GameDay[], payments: Payment[]): Debt[] {
  const map = new Map<string, Debt>();
  for (const d of days) {
    for (const a of d.attendees) {
      if (gamePayment(payments, d.date, a.id)) continue;
      const cur = map.get(a.id) ?? { id: a.id, name: a.name, isGuest: a.isGuest, dates: [], amount: 0 };
      cur.dates.push(d.date);
      cur.amount += d.share;
      map.set(a.id, cur);
    }
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pt-BR'));
}

/** Quanto um jogador do elenco deve (centavos) e em quantos jogos. */
export function debtOf(playerId: string, days: GameDay[], payments: Payment[]): { amount: number; games: number } {
  let amount = 0;
  let games = 0;
  for (const d of days) {
    if (!d.attendees.some((a) => a.id === playerId) || gamePayment(payments, d.date, playerId)) continue;
    amount += d.share;
    games++;
  }
  return { amount, games };
}

/** Total recebido em jogos de um mês. */
export function collectedInMonth(payments: Payment[], month: string): number {
  return payments.filter((p) => p.kind === 'jogo' && p.date && monthOf(p.date) === month).reduce((s, p) => s + p.amount, 0);
}

/** Mensagem de cobrança de um jogo para o grupo do WhatsApp. */
export function chargeMessage(club: string, day: GameDay, dateLabel: string, pendingNames: string[], pix?: string): string {
  const lines = [
    `⚽ *${club}*`,
    `Jogo de ${dateLabel}`,
    `Quadra: ${formatMoney(day.cost)} ÷ ${day.attendees.length} jogadores = *${formatMoney(day.share)} cada*`,
    '',
    `Ainda não pagaram (${pendingNames.length}):`,
    ...pendingNames.map((n) => `• ${n}`),
  ];
  if (pix?.trim()) lines.push('', `Pix: ${pix.trim()}`);
  return lines.join('\n');
}
