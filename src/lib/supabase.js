import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    '[pencatatan-rumah-alfaruq] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY kosong. ' +
      'Isi .env lokal atau GitHub Actions secrets, lalu rebuild.'
  );
}

if (supabaseUrl && /localhost|127\.0\.0\.1/i.test(supabaseUrl)) {
  console.error(
    '[pencatatan-rumah-alfaruq] VITE_SUPABASE_URL mengarah ke localhost — ' +
      'untuk GitHub Pages harus https://xxxx.supabase.co'
  );
}

// Jangan fallback ke localhost: itu bikin login Pages rusak tanpa error jelas.
export const supabase = createClient(
  supabaseUrl || 'https://invalid.supabase.co',
  supabaseAnonKey || 'missing-anon-key'
);
