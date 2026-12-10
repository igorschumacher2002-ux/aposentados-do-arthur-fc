import { useState, type FormEvent } from 'react';
import { LEVELS } from '../domain/positions';
import { LIMITS, type StatInput } from '../domain/stats';
import type { Player, StatEntry } from '../domain/types';
import { todayIso, useAppStore, type LevelChange } from '../store/useAppStore';
import { Field, Modal, Stepper, toast } from './ui';

export function announceLevel(change: LevelChange | undefined, own: boolean) {
  if (!change?.to) return;
  const label = LEVELS[change.to - 1].label;
  const who = own ? 'Seu nível' : 'O nível';
  if (!change.from || change.to > change.from) toast(`${who} subiu para ${change.to} — ${label}!`, 'success');
  else toast(`${who} caiu para ${change.to} — ${label}.`, 'info');
}

/** Lançar ou editar um dia de jogo. */
export function StatEntryModal({ player, entry, own, onClose }: { player: Player; entry?: StatEntry; own: boolean; onClose: () => void }) {
  const { addStat, updateStat } = useAppStore();
  const [form, setForm] = useState<StatInput>({
    date: entry?.date ?? todayIso(),
    games: entry?.games ?? 1,
    goals: entry?.goals ?? 0,
    assists: entry?.assists ?? 0,
  });
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<StatInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    setError(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const res = entry ? updateStat(entry.id, form) : addStat(player.id, form);
    if (!res.ok) return setError(res.error);
    toast(entry ? 'Lançamento atualizado.' : 'Jogo lançado.');
    announceLevel(res.level, own);
    onClose();
  };

  return (
    <Modal
      title={entry ? 'Editar lançamento' : 'Lançar jogo'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" type="submit" form="stat-form">
            {entry ? 'Salvar' : 'Lançar'}
          </button>
        </>
      }
    >
      <form id="stat-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <p className="text-muted">Registre o que {own ? 'você fez' : `${player.nickname || player.name} fez`} no dia. Se jogou várias partidas, some tudo em um lançamento.</p>
        <Field label="Data">
          <input id="stat-date" type="date" className="input" value={form.date} max={todayIso()} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ['games', 'Jogos', 1, LIMITS.games],
              ['goals', 'Gols', 0, LIMITS.goals],
              ['assists', 'Assistências', 0, LIMITS.assists],
            ] as const
          ).map(([key, label, min, max]) => (
            <div key={key} className="flex flex-col gap-1.5">
              <span className="label">{label}</span>
              <Stepper id={`stat-${key}`} label={label.toLowerCase()} value={form[key]} min={min} max={max} onChange={(v) => set({ [key]: v })} />
            </div>
          ))}
        </div>
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
