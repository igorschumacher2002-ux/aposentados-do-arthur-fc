import { CalendarPlus, History, Home, LogOut, Settings, Shuffle, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { adminName, CLUB_NAME } from '../domain/club';
import { navigate, type Route } from '../lib/router';
import { useAppStore } from '../store/useAppStore';
import { cn } from './ui';

const NAV: { route: Route; label: string; short: string; icon: LucideIcon; mobile: boolean }[] = [
  { route: 'inicio', label: 'Início', short: 'Início', icon: Home, mobile: true },
  { route: 'jogadores', label: 'Jogadores', short: 'Jogadores', icon: Users, mobile: true },
  { route: 'partida', label: 'Jogo do dia', short: 'Jogo', icon: CalendarPlus, mobile: true },
  { route: 'sorteio', label: 'Times', short: 'Times', icon: Shuffle, mobile: true },
  { route: 'financeiro', label: 'Financeiro', short: 'Caixa', icon: Wallet, mobile: true },
  { route: 'historico', label: 'Histórico', short: 'Histórico', icon: History, mobile: false },
  { route: 'ajustes', label: 'Configurações', short: 'Ajustes', icon: Settings, mobile: true },
];

/** Escudo do clube. */
export function Crest({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.12} viewBox="0 0 40 45" aria-hidden="true" className="flex-none">
      <path d="M20 1.5 37.5 7v15.5c0 10.2-7.3 17.6-17.5 21-10.2-3.4-17.5-10.8-17.5-21V7z" fill="var(--accent)" />
      <path d="M20 5.2 34 9.6v12.9c0 8.2-5.7 14.3-14 17.4-8.3-3.1-14-9.2-14-17.4V9.6z" fill="none" stroke="var(--accent-ink)" strokeOpacity=".35" strokeWidth="1.2" />
      <text x="20" y="26" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', Arial, sans-serif" fontWeight="800" fontSize="15" fill="var(--accent-ink)" letterSpacing=".5">
        AA
      </text>
      <text x="20" y="34.5" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', Arial, sans-serif" fontWeight="700" fontSize="6.5" fill="var(--accent-ink)" letterSpacing="1.2">
        F.C
      </text>
    </svg>
  );
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <a href="#inicio" className="flex min-w-0 items-center gap-2.5" aria-label={`${CLUB_NAME} — início`}>
      <Crest size={compact ? 32 : 38} />
      <span className="min-w-0 font-display uppercase leading-[0.95]">
        <span className={cn('block font-extrabold tracking-wide', compact ? 'text-[21px]' : 'text-[24px]')}>Aposentados</span>
        <span className={cn('block truncate font-bold tracking-[0.14em] text-accent', compact ? 'text-[11px]' : 'text-[12.5px]')}>do Arthur F.C</span>
      </span>
    </a>
  );
}

const CLOUD_LABEL = { online: 'Sincronizado', saving: 'Salvando…', connecting: 'Conectando…', offline: 'Sem conexão' } as const;

/** Bolinha que mostra se os dados estão sincronizados com os outros aparelhos. */
export function CloudBadge({ compact }: { compact?: boolean }) {
  const status = useAppStore((s) => s.cloud);
  if (status === 'off') return null;
  const color = status === 'online' ? 'bg-accent' : status === 'offline' ? 'bg-danger' : 'bg-warn animate-pulse';
  const title = status === 'offline' ? 'Sem conexão: as mudanças ficam neste aparelho e são enviadas quando a internet voltar.' : CLUB_SYNC_TITLE;
  return (
    <span className="flex items-center gap-1.5 text-xs font-semibold text-muted" title={title} role="status">
      <span className={cn('inline-block size-2 flex-none rounded-full', color)} />
      {!compact && CLOUD_LABEL[status]}
    </span>
  );
}
const CLUB_SYNC_TITLE = 'Os dados são compartilhados entre os aparelhos dos presidentes.';

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const players = useAppStore((s) => s.players.length);
  const hasResult = useAppStore((s) => !!s.currentId);
  const saveError = useAppStore((s) => s.saveError);
  const adminId = useAppStore((s) => s.session?.adminId);
  const logout = useAppStore((s) => s.logout);
  const active = route === 'perfil' ? 'jogadores' : route;
  const badge = (r: Route) => (r === 'jogadores' && players ? String(players) : r === 'sorteio' && hasResult ? '•' : null);
  const gutter = { paddingLeft: 'max(16px, env(safe-area-inset-left, 0px))', paddingRight: 'max(16px, env(safe-area-inset-right, 0px))' };

  return (
    <div className="lg:pl-64">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface px-4 py-6 lg:flex">
        <div className="px-2">
          <Logo />
        </div>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Principal">
          {NAV.map((n) => (
            <a
              key={n.route}
              href={`#${n.route}`}
              aria-current={active === n.route ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold transition',
                active === n.route ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-surface2 hover:text-ink',
              )}
            >
              <n.icon size={19} />
              <span className="flex-1">{n.label}</span>
              {badge(n.route) && <span className="chip chip-accent tnum">{badge(n.route)}</span>}
            </a>
          ))}
        </nav>
        <button className="btn btn-primary mt-6" onClick={() => navigate('partida')}>
          <Shuffle size={17} /> Montar os times
        </button>
        <div className="mt-auto flex items-center gap-2 rounded-xl border border-line px-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="label block !text-[10px]">Presidente</span>
            <span className="block truncate font-semibold">{adminName(adminId)}</span>
            <span className="mt-0.5 block">
              <CloudBadge />
            </span>
          </span>
          <button className="btn btn-ghost btn-icon" onClick={logout} aria-label="Sair" title="Sair">
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <header className="no-print sticky z-20 flex items-center justify-between gap-3 border-b border-line bg-surface/95 py-2.5 backdrop-blur lg:hidden" style={{ top: 'env(safe-area-inset-top, 0px)', ...gutter }}>
        <span className="flex min-w-0 items-center gap-2.5">
          <Logo compact />
          <CloudBadge compact />
        </span>
        <button className="btn btn-primary btn-sm flex-none" onClick={() => navigate('partida')}>
          <Shuffle size={15} /> Times
        </button>
      </header>

      <main className="mx-auto w-full max-w-6xl pb-28 pt-6 lg:pb-12 lg:pt-10" style={gutter}>
        {saveError && (
          <div className="mb-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm" role="alert">
            {saveError}
          </div>
        )}
        <div key={route} className="anim-pop lg:px-4">
          {children}
        </div>
      </main>

      <nav
        className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        aria-label="Principal"
      >
        {NAV.filter((n) => n.mobile).map((n) => (
          <a
            key={n.route}
            href={`#${n.route}`}
            aria-current={active === n.route ? 'page' : undefined}
            className={cn('relative flex min-w-0 flex-col items-center gap-0.5 py-2.5 text-[10.5px] font-semibold', active === n.route ? 'text-accent' : 'text-muted')}
          >
            <n.icon size={20} />
            <span className="max-w-full truncate">{n.short}</span>
            {n.route === 'sorteio' && hasResult && <span className="absolute right-[26%] top-2 h-2 w-2 rounded-full bg-accent" />}
          </a>
        ))}
      </nav>
    </div>
  );
}
