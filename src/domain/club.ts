/** Identidade do clube e presidentes com acesso ao app. */
export const CLUB_NAME = 'Aposentados do Arthur F.C';
export const CLUB_SHORT = 'Aposentados';

export interface Admin {
  id: string;
  name: string;
}

/** Só os presidentes acessam o app. */
export const ADMINS: Admin[] = [
  { id: 'igor', name: 'Igor' },
  { id: 'vitor', name: 'Vitor' },
  { id: 'luiz', name: 'Luis' },
];

export const adminName = (id?: string) => ADMINS.find((a) => a.id === id)?.name ?? '';
