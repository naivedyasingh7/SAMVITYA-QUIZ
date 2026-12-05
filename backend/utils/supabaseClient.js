import { createClient } from '@supabase/supabase-js';

function cleanEnvValue(val) {
  return String(val || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
}

function readViteUrl() {
  try {
    return import.meta.env.VITE_SUPABASE_URL || '';
  } catch {
    return '';
  }
}

function readViteKey() {
  try {
    return import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  } catch {
    return '';
  }
}

const rawUrl =
  cleanEnvValue(readViteUrl()) ||
  cleanEnvValue(typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_URL : '');

const rawKey =
  cleanEnvValue(readViteKey()) ||
  cleanEnvValue(typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_ANON_KEY : '');

export const supabaseUrl = rawUrl || 'https://placeholder.supabase.co';
export const supabaseKey = rawKey || 'placeholder-key';

export const supabase = createClient(supabaseUrl, supabaseKey, {
  realtime: {
    params: {
      eventsPerSecond: 10
    }
  }
});
