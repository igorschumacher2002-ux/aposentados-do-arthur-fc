import { displayName, isGK } from './draw';
import { CLUB_NAME } from './club';
import { POSITION_BY_ID } from './positions';
import type { DrawRecord, MatchInfo, Player, TeamResult } from './types';

export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function matchSubtitle(m: MatchInfo): string {
  const parts: string[] = [];
  if (m.date) parts.push(formatDate(m.date) + (m.time ? ` às ${m.time}` : ''));
  else if (m.time) parts.push(m.time);
  if (m.location) parts.push(m.location);
  return parts.join(' · ');
}

function playerLine(p: Player, i: number): string {
  const tags: string[] = [];
  if (isGK(p)) tags.push('🧤 Goleiro');
  if (p.isGuest) tags.push('convidado');
  else if (p.position) tags.push(POSITION_BY_ID[p.position].label);
  return `${i + 1}. ${displayName(p)}${tags.length ? ` — ${tags.join(', ')}` : ''}`;
}

const SQUARES = ['🔵', '🟠', '🔴', '🟣', '🟢', '🟡', '🟤', '⚪'];

export function formatTeamText(team: TeamResult, byId: Map<string, Player>, index = 0): string {
  const players = team.playerIds.map((id) => byId.get(id)).filter((p): p is Player => !!p);
  return [`${SQUARES[index % SQUARES.length]} *${team.name.toUpperCase()}* (${players.length})`, ...players.map(playerLine)].join('\n');
}

/** Texto pronto para colar no WhatsApp. */
export function formatDrawText(r: DrawRecord): string {
  const byId = new Map(r.players.map((p) => [p.id, p]));
  const blocks = [`⚽ *${CLUB_NAME}*\n*${r.match.name}*${matchSubtitle(r.match) ? `\n${matchSubtitle(r.match)}` : ''}`];
  r.teams.forEach((t, i) => blocks.push(formatTeamText(t, byId, i)));
  if (r.reserves.length) {
    const reserves = r.reserves.map((id) => byId.get(id)).filter((p): p is Player => !!p);
    blocks.push([`🪑 *RESERVAS* (${reserves.length})`, ...reserves.map(playerLine)].join('\n'));
  }
  if (r.reserveTeams?.length) {
    blocks.push('*Sorteio entre os reservas*');
    r.reserveTeams.forEach((t, i) => blocks.push(formatTeamText(t, byId, i + r.teams.length)));
  }
  blocks.push(`_${CLUB_NAME}_`);
  return blocks.join('\n\n');
}
