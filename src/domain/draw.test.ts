import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../lib/rng';
import { balanceSnapshot, describeImpact, teamStats } from './balance';
import { drawTeams, DrawError, isGK, precheck } from './draw';
import { movePlayer, swapPlayers } from './editing';
import { parseImportList } from './players';
import type { DrawConfig, Level, Player, PositionId } from './types';

const baseConfig: DrawConfig = {
  teamCount: 2,
  playersPerTeam: 6,
  teamNames: [],
  balanceGoalkeepers: true,
  balancePositions: false,
  balanceLevels: false,
  keepTogether: [],
  keepApart: [],
  allowReserves: true,
  includeReservesInDraw: true,
};

function makePlayers(n: number, opts: { gk?: number; levels?: Level[]; positions?: (PositionId | undefined)[] } = {}): Player[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Jogador ${i + 1}`,
    isGoalkeeper: i < (opts.gk ?? 0),
    level: opts.levels?.[i],
    position: opts.positions?.[i],
    createdAt: 0,
  }));
}

const gkPerTeam = (teams: string[][], players: Player[]) => {
  const byId = new Map(players.map((p) => [p.id, p]));
  return teams.map((t) => t.filter((id) => isGK(byId.get(id)!)).length).sort((a, b) => b - a);
};

const RUNS = 300;
const each = (fn: (seed: number) => void) => {
  for (let s = 1; s <= RUNS; s++) fn(s);
};

describe('sorteio de times', () => {
  it('Teste 1 — dois goleiros e dois times: um em cada', () => {
    const players = makePlayers(12, { gk: 2 });
    each((seed) => {
      const r = drawTeams({ players, config: baseConfig, rng: mulberry32(seed) });
      expect(r.teams.map((t) => t.length)).toEqual([6, 6]);
      expect(gkPerTeam(r.teams, players)).toEqual([1, 1]);
      expect(r.reserves).toHaveLength(0);
    });
  });

  it('Teste 2 — quatro goleiros e dois times: dois em cada', () => {
    const players = makePlayers(12, { gk: 4 });
    each((seed) => {
      const r = drawTeams({ players, config: baseConfig, rng: mulberry32(seed) });
      expect(gkPerTeam(r.teams, players)).toEqual([2, 2]);
    });
  });

  it('Teste 3 — três goleiros e dois times: 2 + 1', () => {
    const players = makePlayers(12, { gk: 3 });
    each((seed) => {
      const r = drawTeams({ players, config: baseConfig, rng: mulberry32(seed) });
      expect(gkPerTeam(r.teams, players)).toEqual([2, 1]);
    });
  });

  it('Teste 4 — sem posições cadastradas: sorteia normalmente', () => {
    const players = makePlayers(12);
    const r = drawTeams({ players, config: { ...baseConfig, balancePositions: true }, rng: mulberry32(7) });
    expect(r.teams.map((t) => t.length)).toEqual([6, 6]);
    expect(new Set(r.teams.flat()).size).toBe(12);
    expect(r.issues.some((i) => i.level === 'error')).toBe(false);
  });

  it('Teste 5 — somente um goleiro: sorteia e avisa', () => {
    const players = makePlayers(12, { gk: 1 });
    const r = drawTeams({ players, config: baseConfig, rng: mulberry32(3) });
    expect(r.teams.map((t) => t.length)).toEqual([6, 6]);
    expect(gkPerTeam(r.teams, players)).toEqual([1, 0]);
    const warn = r.issues.find((i) => i.code === 'gk-insufficient');
    expect(warn?.message).toMatch(/não há goleiros suficientes/);
  });

  it('Teste 6 — 13 jogadores, 2 times de 6: 12 distribuídos e 1 reserva', () => {
    const players = makePlayers(13, { gk: 2 });
    const benched = new Set<string>();
    each((seed) => {
      const r = drawTeams({ players, config: baseConfig, rng: mulberry32(seed) });
      expect(r.teams.map((t) => t.length)).toEqual([6, 6]);
      expect(r.reserves).toHaveLength(1);
      expect(new Set([...r.teams.flat(), ...r.reserves]).size).toBe(13);
      expect(gkPerTeam(r.teams, players)).toEqual([1, 1]);
      benched.add(r.reserves[0]);
    });
    expect(benched.size).toBeGreaterThan(5); // o reserva também é sorteado
  });

  it('Teste 7 — equilíbrio técnico: pontuações próximas e resultados variados', () => {
    const levels: Level[] = [5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1, 1];
    const players = makePlayers(12, { levels });
    const byId = new Map(players.map((p) => [p.id, p]));
    const seen = new Set<string>();
    let unbalancedDiff = 0;
    each((seed) => {
      const r = drawTeams({ players, config: { ...baseConfig, balanceLevels: true }, rng: mulberry32(seed) });
      const sums = r.teams.map((t) => teamStats(t, byId).levelSum);
      expect(Math.abs(sums[0] - sums[1])).toBeLessThanOrEqual(2);
      seen.add(r.teams.map((t) => t.slice().sort().join(',')).sort().join('|'));
      const free = drawTeams({ players, config: baseConfig, rng: mulberry32(seed) });
      const fs = free.teams.map((t) => teamStats(t, byId).levelSum);
      unbalancedDiff += Math.abs(fs[0] - fs[1]);
    });
    expect(seen.size).toBeGreaterThan(20);
    expect(unbalancedDiff / RUNS).toBeGreaterThan(2); // sem a opção, a diferença média é maior
  });

  it('Teste 8 — três times e três goleiros: um em cada', () => {
    const players = makePlayers(18, { gk: 3 });
    each((seed) => {
      const r = drawTeams({ players, config: { ...baseConfig, teamCount: 3 }, rng: mulberry32(seed) });
      expect(r.teams.map((t) => t.length)).toEqual([6, 6, 6]);
      expect(gkPerTeam(r.teams, players)).toEqual([1, 1, 1]);
    });
  });

  it('Teste 9 — goleiros nunca juntos em 2000 sorteios (inclusive com Math.random e outras opções ativas)', () => {
    const positions: PositionId[] = ['GOL', 'GOL', 'ZAG', 'ZAG', 'ZAG', 'ZAG', 'MC', 'MC', 'ATA', 'ATA', 'ATA', 'ATA'];
    const levels: Level[] = [5, 1, 5, 4, 3, 2, 5, 1, 4, 4, 2, 1];
    const players = makePlayers(12, { positions, levels });
    for (let i = 0; i < 2000; i++) {
      const config = { ...baseConfig, balanceLevels: i % 2 === 0, balancePositions: i % 3 === 0 };
      const r = drawTeams({ players, config, rng: i % 2 ? mulberry32(i) : undefined });
      expect(gkPerTeam(r.teams, players)).toEqual([1, 1]);
    }
  });

  it('Teste 10 — trocas manuais atualizam os dois times e as pontuações', () => {
    const levels: Level[] = [5, 5, 5, 5, 5, 5, 1, 1, 1, 1, 1, 1];
    const players = makePlayers(12, { levels });
    const byId = new Map(players.map((p) => [p.id, p]));
    const before = { teams: [players.slice(0, 6).map((p) => p.id), players.slice(6).map((p) => p.id)], reserves: [] as string[] };
    expect(before.teams.map((t) => teamStats(t, byId).levelSum)).toEqual([30, 6]);

    const after = swapPlayers(before, 'p1', 'p7');
    expect(after.teams[0]).toContain('p7');
    expect(after.teams[0]).not.toContain('p1');
    expect(after.teams[1]).toContain('p1');
    expect(after.teams.map((t) => t.length)).toEqual([6, 6]);
    expect(after.teams.map((t) => teamStats(t, byId).levelSum)).toEqual([26, 10]);
    expect(before.teams[0]).toContain('p1'); // imutável

    const moved = movePlayer(after, 'p2', 1);
    expect(moved.teams.map((t) => t.length)).toEqual([5, 7]);
    expect(moved.teams.map((t) => teamStats(t, byId).levelSum)).toEqual([21, 15]);

    const benched = movePlayer(moved, 'p3', 'bench');
    expect(benched.reserves).toEqual(['p3']);
    const back = swapPlayers(benched, 'p3', 'p8');
    expect(back.reserves).toEqual(['p8']);
    expect(back.teams[1]).toContain('p3');
  });
});

describe('regras avançadas', () => {
  it('equilibra posições quando ativado', () => {
    const positions: PositionId[] = ['ZAG', 'ZAG', 'ZAG', 'ZAG', 'ATA', 'ATA', 'ATA', 'ATA', 'MC', 'MC'];
    const players = makePlayers(12, { positions });
    const byId = new Map(players.map((p) => [p.id, p]));
    each((seed) => {
      const r = drawTeams({ players, config: { ...baseConfig, balancePositions: true }, rng: mulberry32(seed) });
      for (const t of r.teams) {
        const s = teamStats(t, byId);
        expect(s.positions.ZAG).toBe(2);
        expect(s.positions.ATA).toBe(2);
        expect(s.positions.MC).toBe(1);
      }
    });
  });

  it('respeita manter juntos e separar', () => {
    const players = makePlayers(12, { gk: 2 });
    const config: DrawConfig = {
      ...baseConfig,
      keepTogether: [{ id: 'a', playerIds: ['p3', 'p4', 'p5'] }],
      keepApart: [{ id: 'b', playerIds: ['p6', 'p7'] }],
    };
    each((seed) => {
      const r = drawTeams({ players, config, rng: mulberry32(seed) });
      const teamOf = (id: string) => r.teams.findIndex((t) => t.includes(id));
      expect(new Set(['p3', 'p4', 'p5'].map(teamOf)).size).toBe(1);
      expect(teamOf('p6')).not.toBe(teamOf('p7'));
      expect(gkPerTeam(r.teams, players)).toEqual([1, 1]);
      expect(r.issues.filter((i) => i.code.startsWith('rule-'))).toHaveLength(0);
    });
  });

  it('goleiros têm prioridade sobre "manter juntos" e o conflito é explicado', () => {
    const players = makePlayers(12, { gk: 2 });
    const config = { ...baseConfig, keepTogether: [{ id: 'a', playerIds: ['p1', 'p2'] }] };
    expect(precheck({ players, config }).some((i) => i.code === 'conflict-together-gk')).toBe(true);
    const r = drawTeams({ players, config, rng: mulberry32(1) });
    expect(gkPerTeam(r.teams, players)).toEqual([1, 1]);
    expect(r.issues.some((i) => i.code === 'rule-together')).toBe(true);
  });

  it('detecta regras contraditórias antes do sorteio', () => {
    const players = makePlayers(12);
    const config = {
      ...baseConfig,
      keepTogether: [{ id: 'a', playerIds: ['p1', 'p2'] }],
      keepApart: [{ id: 'b', playerIds: ['p1', 'p2'] }],
    };
    expect(precheck({ players, config }).some((i) => i.code === 'conflict-rules')).toBe(true);
  });

  it('mantém jogadores bloqueados no novo sorteio', () => {
    const players = makePlayers(14, { gk: 2 });
    each((seed) => {
      const r = drawTeams({ players, config: baseConfig, locks: { p1: 1, p5: 0, p6: 0, p9: 'bench' }, rng: mulberry32(seed) });
      expect(r.teams[1]).toContain('p1');
      expect(r.teams[0]).toEqual(expect.arrayContaining(['p5', 'p6']));
      expect(r.reserves).toContain('p9');
      expect(r.teams.map((t) => t.length)).toEqual([6, 6]);
      expect(r.reserves).toHaveLength(2);
      expect(gkPerTeam(r.teams, players)).toEqual([1, 1]);
    });
  });

  it('reservas marcados vão direto para o banco quando não entram no sorteio', () => {
    const players = makePlayers(14);
    const r = drawTeams({ players, config: baseConfig, forcedBench: ['p1', 'p2'], rng: mulberry32(5) });
    expect(r.reserves.sort()).toEqual(['p1', 'p2']);
    expect(r.teams.map((t) => t.length)).toEqual([6, 6]);
  });

  it('não deixa goleiro no banco enquanto um time fica sem goleiro', () => {
    const players = makePlayers(15, { gk: 2 });
    each((seed) => {
      const r = drawTeams({ players, config: baseConfig, rng: mulberry32(seed) });
      expect(r.reserves).toHaveLength(3);
      expect(gkPerTeam(r.teams, players)).toEqual([1, 1]);
    });
  });

  it('divide igualmente quando faltam jogadores e nunca deixa um time maior sem necessidade', () => {
    const players = makePlayers(11, { gk: 2 });
    each((seed) => {
      const r = drawTeams({ players, config: baseConfig, rng: mulberry32(seed) });
      expect(r.teams.map((t) => t.length).sort()).toEqual([5, 6]);
    });
    const four = drawTeams({ players: makePlayers(22, { gk: 4 }), config: { ...baseConfig, teamCount: 4, playersPerTeam: 5 }, rng: mulberry32(2) });
    expect(four.teams.map((t) => t.length)).toEqual([5, 5, 5, 5]);
    expect(four.reserves).toHaveLength(2);
  });

  it('sem reservas permitidos, distribui todos os jogadores', () => {
    const players = makePlayers(15);
    const r = drawTeams({ players, config: { ...baseConfig, allowReserves: false }, rng: mulberry32(4) });
    expect(r.reserves).toHaveLength(0);
    expect(r.teams.map((t) => t.length).sort()).toEqual([7, 8]);
  });

  it('recusa sorteio sem jogadores suficientes', () => {
    expect(() => drawTeams({ players: makePlayers(1), config: baseConfig })).toThrow(DrawError);
  });

  it('sinaliza quando uma troca manual piora o equilíbrio', () => {
    const players = makePlayers(4, { levels: [5, 1, 5, 1] });
    const byId = new Map(players.map((p) => [p.id, p]));
    const config = { ...baseConfig, balanceLevels: true };
    const before = balanceSnapshot([['p1', 'p2'], ['p3', 'p4']], byId);
    const after = balanceSnapshot([['p1', 'p3'], ['p2', 'p4']], byId);
    expect(describeImpact(before, after, config)).toMatch(/de 0 para 8/);
    expect(describeImpact(after, before, config)).toBeNull();
  });
});

describe('importação de lista', () => {
  it('lê listas numeradas, marcações de goleiro e remove duplicados', () => {
    const list = parseImportList('1. João (G)\n2 - Pedro\n• Carlos 🧤\nLucas - goleiro\njoão\n\nRafael, Bruno; André');
    expect(list.map((p) => p.name)).toEqual(['João', 'Pedro', 'Carlos', 'Lucas', 'Rafael', 'Bruno', 'André']);
    expect(list.filter((p) => p.isGoalkeeper).map((p) => p.name)).toEqual(['João', 'Carlos', 'Lucas']);
  });
});

import { autoLevelStatus, effectiveLevel, levelFromIndex, totalsOf, validateStat, hashPin } from './stats';
import type { StatEntry } from './types';

describe('estatísticas e nível automático', () => {
  const entry = (games: number, goals: number, assists: number, i = 0): StatEntry => ({
    id: `e${i}`,
    playerId: 'p1',
    date: '2026-11-11',
    games,
    goals,
    assists,
    createdAt: i,
    updatedAt: i,
  });
  const player: Player = { id: 'p1', name: 'Igor', isGoalkeeper: false, level: 2, createdAt: 0 };

  it('soma os lançamentos do exemplo e calcula as médias', () => {
    // Quarta 1: 1 jogo, 3 gols, 2 assistências. Quarta 2: 2 jogos, 2 gols, 3 assistências.
    const t = totalsOf([entry(1, 3, 2, 1), entry(2, 2, 3, 2)]);
    expect(t).toMatchObject({ entries: 2, games: 3, goals: 5, assists: 5 });
    expect(t.goalsPerGame).toBeCloseTo(5 / 3);
    expect(t.assistsPerGame).toBeCloseTo(5 / 3);
    expect(t.index).toBeCloseTo((5 + 0.75 * 5) / 3);
  });

  it('converte o índice em nível de 1 a 5', () => {
    expect([0, 0.29, 0.3, 0.69, 0.7, 1.19, 1.2, 1.99, 2, 4].map(levelFromIndex)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  it('só calcula o nível a partir de 3 jogos e mantém o nível anterior antes disso', () => {
    expect(autoLevelStatus(player, totalsOf([entry(1, 3, 2)]))).toEqual({ kind: 'warming-up', gamesLeft: 2 });
    expect(effectiveLevel(player, [entry(1, 3, 2)])).toBe(2);
    expect(effectiveLevel(player, [entry(1, 3, 2), entry(2, 2, 3)])).toBe(5);
  });

  it('o nível sobe com boas atuações e desce com atuações fracas', () => {
    const fraco = [entry(4, 1, 0)]; // índice 0,25
    expect(effectiveLevel(player, fraco)).toBe(1);
    expect(effectiveLevel(player, [...fraco, entry(2, 3, 2)])).toBe(3); // (4 + 1,5) ÷ 6 = 0,92
  });

  it('não calcula nível de goleiros nem de quem está no modo manual', () => {
    const muitos = [entry(5, 20, 10)];
    expect(effectiveLevel({ ...player, isGoalkeeper: true }, muitos)).toBe(2);
    expect(effectiveLevel({ ...player, levelMode: 'manual' }, muitos)).toBe(2);
  });

  it('valida os lançamentos', () => {
    expect(validateStat({ date: '2026-11-11', games: 1, goals: 3, assists: 2 })).toBeNull();
    expect(validateStat({ date: '2026-11-11', games: 0, goals: 0, assists: 0 })).toMatch(/1 jogo/);
    expect(validateStat({ date: '2026-11-11', games: 1, goals: -1, assists: 0 })).toMatch(/negativos/);
    expect(validateStat({ date: '', games: 1, goals: 0, assists: 0 })).toMatch(/data/);
  });

  it('o código de acesso não é guardado em texto e depende do jogador', () => {
    expect(hashPin('1234', 'p1')).not.toContain('1234');
    expect(hashPin('1234', 'p1')).not.toBe(hashPin('1234', 'p2'));
    expect(hashPin('1234', 'p1')).toBe(hashPin('1234', 'p1'));
  });
});

import { chargeMessage, formatMoney, guestsOfMonth, monthLabel, monthlyState, monthSummary, parseMoney, shiftMonth } from './finance';
import type { DrawRecord, Payment } from './types';

describe('financeiro', () => {
  const players = makePlayers(4);
  const pay = (playerId: string, status: 'pago' | 'isento', month = '2026-12', amount = 5000): Payment => ({
    id: `${playerId}-${month}`,
    kind: 'mensalidade',
    playerId,
    month,
    status,
    amount,
    at: 0,
    by: 'igor',
  });
  const record = (date: string, guests: string[]): DrawRecord =>
    ({
      id: `r-${date}`,
      match: { name: 'Quarta', date, time: '', location: '' },
      players: [...players, ...guests.map((g, i) => ({ id: `guest-${i}`, name: g, isGoalkeeper: false, isGuest: true, createdAt: 0 }))],
    }) as unknown as DrawRecord;

  it('conta pagos, isentos e pendentes do mês', () => {
    const payments = [pay('p1', 'pago'), pay('p2', 'isento'), pay('p3', 'pago', '2026-11')];
    expect(monthlyState(payments, 'p1', '2026-12')).toBe('pago');
    expect(monthlyState(payments, 'p3', '2026-12')).toBe('pendente');
    const s = monthSummary(players, payments, [], '2026-12', 5000, 1500);
    expect(s).toMatchObject({ total: 4, paid: 1, exempt: 1, pending: 2, collected: 5000, pendingAmount: 10000 });
  });

  it('cobra diária só dos convidados que jogaram no mês', () => {
    const history = [record('2026-12-02', ['Primo do João']), record('2026-11-25', ['Outro'])];
    const guests = guestsOfMonth(history, '2026-12');
    expect(guests.map((g) => g.guest.name)).toEqual(['Primo do João']);
    const paid: Payment = { id: 'd', kind: 'diaria', recordId: 'r-2026-12-02', guestId: 'guest-0', status: 'pago', amount: 1500, at: 0, by: 'vitor' };
    expect(monthSummary(players, [], history, '2026-12', 5000, 1500)).toMatchObject({ guestsPending: 1, pendingAmount: 4 * 5000 + 1500 });
    expect(monthSummary(players, [paid], history, '2026-12', 5000, 1500)).toMatchObject({ guestsPaid: 1, collected: 1500 });
  });

  it('formata e lê valores em reais', () => {
    expect(formatMoney(5000).replace(/\s/g, ' ')).toBe('R$ 50,00');
    expect(parseMoney('50')).toBe(5000);
    expect(parseMoney('R$ 1.234,56')).toBe(123456);
    expect(parseMoney('abc')).toBeNull();
  });

  it('navega entre os meses', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(monthLabel('2026-12')).toBe('dezembro de 2026');
    expect(monthLabel('2026-12', true)).toBe('dez/26');
  });

  it('monta a mensagem de cobrança', () => {
    const msg = chargeMessage('Aposentados do Arthur F.C', '2026-12', 5000, ['Pedro', 'Lucas'], 'chave@pix.com');
    expect(msg).toContain('Ainda não pagaram (2)');
    expect(msg).toContain('• Lucas');
    expect(msg).toContain('Pix: chave@pix.com');
  });
});
