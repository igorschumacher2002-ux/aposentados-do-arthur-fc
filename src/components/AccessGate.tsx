import { ArrowLeft, Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ADMINS, CLUB_NAME, type Admin } from '../domain/club';
import { navigate } from '../lib/router';
import { useAppStore } from '../store/useAppStore';
import { Crest } from './AppShell';
import { Avatar } from './players';

function PinInput({ id, label, value, onChange, autoFocus }: { id: string; label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      <input
        id={id}
        className="input tnum !h-14 text-center font-display !text-3xl font-bold tracking-[0.4em]"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      />
    </label>
  );
}

function AdminPin({ admin, onBack }: { admin: Admin; onBack: () => void }) {
  const { settings, loginAdmin, createAdminPin } = useAppStore();
  const firstAccess = !settings.adminPins[admin.id];
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (firstAccess) {
      if (pin !== pin2) return setError('Os dois PINs não são iguais.');
      const res = createAdminPin(admin.id, pin);
      if (!res.ok) return setError(res.error);
    } else if (!loginAdmin(admin.id, pin)) {
      setPin('');
      return setError('PIN incorreto.');
    }
    navigate('inicio');
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <button type="button" className="flex items-center gap-1.5 self-start text-sm font-semibold text-muted hover:text-ink" onClick={onBack}>
        <ArrowLeft size={16} /> Voltar
      </button>
      <div className="flex items-center gap-3">
        <Avatar player={{ name: admin.name }} size={48} ring="var(--accent)" />
        <div>
          <h2 className="text-3xl font-extrabold uppercase">{admin.name}</h2>
          <p className="text-muted">{firstAccess ? 'Primeiro acesso: crie seu PIN de 4 a 6 números.' : 'Digite seu PIN.'}</p>
        </div>
      </div>
      <PinInput
        id="admin-pin"
        label={firstAccess ? 'Novo PIN' : 'PIN'}
        value={pin}
        autoFocus
        onChange={(v) => {
          setPin(v);
          setError(null);
        }}
      />
      {firstAccess && (
        <PinInput
          id="admin-pin2"
          label="Repita o PIN"
          value={pin2}
          onChange={(v) => {
            setPin2(v);
            setError(null);
          }}
        />
      )}
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary btn-lg" type="submit" disabled={pin.length < 4 || (firstAccess && pin2.length < 4)}>
        {firstAccess ? 'Criar PIN e entrar' : 'Entrar'}
      </button>
    </form>
  );
}

/** Tela de entrada: só os presidentes acessam o app. */
export function AccessGate() {
  const pins = useAppStore((s) => s.settings.adminPins);
  const [admin, setAdmin] = useState<Admin | null>(null);

  return (
    <div className="grass-hero flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="card anim-pop flex w-full max-w-md flex-col gap-6 p-6 shadow-[var(--shadow)] sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Crest size={132} />
          <div>
            <h1 className="text-[34px] font-extrabold uppercase leading-none">Aposentados</h1>
            <p className="font-display text-lg font-bold uppercase tracking-[0.18em] text-accent">do Arthur F.C</p>
          </div>
        </div>
        {admin ? (
          <AdminPin admin={admin} onBack={() => setAdmin(null)} />
        ) : (
          <>
            <div className="text-center">
              <p className="label flex items-center justify-center gap-1.5">
                <Lock size={13} /> Área da diretoria
              </p>
              <p className="mt-1 text-muted">Quem está entrando?</p>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {ADMINS.map((a) => (
                <li key={a.id}>
                  <button
                    className="flex w-full flex-col items-center gap-2 rounded-2xl border border-line bg-bg px-2 py-4 transition hover:border-accent focus-visible:border-accent"
                    onClick={() => setAdmin(a)}
                  >
                    <Avatar player={{ name: a.name }} size={52} />
                    <span className="font-display text-xl font-bold uppercase">{a.name}</span>
                    <span className="text-[11px] text-muted">{pins[a.id] ? 'Presidente' : 'Primeiro acesso'}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-center text-xs text-muted">Só os presidentes do {CLUB_NAME} acessam o app.</p>
          </>
        )}
      </div>
    </div>
  );
}

/** Primeira vez neste aparelho: liga o app ao banco do clube. */
export function ClubGate() {
  const connectClub = useAppStore((s) => s.connectClub);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await connectClub(key);
    setBusy(false);
    if (!res.ok) setError(res.error);
  };

  return (
    <div className="grass-hero flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <form onSubmit={submit} className="card anim-pop flex w-full max-w-md flex-col gap-5 p-6 shadow-[var(--shadow)] sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Crest size={132} />
          <div>
            <h1 className="text-[34px] font-extrabold uppercase leading-none">Aposentados</h1>
            <p className="font-display text-lg font-bold uppercase tracking-[0.18em] text-accent">do Arthur F.C</p>
          </div>
          <p className="text-muted">Digite a senha do clube para ligar este aparelho aos dados da diretoria. Só é pedida uma vez.</p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="label">Senha do clube</span>
          <input
            id="club-key"
            className="input !h-12 text-lg"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setError(null);
            }}
          />
        </label>
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-lg" type="submit" disabled={busy || !key.trim()}>
          {busy ? 'Conectando…' : 'Conectar'}
        </button>
      </form>
    </div>
  );
}
