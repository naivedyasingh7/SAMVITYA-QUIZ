import { supabase } from '../../../../backend/utils/supabaseClient.js';

export function isLiveSupabaseMode() {
  try {
    // Keep Vitest unit/integration tests isolated to in-memory eventStore unless explicitly testing Supabase
    if (typeof import.meta !== 'undefined' && import.meta?.env?.VITEST) {
      return false;
    }
    if (typeof process !== 'undefined' && process?.env?.VITEST) {
      return false;
    }
    const url = import.meta?.env?.VITE_SUPABASE_URL || '';
    return Boolean(url && !url.includes('placeholder.supabase.co'));
  } catch {
    return false;
  }
}

export { supabase };
