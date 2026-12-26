import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { isDemoMode } from './config';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY;

export { isDemoMode };

export const supabase: SupabaseClient = isDemoMode
  ? (null as unknown as SupabaseClient)
  : createClient(supabaseUrl, supabaseKey);