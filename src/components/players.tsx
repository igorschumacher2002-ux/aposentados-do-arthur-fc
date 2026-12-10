import { Camera, FileUp, Hand, Star, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { isGK } from '../domain/draw';
import { findDuplicate, hueOf, initials, parseImportList } from '../domain/players';
import { LEVELS, POSITION_BY_ID, POSITIONS } from '../domain/positions';
import type { Level, Player, PlayerInput, PositionId } from '../domain/types';
import { autoLevelStatus, MIN_GAMES_FOR_AUTO_LEVEL, totalsOf } from '../domain/stats';
import { fileToAvatar } from '../lib/browser';
import { useAppStore } from '../store/useAppStore';
import { cn, Field, Modal, toast } from './ui';

export function Avatar({ player, size = 36, ring }: { player: Pick<Player, 'name' | 'avatar'>; size?: number; ring?: string }) {
  const style = { width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined };
  if (player.avatar) return <img src={player.avatar} alt="" className="flex-none rounded-full object-cover" style={style} />;
  const hue = hueOf(player.name);
  return (
    <span
      aria-hidden="true"
      className="flex flex-none items-center justify-center rounded-full font-display font-bold"
      style={{ ...style, fontSize: size * 0.42, background: `hsl(${hue} 45% 28%)`, color: `hsl(${hue} 80% 88%)` }}
    >
      {initials(player.name)}
    </span>
  );
}

export function GkBadge({ short }: { short?: boolean }) {
  return (
    <span className="chip chip-gk" title="Goleiro">
      <Hand size={12} strokeWidth={2.6} />
      {short ? 'GOL' : 'Goleiro'}
    </span>
  );
}

export function LevelStars({ level, size = 12 }: { level?: Level; size?: number }) {
  if (!level) return null;
  return (
    <span className="inline-flex flex-none items-center gap-px" title={`Nível ${level} — ${LEVELS[level - 1].label}`} aria-label={`Nível ${level} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= level ? 'fill-warn text-warn' : 'text-line'} />
      ))}
    </span>
  );
}

/** Etiquetas de um jogador: goleiro ou posição. */
export function PlayerTags({ player }: { player: Player }) {
  const guest = player.isGuest ? (
    <span className="chip !bg-[color-mix(in_srgb,var(--ink)_12%,transparent)] !text-ink" title="Convidado: só nesta escalação">
      Conv.
    </span>
  ) : null;
  const tag = isGK(player) ? (
    <GkBadge short />
  ) : player.position ? (
    <span className="chip" title={POSITION_BY_ID[player.position].label}>
      {POSITION_BY_ID[player.position].short}
    </span>
  ) : null;
  if (!guest) return tag;
  return (
    <span className="inline-flex flex-none items-center gap-1">
      {guest}
      {tag}
    </span>
  );
}

/* ---------- Formulário de jogador ---------- */
export function PlayerFormModal({ player, onClose, onSaved }: { player?: Player; onClose: () => void; onSaved?: (p: Player) => void }) {
  const { addPlayer, updatePlayer, players, stats } = useAppStore();
  const [name, setName] = useState(player?.name ?? '');
  const [nickname, setNickname] = useState(player?.nickname ?? '');
  const [avatar, setAvatar] = useState(player?.avatar);
  const [position, setPosition] = useState<PositionId | ''>(player?.position ?? '');
  const [gk, setGk] = useState(player ? isGK(player) : false);
  const [level, setLevel] = useState<Level | undefined>(player?.level);
  const [levelMode, setLevelMode] = useState<'auto' | 'manual'>(player?.levelMode ?? 'auto');
  const totals = totalsOf(stats.filter((e) => e.playerId === player?.id));
  const status = autoLevelStatus({ levelMode, isGoalkeeper: gk, position: position || undefined }, totals);
  const computed = status.kind === 'auto' ? status.level : null;
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const duplicate = name.trim() && findDuplicate(players, name, player?.id);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input: PlayerInput = {
      name,
      nickname: nickname.trim() || undefined,
      avatar,
      position: position || undefined,
      isGoalkeeper: gk || position === 'GOL',
      level,
      levelMode,
    };
    const res = player ? updatePlayer(player.id, input) : addPlayer(input);
    if (!res.ok) return setError(res.error);
    toast(player ? 'Jogador atualizado.' : `${name.trim()} cadastrado.`);
    if (!player && 'player' in res) onSaved?.(res.player as Player);
    onClose();
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      setAvatar(await fileToAvatar(file));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <Modal
      title={player ? 'Editar jogador' : 'Novo jogador'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" type="submit" form="player-form">
            {player ? 'Salvar alterações' : 'Cadastrar jogador'}
          </button>
        </>
      }
    >
      <form id="player-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex items-center gap-4">
          <Avatar player={{ name: name || '?', avatar }} size={72} />
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} id="player-photo" type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
            <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              <Camera size={15} /> {avatar ? 'Trocar foto' : 'Adicionar foto'}
            </button>
            {avatar && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAvatar(undefined)}>
                <Trash2 size={15} /> Remover
              </button>
            )}
          </div>
        </div>

        <Field label="Nome" error={error ?? (duplicate ? `Já existe um jogador chamado "${duplicate.name}".` : null)}>
          <input
            id="player-name"
            className="input"
            value={name}
            maxLength={60}
            autoFocus
            aria-invalid={!!error || !!duplicate}
            placeholder="Ex.: João Silva"
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
        </Field>
        <Field label="Apelido" hint="opcional">
          <input id="player-nickname" className="input" value={nickname} maxLength={30} placeholder="Como aparece na escalação" onChange={(e) => setNickname(e.target.value)} />
        </Field>

        <label className={cn('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition', gk || position === 'GOL' ? 'border-gk bg-gk/10' : 'border-line')}>
          <input
            id="player-gk"
            type="checkbox"
            className="h-5 w-5 accent-[var(--gk)]"
            checked={gk || position === 'GOL'}
            disabled={position === 'GOL'}
            onChange={(e) => setGk(e.target.checked)}
          />
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-semibold">
              <Hand size={16} /> Este jogador é goleiro
            </span>
            <span className="block text-sm text-muted">Goleiros são sempre distribuídos entre os times.</span>
          </span>
        </label>

        <Field label="Posição" hint="opcional">
          <select
            id="player-position"
            className="input"
            value={position}
            onChange={(e) => {
              const v = e.target.value as PositionId | '';
              setPosition(v);
              if (v === 'GOL') setGk(true);
            }}
          >
            <option value="">Sem posição definida</option>
            {POSITIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="label">
            Nível técnico <span className="ml-1 font-sans text-xs font-normal normal-case tracking-normal opacity-80">opcional</span>
          </span>
          <label className="flex cursor-pointer items-start gap-2.5 py-1">
            <input id="player-level-auto" type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--accent)]" checked={levelMode === 'auto'} onChange={(e) => setLevelMode(e.target.checked ? 'auto' : 'manual')} />
            <span className="text-sm">
              <span className="font-semibold">Calcular o nível pelas estatísticas</span>
              <span className="block text-muted">
                {computed
                  ? `Nível calculado agora: ${computed}. Ele acompanha os gols e assistências lançados.`
                  : status.kind === 'goalkeeper'
                    ? 'Não vale para goleiros: defina o nível abaixo.'
                    : `Começa a valer depois de ${MIN_GAMES_FOR_AUTO_LEVEL} jogos lançados. Até lá, vale o nível escolhido abaixo.`}
              </span>
            </span>
          </label>
          <div className={cn('grid grid-cols-5 gap-1.5', computed && 'pointer-events-none opacity-50')} role="radiogroup" aria-label="Nível técnico" aria-disabled={!!computed}>
            {LEVELS.map((l) => (
              <button
                key={l.value}
                type="button"
                role="radio"
                aria-checked={(computed ?? level) === l.value}
                disabled={!!computed}
                onClick={() => setLevel(level === l.value ? undefined : l.value)}
                className={cn(
                  'flex flex-col items-center rounded-xl border px-1 py-2 transition',
                  (computed ?? level) === l.value ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:border-accent/60',
                )}
              >
                <span className="font-display text-2xl font-bold leading-none">{l.value}</span>
                <span className="mt-1 text-[11px] leading-tight">{l.label}</span>
              </button>
            ))}
          </div>
          <span className="text-sm text-muted">Usado apenas quando o equilíbrio por nível estiver ativado. Toque de novo para remover.</span>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Importar / cadastrar vários ---------- */
export function ImportModal({ onClose, selectForMatch }: { onClose: () => void; selectForMatch?: boolean }) {
  const { players, addPlayers } = useAppStore();
  const [text, setText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => parseImportList(text), [text]);
  const fresh = parsed.filter((p) => !findDuplicate(players, p.name));
  const dupes = parsed.length - fresh.length;

  const submit = () => {
    const { added, skipped } = addPlayers(parsed, selectForMatch);
    const parts = [`${added} jogador${added === 1 ? '' : 'es'} cadastrado${added === 1 ? '' : 's'}`];
    if (skipped) parts.push(`${skipped} já existia${skipped === 1 ? '' : 'm'}${selectForMatch ? ' e foram selecionados' : ''}`);
    toast(parts.join(' · ') + '.', added ? 'success' : 'info');
    onClose();
  };

  return (
    <Modal
      title="Adicionar vários jogadores"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={!parsed.length || (!fresh.length && !selectForMatch)} onClick={submit}>
            {fresh.length ? `Cadastrar ${fresh.length} jogador${fresh.length === 1 ? '' : 'es'}` : selectForMatch && parsed.length ? 'Selecionar jogadores' : 'Cadastrar'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-muted">
          Cole a lista com um nome por linha (ou separados por vírgula). Listas numeradas do WhatsApp funcionam. Para marcar goleiros, escreva{' '}
          <strong className="text-ink">(G)</strong> depois do nome.
        </p>
        <textarea
          id="import-list"
          className="input min-h-44 font-mono text-sm"
          value={text}
          autoFocus
          placeholder={'1. João (G)\n2. Pedro\n3. Carlos\n4. Lucas (G)'}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            id="import-file"
            type="file"
            accept=".txt,.csv,text/plain,text/csv"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setText(await f.text());
              e.target.value = '';
            }}
          />
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <FileUp size={15} /> Abrir arquivo .txt ou .csv
          </button>
          {parsed.length > 0 && (
            <span className="text-sm text-muted">
              {parsed.length} nome{parsed.length === 1 ? '' : 's'} · {fresh.length} novo{fresh.length === 1 ? '' : 's'}
              {dupes > 0 && ` · ${dupes} já cadastrado${dupes === 1 ? '' : 's'}`}
            </span>
          )}
        </div>
        {parsed.length > 0 && (
          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-line bg-bg p-3">
            {parsed.map((p) => {
              const dup = !!findDuplicate(players, p.name);
              return (
                <span key={p.name} className={cn('chip !h-7 !font-sans !text-[13px] !normal-case !tracking-normal', dup && 'line-through opacity-50')}>
                  {p.isGoalkeeper && <Hand size={12} className="text-gk" />}
                  {p.name}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
