import { ArrowDownToLine, Copy, Download, Hand, Lock, LockOpen, MessageCircle, Printer, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { teamStats } from '../domain/balance';
import { displayName, isGK } from '../domain/draw';
import type { Place } from '../domain/editing';
import { POSITION_BY_ID } from '../domain/positions';
import { formatDrawText, matchSubtitle } from '../domain/share';
import type { DrawRecord, Player } from '../domain/types';
import { copyText, downloadBlob, EMBED, slug } from '../lib/browser';
import { canvasToBlob, renderDrawImage } from '../lib/shareImage';
import { Avatar, GkBadge, LevelStars, PlayerTags } from './players';
import { BallIcon, cn, Modal, toast } from './ui';

/* ---------- Card de time / reservas ---------- */
export interface EditApi {
  selectedId: string | null;
  lockedIds: string[];
  onPick(id: string): void;
  onMoveHere(place: Place): void;
  onDropOn(dragId: string, target: { id?: string; place: Place }): void;
  onToggleLock(id: string): void;
}

export function LineupCard({
  title,
  color,
  ids,
  byId,
  place,
  edit,
  onCopy,
  footer,
  emptyText,
}: {
  title: string;
  color: string;
  ids: string[];
  byId: Map<string, Player>;
  place?: Place;
  edit?: EditApi;
  onCopy?: () => void;
  footer?: ReactNode;
  emptyText?: string;
}) {
  const [over, setOver] = useState(false);
  const stats = teamStats(ids, byId);
  const canDrop = !!edit && place !== undefined;
  const selectedHere = !!edit?.selectedId && ids.includes(edit.selectedId);
  const isBench = place === 'bench';

  return (
    <section
      className={cn('card flex flex-col overflow-hidden transition', over && 'ring-2 ring-accent')}
      style={{ borderColor: `color-mix(in srgb, ${color} 55%, var(--line))` }}
      onDragOver={canDrop ? (e) => (e.preventDefault(), setOver(true)) : undefined}
      onDragLeave={canDrop ? () => setOver(false) : undefined}
      onDrop={
        canDrop
          ? (e) => {
              e.preventDefault();
              setOver(false);
              const id = e.dataTransfer.getData('text/plain');
              if (id) edit!.onDropOn(id, { place: place! });
            }
          : undefined
      }
    >
      <header className="flex items-center gap-3 px-4 py-3" style={{ background: `color-mix(in srgb, ${color} ${isBench ? 14 : 26}%, var(--surface))` }}>
        <span className="h-9 w-2 flex-none rounded-full" style={{ background: color }} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[26px] font-extrabold uppercase">{title}</h3>
          <p className="text-sm text-muted">
            {stats.count} jogador{stats.count === 1 ? '' : 'es'}
            {stats.goalkeepers > 0 && ` · ${stats.goalkeepers} goleiro${stats.goalkeepers === 1 ? '' : 's'}${isBench ? ' reserva' : ''}`}
          </p>
        </div>
        {stats.rated > 0 && (
          <div className="flex-none text-right" title="Soma do nível técnico dos jogadores avaliados">
            <p className="tnum font-display text-3xl font-extrabold leading-none">{stats.levelSum}</p>
            <p className="label !text-[10px]">nível</p>
          </div>
        )}
        {onCopy && (
          <button className="btn btn-icon no-print" onClick={onCopy} aria-label={`Copiar escalação: ${title}`} title="Copiar escalação">
            <Copy size={15} />
          </button>
        )}
      </header>

      {edit?.selectedId && !selectedHere && place !== undefined && (
        <button className="no-print flex items-center justify-center gap-2 border-b border-line bg-accent/12 py-2 text-sm font-semibold text-accent" onClick={() => edit.onMoveHere(place)}>
          <ArrowDownToLine size={15} /> Mover para {isBench ? 'os reservas' : 'este time'}
        </button>
      )}

      <ol className="flex flex-1 flex-col">
        {ids.map((id, i) => {
          const p = byId.get(id);
          if (!p) return null;
          const selected = edit?.selectedId === id;
          const locked = edit?.lockedIds.includes(id);
          return (
            <li
              key={id}
              draggable={!!edit}
              onDragStart={edit ? (e) => (e.dataTransfer.setData('text/plain', id), (e.dataTransfer.effectAllowed = 'move')) : undefined}
              onDragOver={edit ? (e) => e.preventDefault() : undefined}
              onDrop={
                edit && place !== undefined
                  ? (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setOver(false);
                      const dragId = e.dataTransfer.getData('text/plain');
                      if (dragId && dragId !== id) edit.onDropOn(dragId, { id, place });
                    }
                  : undefined
              }
              className={cn(
                'anim-pop flex items-center gap-2.5 border-b border-line/70 px-3 py-2 last:border-b-0',
                edit && 'cursor-grab active:cursor-grabbing',
                selected && 'bg-accent/15',
                !selected && edit?.selectedId && 'hover:bg-accent/8',
              )}
              style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
            >
              <button
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                disabled={!edit}
                aria-pressed={edit ? selected : undefined}
                aria-label={edit ? `${displayName(p)} — ${selected ? 'selecionado' : edit.selectedId ? 'trocar com o selecionado' : 'selecionar para trocar'}` : undefined}
                onClick={() => edit?.onPick(id)}
              >
                <span className="tnum w-5 flex-none text-right font-display text-lg font-bold text-muted">{i + 1}</span>
                <Avatar player={p} size={34} ring={isGK(p) ? 'var(--gk)' : selected ? 'var(--accent)' : undefined} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{displayName(p)}</span>
                  {p.nickname && <span className="block truncate text-xs text-muted">{p.name}</span>}
                </span>
                <LevelStars level={p.level} size={11} />
                <PlayerTags player={p} />
              </button>
              {edit && (
                <button
                  className={cn('btn btn-icon no-print !h-8 !w-8', locked ? '!border-warn !bg-warn/20 !text-warn' : 'btn-ghost text-muted')}
                  onClick={() => edit.onToggleLock(id)}
                  aria-pressed={locked}
                  aria-label={`${locked ? 'Desbloquear' : 'Bloquear'} ${displayName(p)}`}
                  title={locked ? 'Bloqueado: fica onde está no próximo sorteio' : 'Bloquear no próximo sorteio'}
                >
                  {locked ? <Lock size={14} /> : <LockOpen size={14} />}
                </button>
              )}
            </li>
          );
        })}
        {ids.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">{emptyText ?? 'Nenhum jogador.'}</li>}
      </ol>
      {footer && <div className="no-print border-t border-line px-3 py-3">{footer}</div>}
    </section>
  );
}

/* ---------- Campo ---------- */
/** Há posições suficientes para desenhar o time em campo? */
export function canShowPitch(ids: string[], byId: Map<string, Player>): boolean {
  const players = ids.map((id) => byId.get(id)).filter((p): p is Player => !!p);
  const placed = players.filter((p) => p.position || isGK(p)).length;
  return players.length >= 3 && placed >= Math.max(3, Math.ceil(players.length * 0.6));
}

function Token({ p, color }: { p: Player; color: string }) {
  const gk = isGK(p);
  return (
    <div className="anim-pop flex w-[68px] flex-col items-center gap-1">
      <Avatar player={p} size={40} ring={gk ? 'var(--gk)' : color} />
      <span className="max-w-full truncate rounded-md bg-black/55 px-1.5 text-[11.5px] font-semibold leading-5 text-white">{displayName(p)}</span>
    </div>
  );
}

export function Pitch({ title, color, ids, byId }: { title: string; color: string; ids: string[]; byId: Map<string, Player> }) {
  const players = ids.map((id) => byId.get(id)).filter((p): p is Player => !!p);
  const lineOf = (p: Player) => (isGK(p) && (!p.position || p.position === 'GOL') ? 0 : p.position ? POSITION_BY_ID[p.position].line : -1);
  const lines: Player[][] = [[], [], [], [], [], []];
  const noPos: Player[] = [];
  for (const p of players) {
    const l = lineOf(p);
    if (l < 0) noPos.push(p);
    else lines[l].push(p);
  }
  // Laterais e pontas abertos, zagueiros e atacantes por dentro.
  const spreadWide = (row: Player[], wide: string) => {
    const w = row.filter((p) => p.position === wide);
    const c = row.filter((p) => p.position !== wide);
    const half = Math.ceil(w.length / 2);
    return [...w.slice(0, half), ...c, ...w.slice(half)];
  };
  lines[1] = spreadWide(lines[1], 'LAT');
  lines[5] = spreadWide(lines[5], 'PON');
  const rows = lines.filter((r) => r.length).reverse();

  return (
    <section className="card overflow-hidden" style={{ borderColor: `color-mix(in srgb, ${color} 55%, var(--line))` }}>
      <header className="flex items-center gap-3 px-4 py-3" style={{ background: `color-mix(in srgb, ${color} 26%, var(--surface))` }}>
        <span className="h-7 w-2 rounded-full" style={{ background: color }} />
        <h3 className="truncate text-2xl font-extrabold uppercase">{title}</h3>
      </header>
      <div className="p-3">
        <div className="pitch flex min-h-[380px] flex-col justify-around gap-2 px-1 py-4" role="img" aria-label={`Campo com a formação do ${title}`}>
          <div className="pointer-events-none absolute inset-2 rounded-md border-2 border-white/30" />
          <div className="pointer-events-none absolute left-1/2 top-2 h-16 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/30" />
          <div className="pointer-events-none absolute bottom-2 left-1/2 h-[18%] w-[52%] -translate-x-1/2 border-2 border-b-0 border-white/30" />
          <div className="pointer-events-none absolute bottom-2 left-1/2 h-[8%] w-[24%] -translate-x-1/2 border-2 border-b-0 border-white/30" />
          {rows.map((row, i) => (
            <div key={i} className="relative flex flex-wrap justify-around gap-y-2">
              {row.map((p) => (
                <Token key={p.id} p={p} color={color} />
              ))}
            </div>
          ))}
        </div>
        {noPos.length > 0 && (
          <p className="mt-3 text-sm text-muted">
            <span className="font-semibold text-ink">Sem posição definida:</span> {noPos.map(displayName).join(', ')}
          </p>
        )}
      </div>
    </section>
  );
}

/* ---------- Animação do sorteio ---------- */
/** Apenas revela o resultado já calculado pelo algoritmo, jogador por jogador. */
export function DrawAnimation({ record, onDone }: { record: DrawRecord; onDone: () => void }) {
  const byId = useMemo(() => new Map(record.players.map((p) => [p.id, p])), [record]);
  const order = useMemo(() => {
    const out: { id: string; team: number }[] = [];
    const max = Math.max(...record.teams.map((t) => t.playerIds.length));
    for (let k = 0; k < max; k++) record.teams.forEach((t, ti) => t.playerIds[k] && out.push({ id: t.playerIds[k], team: ti }));
    record.reserves.forEach((id) => out.push({ id, team: -1 }));
    return out;
  }, [record]);
  const [count, setCount] = useState(0);
  const [flick, setFlick] = useState<string | null>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const step = Math.max(110, Math.min(300, 4200 / order.length));
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const names = record.players.map(displayName);
    const shuffleUntil = Date.now() + 850;
    const tick = () => {
      if (Date.now() < shuffleUntil) {
        setFlick(names[Math.floor(Math.random() * names.length)]);
        timer = setTimeout(tick, 70);
        return;
      }
      setFlick(null);
      i++;
      setCount(i);
      timer = setTimeout(i >= order.length ? () => done.current() : tick, i >= order.length ? 650 : step);
    };
    timer = setTimeout(tick, 60);
    return () => clearTimeout(timer);
  }, [order, record]);

  const current = count > 0 ? order[count - 1] : null;
  const currentPlayer = current ? byId.get(current.id) : null;
  const currentTeam = current ? (current.team >= 0 ? record.teams[current.team] : { name: 'Reservas', color: 'var(--muted)' }) : null;
  const columns = [...record.teams.map((t, i) => ({ name: t.name, color: t.color, team: i })), ...(record.reserves.length ? [{ name: 'Reservas', color: 'var(--muted)', team: -1 }] : [])];

  return createPortal(
    <div className="no-print fixed inset-0 z-[60] flex flex-col bg-bg" role="dialog" aria-label="Sorteando os times" aria-live="off">
      <div className="grass-hero flex flex-none flex-col items-center gap-3 border-b border-line px-4 pb-6 pt-[calc(24px+env(safe-area-inset-top,0px))]">
        <p className="label flex items-center gap-2 !text-accent">
          <BallIcon size={16} className="anim-spin" /> {count >= order.length ? 'Times definidos' : 'Sorteando'} · {record.match.name}
        </p>
        <div className="flex h-[92px] flex-col items-center justify-center">
          {flick ? (
            <span className="font-display text-5xl font-extrabold uppercase text-muted">{flick}</span>
          ) : currentPlayer && currentTeam ? (
            <div key={count} className="anim-spot flex flex-col items-center">
              <span className="flex items-center gap-3 font-display text-5xl font-extrabold uppercase">
                <Avatar player={currentPlayer} size={46} ring={currentTeam.color} />
                {displayName(currentPlayer)}
                {isGK(currentPlayer) && <Hand size={28} className="text-gk" />}
              </span>
              <span className="mt-1 rounded-full px-3 py-0.5 font-display text-lg font-bold uppercase tracking-wide text-white" style={{ background: currentTeam.color }}>
                {currentTeam.name}
              </span>
            </div>
          ) : null}
        </div>
        <span className="tnum text-sm text-muted">
          {count} de {order.length}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className={cn('mx-auto grid max-w-5xl grid-cols-2 gap-3', columns.length === 3 ? 'md:grid-cols-3' : columns.length > 3 && 'lg:grid-cols-4')}>
          {columns.map((c) => (
            <div key={c.team} className="card overflow-hidden" style={{ borderColor: `color-mix(in srgb, ${c.color} 55%, var(--line))` }}>
              <div className="truncate px-3 py-2 font-display text-xl font-extrabold uppercase" style={{ background: `color-mix(in srgb, ${c.color} 26%, var(--surface))` }}>
                {c.name}
              </div>
              <ul className="flex min-h-12 flex-col gap-1 p-2">
                {order.slice(0, count).map((o, i) => {
                  const p = o.team === c.team ? byId.get(o.id) : null;
                  return p ? (
                    <li key={o.id} className={cn('anim-pop flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm font-semibold', i === count - 1 && 'anim-flash')}>
                      <Avatar player={p} size={24} ring={isGK(p) ? 'var(--gk)' : undefined} />
                      <span className="min-w-0 flex-1 truncate">{displayName(p)}</span>
                      {isGK(p) && <Hand size={14} className="flex-none text-gk" />}
                    </li>
                  ) : null;
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-none justify-center border-t border-line px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
        <button className="btn" onClick={() => done.current()} autoFocus>
          Pular animação
        </button>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Compartilhar ---------- */
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export function ShareModal({ record, onClose }: { record: DrawRecord; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const blobRef = useRef<Blob | null>(null);
  const text = useMemo(() => formatDrawText(record), [record]);
  const filename = `${slug(record.match.name)}.png`;

  useEffect(() => {
    let revoke: string | null = null;
    let alive = true;
    renderDrawImage(record)
      .then(canvasToBlob)
      .then((blob) => {
        if (!alive) return;
        blobRef.current = blob;
        revoke = URL.createObjectURL(blob);
        setUrl(revoke);
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [record]);

  const file = () => new File([blobRef.current!], filename, { type: 'image/png' });
  const canShareFile = !EMBED && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';

  const shareImage = async () => {
    try {
      const f = file();
      if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: record.match.name, text: matchSubtitle(record.match) });
      else toast('Este navegador não compartilha imagens. Use "Baixar imagem".', 'info');
    } catch {
      /* compartilhamento cancelado */
    }
  };

  return (
    <Modal
      title="Arte do sorteio"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={async () => toast((await copyText(text)) ? 'Resultado copiado.' : 'Não foi possível copiar.', 'success')}>
            <Copy size={16} /> Copiar texto
          </button>
          <a className="btn" href={whatsappUrl(text)} target="_blank" rel="noreferrer">
            <MessageCircle size={16} /> WhatsApp
          </a>
          {canShareFile && (
            <button className="btn" disabled={!url} onClick={shareImage}>
              <Share2 size={16} /> Compartilhar imagem
            </button>
          )}
          {!EMBED && (
            <button className="btn btn-primary" disabled={!url} onClick={() => blobRef.current && downloadBlob(blobRef.current, filename)}>
              <Download size={16} /> Baixar imagem
            </button>
          )}
        </>
      }
    >
      {error ? (
        <p className="py-8 text-center text-danger">Não foi possível gerar a imagem neste navegador. Use “Copiar texto”.</p>
      ) : url ? (
        <>
          <img src={url} alt={`Arte com os times de ${record.match.name}`} className="mx-auto w-full max-w-md rounded-2xl border border-line" />
          {EMBED && <p className="mt-3 text-center text-sm text-muted">Para salvar, segure o dedo sobre a imagem (ou clique com o botão direito) e escolha “Salvar imagem”.</p>}
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 py-16 text-muted">
          <BallIcon size={36} className="anim-spin text-accent" />
          Gerando a arte…
        </div>
      )}
    </Modal>
  );
}

export function PrintButton() {
  if (EMBED) return null;
  return (
    <button className="btn" onClick={() => window.print()}>
      <Printer size={16} /> Imprimir
    </button>
  );
}

export { GkBadge };
