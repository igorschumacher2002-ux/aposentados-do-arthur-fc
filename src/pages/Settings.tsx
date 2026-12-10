import { ClipboardCopy, Download, KeyRound, LogOut, Moon, Sun, Trash2, Upload, Users } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn, confirm, Modal, PageHeader, Stepper, toast, Toggle } from '../components/ui';
import { copyText, downloadBlob, EMBED } from '../lib/browser';
import { ADMINS, adminName, CLUB_NAME } from '../domain/club';
import { todayIso, useAppStore } from '../store/useAppStore';
import { loadSamplePlayers } from './Dashboard';

export function Settings() {
  const s = useAppStore();
  const { settings } = s;
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [pinOpen, setPinOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const myId = s.session?.adminId ?? '';
  const savePin = () => {
    if (pin !== pin2) return setPinError('Os dois PINs novos não são iguais.');
    const res = s.changeMyPin(current, pin);
    if (!res.ok) return setPinError(res.error);
    toast('PIN trocado.');
    setPinOpen(false);
    setCurrent('');
    setPin('');
    setPin2('');
  };

  const restore = async (json: string) => {
    const ok = await confirm({
      title: 'Restaurar backup?',
      message: 'Os jogadores, o histórico e as configurações atuais serão substituídos pelo conteúdo do backup.',
      confirmLabel: 'Restaurar',
      danger: true,
    });
    if (!ok) return false;
    const res = s.importData(json);
    toast(res.ok ? 'Backup restaurado.' : res.error, res.ok ? 'success' : 'error');
    return res.ok;
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Configurações" />
      <div className="flex flex-col gap-5">
        <section className="card p-5">
          <h2 className="mb-3 text-2xl font-bold uppercase">Aparência</h2>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tema">
            {(
              [
                ['dark', 'Escuro', Moon],
                ['light', 'Claro', Sun],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="radio"
                aria-checked={settings.theme === id}
                className={cn('flex items-center justify-center gap-2 rounded-xl border py-3 font-semibold transition', settings.theme === id ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:border-accent/60')}
                onClick={() => s.setSettings({ theme: id })}
              >
                <Icon size={17} /> {label}
              </button>
            ))}
          </div>
          <div className="mt-2">
            <Toggle id="set-animation" checked={settings.animation} onChange={(v) => s.setSettings({ animation: v })} label="Animação do sorteio" description="Revela os jogadores um a um antes de mostrar os times." />
          </div>
        </section>

        <section className="card p-5">
          <h2 className="mb-1 flex items-center gap-2 text-2xl font-bold uppercase">
            <KeyRound size={20} className="text-accent" /> Diretoria
          </h2>
          <p className="mb-4 text-sm text-muted">Só os presidentes acessam o app, cada um com o próprio PIN. Você está conectado como {adminName(myId)}.</p>
          <ul className="mb-4 flex flex-col gap-2">
            {ADMINS.map((a) => {
              const hasPin = !!settings.adminPins[a.id];
              return (
                <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {a.name} {a.id === myId && <span className="chip chip-accent ml-1 align-middle">Você</span>}
                    </span>
                    <span className="block text-xs text-muted">{hasPin ? 'PIN criado' : 'Ainda não acessou: cria o PIN no primeiro acesso'}</span>
                  </span>
                  {a.id === myId ? (
                    <button className="btn btn-sm" onClick={() => setPinOpen(true)}>
                      Trocar meu PIN
                    </button>
                  ) : (
                    hasPin && (
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={async () => {
                          if (
                            await confirm({
                              title: `Redefinir o PIN de ${a.name}?`,
                              message: `Use quando ${a.name} esquecer o PIN. No próximo acesso, ${a.name} cria um PIN novo.`,
                              confirmLabel: 'Redefinir PIN',
                              danger: true,
                            })
                          ) {
                            s.resetAdminPin(a.id);
                            toast(`PIN de ${a.name} redefinido.`);
                          }
                        }}
                      >
                        Redefinir PIN
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
          <button className="btn" onClick={s.logout}>
            <LogOut size={16} /> Sair
          </button>
        </section>

        <section className="card p-5">
          <h2 className="mb-1 text-2xl font-bold uppercase">Padrões de novas partidas</h2>
          <p className="mb-4 text-sm text-muted">Valores iniciais ao criar ou recomeçar uma partida.</p>
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            <div className="flex flex-col gap-1.5">
              <span className="label">Quantidade de times</span>
              <Stepper id="set-teams" label="quantidade padrão de times" value={settings.defaultTeamCount} min={2} max={12} onChange={(v) => s.setSettings({ defaultTeamCount: v })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="label">Jogadores por time</span>
              <Stepper id="set-size" label="jogadores por time padrão" value={settings.defaultPlayersPerTeam} min={1} max={30} onChange={(v) => s.setSettings({ defaultPlayersPerTeam: v })} />
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="mb-1 text-2xl font-bold uppercase">Dados</h2>
          <p className="mb-4 text-sm text-muted">
            {s.players.length} jogador{s.players.length === 1 ? '' : 'es'} e {s.history.length} sorteio{s.history.length === 1 ? '' : 's'} salvos neste navegador. Faça um backup para levar os dados a outro
            aparelho.
          </p>
          <div className="flex flex-wrap gap-2">
            {EMBED ? (
              <button className="btn" onClick={async () => toast((await copyText(s.exportData())) ? 'Backup copiado. Cole em um arquivo de texto para guardar.' : 'Não foi possível copiar.', 'success')}>
                <ClipboardCopy size={16} /> Copiar backup
              </button>
            ) : (
              <button className="btn" onClick={() => downloadBlob(new Blob([s.exportData()], { type: 'application/json' }), `aposentados-backup-${todayIso()}.json`)}>
                <Download size={16} /> Baixar backup
              </button>
            )}
            <input
              ref={fileRef}
              id="backup-file"
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) await restore(await f.text());
              }}
            />
            <button className="btn" onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> Restaurar de arquivo
            </button>
            <button className="btn" onClick={() => setPasting(true)}>
              Colar backup
            </button>
            <button
              className="btn"
              onClick={() => {
                const n = loadSamplePlayers();
                toast(n ? `${n} jogadores de exemplo adicionados.` : 'Os jogadores de exemplo já estão cadastrados.', n ? 'success' : 'info');
              }}
            >
              <Users size={16} /> Adicionar jogadores de exemplo
            </button>
          </div>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5">
            <button
              className="btn btn-danger"
              disabled={!s.history.length}
              onClick={async () => {
                if (await confirm({ title: 'Apagar todo o histórico?', message: 'Todos os sorteios salvos serão removidos. Os jogadores cadastrados continuam.', confirmLabel: 'Apagar histórico', danger: true })) {
                  s.clearHistory();
                  toast('Histórico apagado.');
                }
              }}
            >
              <Trash2 size={16} /> Apagar histórico
            </button>
            <button
              className="btn btn-danger"
              onClick={async () => {
                if (await confirm({ title: 'Apagar todos os dados?', message: s.cloud === 'off' ? 'Jogadores, partidas, histórico e configurações serão apagados deste navegador. Esta ação não pode ser desfeita.' : 'Jogadores, partidas, histórico, financeiro e PINs serão apagados de TODOS os aparelhos do clube. Esta ação não pode ser desfeita.', confirmLabel: 'Apagar tudo', danger: true })) {
                  s.resetAll();
                  toast('Todos os dados foram apagados.');
                }
              }}
            >
              <Trash2 size={16} /> Apagar todos os dados
            </button>
          </div>
        </section>

        <p className="px-1 text-sm text-muted">{CLUB_NAME} · administração do racha. Os dados ficam salvos neste aparelho.</p>
      </div>

      {pinOpen && (
        <Modal
          title="Trocar meu PIN"
          onClose={() => setPinOpen(false)}
          footer={
            <>
              <button className="btn" onClick={() => setPinOpen(false)}>
                Cancelar
              </button>
              <button className="btn btn-primary" disabled={current.length < 4 || pin.length < 4} onClick={savePin}>
                Salvar PIN
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {(
              [
                ['pin-current', 'PIN atual', current, setCurrent],
                ['pin-new', 'Novo PIN (4 a 6 números)', pin, setPin],
                ['pin-new2', 'Repita o novo PIN', pin2, setPin2],
              ] as const
            ).map(([id, label, value, setter]) => (
              <label key={id} className="flex flex-col gap-1.5">
                <span className="label">{label}</span>
                <input
                  id={id}
                  className="input tnum text-center font-display !text-2xl tracking-[0.3em]"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={value}
                  onChange={(e) => {
                    setter(e.target.value.replace(/\D/g, ''));
                    setPinError(null);
                  }}
                />
              </label>
            ))}
            {pinError && (
              <p className="text-sm text-danger" role="alert">
                {pinError}
              </p>
            )}
          </div>
        </Modal>
      )}

      {pasting && (
        <Modal
          title="Colar backup"
          wide
          onClose={() => setPasting(false)}
          footer={
            <>
              <button className="btn" onClick={() => setPasting(false)}>
                Cancelar
              </button>
              <button className="btn btn-primary" disabled={!pasted.trim()} onClick={async () => (await restore(pasted)) && (setPasting(false), setPasted(''))}>
                Restaurar
              </button>
            </>
          }
        >
          <textarea id="backup-paste" className="input min-h-48 font-mono text-xs" placeholder="Cole aqui o conteúdo do backup" value={pasted} onChange={(e) => setPasted(e.target.value)} />
        </Modal>
      )}
    </div>
  );
}
