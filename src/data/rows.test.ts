import { describe, expect, it } from 'vitest';
import type { AppData, Player } from '../domain/types';
import { fromRows, mergeRemote, pendingChanges, stable, toRows, type RemoteRow } from './rows';

const player = (id: string, name: string, createdAt = 1): Player => ({ id, name, createdAt }) as Player;
const base = (players: Player[] = []): AppData => ({
  version: 1,
  players,
  stats: [],
  finance: { courtFee: 16000, gameCosts: { '2026-12-09': 18000 }, payments: [] },
  draft: { match: { name: '', date: '2026-12-10', time: '', location: '' }, participantIds: [], benchIds: [], guests: [], config: {} as AppData['draft']['config'] },
  history: [],
  currentId: null,
  settings: { theme: 'dark', animation: true, defaultTeamCount: 2, defaultPlayersPerTeam: 6, adminPins: { igor: 'h1' } },
});
const row = (chave: string, dados: unknown, rev: number, apagado = false): RemoteRow => ({ chave, dados, apagado, rev });

describe('sincronização por linhas', () => {
  it('ida e volta preserva os dados', () => {
    const d = base([player('a', 'Ana', 2), player('b', 'Bia', 1)]);
    const back = fromRows(toRows(d), base());
    expect(back.players.map((p) => p.id)).toEqual(['b', 'a']);
    expect(back.settings.adminPins).toEqual({ igor: 'h1' });
    expect(back.finance.courtFee).toBe(16000);
    expect(back.finance.gameCosts).toEqual({ '2026-12-09': 18000 });
  });

  it('JSON canônico não depende da ordem das chaves', () => {
    expect(stable({ b: 1, a: { d: 2, c: 3 } })).toBe(stable({ a: { c: 3, d: 2 }, b: 1 }));
  });

  it('mudança remota entra; mudança local pendente é mantida', () => {
    const synced = toRows(base([player('a', 'Ana'), player('b', 'Bia')]));
    const local = toRows(base([player('a', 'Ana editada'), player('b', 'Bia')]));
    const r = mergeRemote(local, synced, [row('player:a', player('a', 'Ana remota'), 1), row('player:b', player('b', 'Bia remota'), 2), row('player:c', player('c', 'Caio'), 3)]);
    const out = fromRows(r.local, base());
    expect(out.players.find((p) => p.id === 'a')!.name).toBe('Ana editada');
    expect(out.players.find((p) => p.id === 'b')!.name).toBe('Bia remota');
    expect(out.players.some((p) => p.id === 'c')).toBe(true);
    // a edição local ainda será enviada por cima da remota
    expect(pendingChanges(r.local, r.synced).map((c) => c.chave)).toEqual(['player:a']);
  });

  it('exclusão remota remove; exclusão local é enviada', () => {
    const synced = toRows(base([player('a', 'Ana'), player('b', 'Bia')]));
    const r = mergeRemote(synced, synced, [row('player:a', null, 9, true)]);
    expect(fromRows(r.local, base()).players.map((p) => p.id)).toEqual(['b']);
    const local = toRows(base([player('a', 'Ana')]));
    expect(pendingChanges(local, synced)).toContainEqual({ chave: 'player:b', json: null });
  });

  it('dois presidentes criando PIN ao mesmo tempo não se sobrescrevem', () => {
    const synced = toRows(base());
    const d = base();
    d.settings = { ...d.settings, adminPins: { igor: 'h1', vitor: 'h2' } };
    const local = toRows(d);
    const r = mergeRemote(local, synced, [row('pin:luiz', 'h3', 5)]);
    expect(fromRows(r.local, base()).settings.adminPins).toEqual({ igor: 'h1', vitor: 'h2', luiz: 'h3' });
    expect(pendingChanges(r.local, r.synced).map((c) => c.chave)).toEqual(['pin:vitor']);
  });

  it('linha repetida (já conhecida) não conta como mudança', () => {
    const synced = toRows(base([player('a', 'Ana')]));
    const r = mergeRemote(synced, synced, [row('player:a', player('a', 'Ana'), 3)]);
    expect(r.changed).toBe(false);
  });
});
