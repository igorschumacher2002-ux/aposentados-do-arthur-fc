/**
 * Endereço e chave pública do projeto Supabase do clube.
 * A chave pública (anon/publishable) pode ficar no código: quem protege os
 * dados é a senha do clube, conferida pelo banco (veja supabase/setup.sql).
 * Também dá para definir VITE_SUPABASE_URL e VITE_SUPABASE_KEY no build.
 */
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://kcquwkhvtvzaitzffvrb.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_nUJXdyF7ypOCrwPiiamiBQ_LBeaW-4a';

export const cloudConfigured = () => !!SUPABASE_URL && !!SUPABASE_KEY;
