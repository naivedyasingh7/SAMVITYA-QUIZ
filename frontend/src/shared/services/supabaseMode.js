import { supabase } from '../../../../backend/utils/supabaseClient.js';

function cleanEnv(val) {
  return String(val || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
}

export function getSupabaseConnectionDiagnostics() {
  try {
    const isVitest =
      (typeof import.meta !== 'undefined' && Boolean(import.meta?.env?.VITEST)) ||
      (typeof process !== 'undefined' && Boolean(process?.env?.VITEST));

    const url = cleanEnv(
      (typeof import.meta !== 'undefined' && import.meta?.env?.VITE_SUPABASE_URL) || ''
    );
    const key = cleanEnv(
      (typeof import.meta !== 'undefined' && import.meta?.env?.VITE_SUPABASE_ANON_KEY) || ''
    );

    const hasUrl = Boolean(url && /^https?:\/\//i.test(url) && !url.includes('placeholder.supabase.co'));
    const hasKey = Boolean(key && key !== 'placeholder-key' && key.length > 10);
    const isLive = !isVitest && hasUrl && hasKey;

    let reason = 'Connected to Supabase';
    if (isVitest) {
      reason = 'Vitest mock environment';
    } else if (!hasUrl && !hasKey) {
      reason = 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are missing';
    } else if (!hasUrl) {
      reason = 'VITE_SUPABASE_URL is missing or invalid';
    } else if (!hasKey) {
      reason = 'VITE_SUPABASE_ANON_KEY is missing or invalid';
    }

    return { isLive, isVitest, hasUrl, hasKey, url, reason };
  } catch (err) {
    return {
      isLive: false,
      isVitest: false,
      hasUrl: false,
      hasKey: false,
      url: '',
      reason: err?.message || 'Unable to inspect Supabase config'
    };
  }
}

export function isLiveSupabaseMode() {
  return getSupabaseConnectionDiagnostics().isLive;
}

export async function parseEdgeFunctionError(error, data, fallbackMessage = 'Request failed') {
  if (data?.error) return data.error;
  try {
    if (error?.context && typeof error.context.json === 'function') {
      const payload = await error.context.clone().json().catch(() => null);
      if (payload?.error) return payload.error;
    }
  } catch (_) {}
  return error?.message || fallbackMessage;
}

export { supabase };
