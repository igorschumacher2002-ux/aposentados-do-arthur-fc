import type { Player } from './types';

export const normalizeName = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Chave para detectar duplicados: ignora maiúsculas, acentos e espaços extras. */
export const nameKey = (s: string) =>
  normalizeName(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export const findDuplicate = (players: Player[], name: string, exceptId?: string) =>
  players.find((p) => p.id !== exceptId && nameKey(p.name) === nameKey(name));

export interface ImportedName {
  name: string;
  isGoalkeeper: boolean;
}

const GK_MARK = /\s*(\((g|gol|goleiro)\)|\[(g|gol|goleiro)\]|[-–—:]\s*(goleiro|gol)\b|🧤)\s*/gi;

/**
 * Lê uma lista colada (uma pessoa por linha, ou separada por vírgula/ponto e vírgula).
 * Aceita listas numeradas do WhatsApp ("1. João", "2 - Pedro") e marcações de goleiro
 * como "João (G)", "João - goleiro" ou "João 🧤".
 */
export function parseImportList(text: string): ImportedName[] {
  const seen = new Set<string>();
  const out: ImportedName[] = [];
  for (const raw of text.split(/[\n;,]+/)) {
    let line = raw.replace(/^\s*(\d+\s*[.)\-–:º°]*\s*|[-•*·]\s*)/, '');
    const isGoalkeeper = GK_MARK.test(line);
    GK_MARK.lastIndex = 0;
    line = normalizeName(line.replace(GK_MARK, ' '));
    if (!line) continue;
    const key = nameKey(line);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: line.slice(0, 60), isGoalkeeper });
  }
  return out;
}

export function initials(name: string): string {
  const parts = normalizeName(name).split(' ').filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? '');
  return (first + last).toUpperCase();
}

export function hueOf(name: string): number {
  let h = 0;
  for (const ch of nameKey(name)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}
