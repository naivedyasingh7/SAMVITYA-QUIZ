import { createClient } from '@supabase/supabase-js';

function cleanEnvValue(val) {
  return String(val || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
}

const rawUrl =
  cleanEnvValue(import.meta.env?.VITE_SUPABASE_URL) ||
  cleanEnvValue(typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_URL : '');

const rawKey =
  cleanEnvValue(import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  cleanEnvValue(typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_ANON_KEY : '');

const supabaseUrl = rawUrl || 'https://placeholder.supabase.co';
const supabaseKey = rawKey || 'placeholder-key';

export const supabase = createClient(supabaseUrl, supabaseKey, {
  realtime: {
    params: {
      eventsPerSecond: 10
    }
  }
});
