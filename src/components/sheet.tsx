import { Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { displayName } from '../domain/draw';
import { formatDate } from '../domain/share';
import type { DrawRecord, Player } from '../domain/types';
import { useAppStore } from '../store/useAppStore';
import { Avatar, PlayerTags } from './players';
import { cn, Modal, toast } from './ui';

function Mini({ value, onChange, min, max, label, disabled }: { value: number; onChange: (v: number) => void; min: number; max: number; label: string; disabled?: boolean }) {
  return (
    <div className={cn('flex items-center gap-0.5', disabled && 'opacity-35')} role="group" aria-label={label}>
      <button type="button" className="btn btn-icon !h-8 !w-8" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label={`Menos ${label}`}>
        <Minus size={14} />
      </button>
      <span className="tnum w-7 text-center font-display text-xl font-bold" aria-live="polite">
        {value}
      </span>
      <button type="button" className="btn btn-icon !h-8 !w-8" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label={`Mais ${label}`}>
        <Plus size={14} />
      </button>
    </div>
  );
}

interface Row {
  player: Player;
  team: string;
  color: string;
  played: boolean;
  games: number;
  goals: number;
  assists: number;
}

/** Súmula do dia: lança jogos, gols e assistências de todos os jogadores do elenco de uma vez. */
export function MatchSheetModal({ record, onClose }: { record: DrawRecord; onClose: () => void }) {
  const { stats, players, saveMatchStats } = useAppStore();
  const existing = useMemo(() => stats.filter((e) => e.recordId === record.id), [stats, record.id]);
  const roster = new Set(players.map((p) => p.id));
  const byId = new Map(record.players.map((p) => [p.id, p]));

  const [rows, setRows] = useState<Row[]>(() => {
    const groups = [...record.teams.map((t) => ({ name: t.name, color: t.color, ids: t.playerIds, starter: true })), { name: 'Reservas', color: '#a8a290', ids: record.reserves, starter: false }];
    const out: Row[] = [];
    for (const g of groups)
      for (const id of g.ids) {
        const p = byId.get(id);
        if (!p || p.isGuest || !roster.has(id)) continue;
        const prev = existing.find((e) => e.playerId === id);
        out.push({
          player: p,
          team: g.name,
          color: g.color,
          played: prev ? true : existing.length ? false : g.starter,
          games: prev?.games ?? 1,
          goals: prev?.goals ?? 0,
          assists: prev?.assists ?? 0,
        });
      }
    return out;
  });
  const guests = record.players.filter((p) => p.isGuest).length;
  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const playing = rows.filter((r) => r.played);
  const totalGoals = playing.reduce((a, r) => a + r.goals, 0);

  const save = () => {
    const res = saveMatchStats(
      record.id,
      playing.map((r) => ({ playerId: r.player.id, games: r.games, goals: r.goals, assists: r.assists })),
    );
    if (!res.ok) return toast(res.error, 'error');
    toast(`Súmula salva: ${res.saved} jogador${res.saved === 1 ? '' : 'es'}.`);
    for (const c of res.changes.slice(0, 3)) toast(`${c.name}: nível ${c.change.from ?? '—'} → ${c.change.to}.`, (c.change.to ?? 0) > (c.change.from ?? 0) ? 'success' : 'info');
    onClose();
  };

  return (
    <Modal
      title="Súmula do jogo"
      wide
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-sm text-muted">
            {playing.length} jogaram · {totalGoals} gol{totalGoals === 1 ? '' : 's'}
          </span>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={save}>
            Salvar súmula
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          {record.match.name} · {formatDate(record.match.date)}. Marque quem jogou e ajuste jogos, gols e assistências.
          {existing.length > 0 && ' Esta súmula já foi lançada; salvar substitui os números anteriores.'}
          {guests > 0 && ` Convidados (${guests}) não entram nas estatísticas.`}
        </p>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2">
          <span className="text-sm font-semibold">Jogos de cada um:</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className="btn btn-sm !w-9 !px-0" onClick={() => setRows((r) => r.map((x) => ({ ...x, games: n })))}>
              {n}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="label border-b border-line text-left">
                <th className="py-2 pr-2 font-bold">Jogador</th>
                <th className="py-2 pr-2 text-center font-bold">Jogos</th>
                <th className="py-2 pr-2 text-center font-bold">Gols</th>
                <th className="py-2 text-center font-bold">Assist.</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.player.id} className={cn('border-b border-line/60 last:border-b-0', !r.played && 'opacity-60')}>
                  <td className="py-2 pr-2">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <input type="checkbox" className="h-5 w-5 flex-none accent-[var(--accent)]" checked={r.played} onChange={(e) => update(i, { played: e.target.checked })} aria-label={`${displayName(r.player)} jogou`} />
                      <span className="h-6 w-1.5 flex-none rounded-full" style={{ background: r.color }} title={r.team} />
                      <Avatar player={r.player} size={28} />
                      <span className="min-w-0 truncate font-semibold">{displayName(r.player)}</span>
                      <PlayerTags player={r.player} />
                    </label>
                  </td>
                  <td className="py-2 pr-2">
                    <div className="flex justify-center">
                      <Mini label="jogos" value={r.games} min={1} max={30} disabled={!r.played} onChange={(v) => update(i, { games: v })} />
                    </div>
                  </td>
                  <td className="py-2 pr-2">
                    <div className="flex justify-center">
                      <Mini label="gols" value={r.goals} min={0} max={99} disabled={!r.played} onChange={(v) => update(i, { goals: v })} />
                    </div>
                  </td>
                  <td className="py-2">
                    <div className="flex justify-center">
                      <Mini label="assistências" value={r.assists} min={0} max={99} disabled={!r.played} onChange={(v) => update(i, { assists: v })} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="py-6 text-center text-muted">Nenhum jogador do elenco nesta escalação.</p>}
      </div>
    </Modal>
  );
}
