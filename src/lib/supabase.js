import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '[catat-pengeluaran] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY belum diisi di .env'
  );
}

// Anon key aman di frontend selama RLS Supabase aktif
export const supabase = createClient(supabaseUrl || 'http://localhost', supabaseAnonKey || 'missing');
