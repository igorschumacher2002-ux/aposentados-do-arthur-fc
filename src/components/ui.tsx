import { AlertTriangle, Check, CheckCircle2, Info, Minus, Plus, X, XCircle } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import type { Issue } from '../domain/types';

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

/* ---------- Toasts ---------- */
type ToastKind = 'success' | 'error' | 'warn' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  text: string;
}
const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }));
let toastId = 0;

export function toast(text: string, kind: ToastKind = 'success') {
  const id = ++toastId;
  useToasts.setState((s) => ({ items: [...s.items.slice(-3), { id, kind, text }] }));
  setTimeout(() => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) })), kind === 'success' ? 3200 : 6000);
}

const TOAST_ICON = { success: CheckCircle2, error: XCircle, warn: AlertTriangle, info: Info };
const TOAST_COLOR = { success: 'text-accent', error: 'text-danger', warn: 'text-warn', info: 'text-muted' };

export function ToastHost() {
  const items = useToasts((s) => s.items);
  return (
    <div
      className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom,0px))] z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-6"
      role="status"
      aria-live="polite"
    >
      {items.map((t) => {
        const Icon = TOAST_ICON[t.kind];
        return (
          <div key={t.id} className="anim-pop pointer-events-auto flex max-w-md items-start gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[var(--shadow)]">
            <Icon size={18} className={cn('mt-0.5 flex-none', TOAST_COLOR[t.kind])} />
            <span className="min-w-0 text-sm">{t.text}</span>
            <button
              className="-mr-1 flex-none text-muted hover:text-ink"
              aria-label="Fechar aviso"
              onClick={() => useToasts.setState((s) => ({ items: s.items.filter((x) => x.id !== t.id) }))}
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return createPortal(
    <div className="anim-fade no-print fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'anim-pop flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface shadow-[var(--shadow)] outline-none sm:rounded-3xl',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-md',
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-2xl font-bold uppercase">
            {title}
          </h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] sm:pb-4">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Confirmação ---------- */
interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
const useConfirm = create<{ current: (ConfirmOptions & { resolve: (v: boolean) => void }) | null }>(() => ({ current: null }));

export const confirm = (options: ConfirmOptions) =>
  new Promise<boolean>((resolve) => useConfirm.setState({ current: { ...options, resolve } }));

export function ConfirmHost() {
  const c = useConfirm((s) => s.current);
  if (!c) return null;
  const close = (v: boolean) => {
    c.resolve(v);
    useConfirm.setState({ current: null });
  };
  return (
    <Modal
      title={c.title}
      onClose={() => close(false)}
      footer={
        <>
          <button className="btn" onClick={() => close(false)}>
            {c.cancelLabel ?? 'Cancelar'}
          </button>
          <button className={cn('btn', c.danger ? 'btn-danger' : 'btn-primary')} onClick={() => close(true)} autoFocus>
            {c.confirmLabel ?? 'Confirmar'}
          </button>
        </>
      }
    >
      <div className="text-[15px] text-muted">{c.message}</div>
    </Modal>
  );
}

/* ---------- Controles ---------- */
export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="label">
        {label}
        {hint && <span className="ml-1.5 font-sans text-xs font-normal normal-case tracking-normal opacity-80">{hint}</span>}
      </span>
      {children}
      {error && (
        <span className="text-sm text-danger" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 py-2.5', disabled && 'cursor-not-allowed')}>
      <span className="relative mt-0.5 inline-flex flex-none">
        <input id={id} type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-11 rounded-full border border-line bg-bg transition peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:opacity-60" />
        <span className="absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-muted transition peer-checked:translate-x-5 peer-checked:bg-accent-ink" />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
    </label>
  );
}

export function Stepper({ value, onChange, min, max, label, id }: { value: number; onChange: (v: number) => void; min: number; max: number; label: string; id?: string }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, Math.round(v) || min));
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label}>
      <button type="button" className="btn btn-icon !h-[42px] !w-[42px]" onClick={() => onChange(clamp(value - 1))} disabled={value <= min} aria-label={`Diminuir ${label}`}>
        <Minus size={16} />
      </button>
      <input
        id={id}
        className="input tnum !w-16 text-center font-display text-2xl font-bold"
        inputMode="numeric"
        value={value}
        aria-label={label}
        onChange={(e) => onChange(clamp(Number(e.target.value.replace(/\D/g, ''))))}
        onFocus={(e) => e.target.select()}
      />
      <button type="button" className="btn btn-icon !h-[42px] !w-[42px]" onClick={() => onChange(clamp(value + 1))} disabled={value >= max} aria-label={`Aumentar ${label}`}>
        <Plus size={16} />
      </button>
    </div>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className={cn(
        'flex h-[22px] w-[22px] flex-none items-center justify-center rounded-[7px] border transition',
        checked ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-bg text-transparent hover:border-accent',
      )}
    >
      <Check size={14} strokeWidth={3.5} />
    </button>
  );
}

export function EmptyState({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-accent/12 text-accent">{icon}</div>
      <h3 className="text-2xl font-bold uppercase">{title}</h3>
      <p className="max-w-sm text-muted">{text}</p>
      {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="no-print mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-4xl font-extrabold uppercase sm:text-5xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

const ISSUE_STYLE = {
  error: { icon: XCircle, cls: 'border-danger/40 bg-danger/10 text-danger' },
  warning: { icon: AlertTriangle, cls: 'border-warn/40 bg-warn/10 text-warn' },
  info: { icon: Info, cls: 'border-line bg-surface2 text-muted' },
};

export function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="flex flex-col gap-2">
      {issues.map((i, k) => {
        const s = ISSUE_STYLE[i.level];
        return (
          <li key={k} className={cn('flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm', s.cls)}>
            <s.icon size={16} className="mt-0.5 flex-none" />
            <span className="min-w-0 text-ink">{i.message}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function BallIcon({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.6l4.2 3-1.6 4.9H9.4l-1.6-4.9z" fill="currentColor" stroke="none" />
      <path d="M12 2.5v5.1M16.2 10.6l4.9-1.6M14.6 15.5l3 4.1M9.4 15.5l-3 4.1M7.8 10.6L2.9 9" />
    </svg>
  );
}
