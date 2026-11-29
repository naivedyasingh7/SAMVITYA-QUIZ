import { eventStore } from '../../../shared/services/eventStore.js';
import { isLiveSupabaseMode, parseEdgeFunctionError, supabase } from '../../../shared/services/supabaseMode.js';

const DEFAULT_PUBLIC_SESSION_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
let cachedDefaultSessionId = null;

async function resolveTargetSessionId(explicitSessionId = null) {
  if (explicitSessionId) return explicitSessionId;
  if (cachedDefaultSessionId) return cachedDefaultSessionId;
  try {
    const { data } = await supabase
      .from('event_sessions')
      .select('id')
      .eq('is_default_public', true)
      .limit(1)
      .maybeSingle();
    if (data?.id) {
      cachedDefaultSessionId = data.id;
      return data.id;
    }
  } catch (_) {}
  return DEFAULT_PUBLIC_SESSION_ID;
}

export const leaderboardService = {
  /**
   * Retrieve live rankings scoped to the shared event_session_id.
   * Ensures all participants using the same event password share the same leaderboard,
   * while isolating participants from different events.
   */
  async getRankings(options = {}) {
    if (isLiveSupabaseMode()) {
      const offset = Number(options.offset) || 0;
      const limit = options.limit !== undefined ? Number(options.limit) : 500;
      const targetSessionId = options.allSessions
        ? null
        : await resolveTargetSessionId(options.eventSessionId || null);

      let query = supabase
        .from('leaderboard')
        .select(`
          participant_id,
          event_session_id,
          total_points,
          online_points,
          offline_points,
          last_updated_at,
          participants!inner (
            participant_code,
            full_name,
            email,
            status,
            event_session_id
          )
        `)
        .eq('participants.status', 'active');

      if (targetSessionId) {
        query = query.eq('event_session_id', targetSessionId);
      }

      const { data, error } = await query
        .order('total_points', { ascending: false })
        .order('online_points', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw new Error(error.message);

      return (data || []).map((row, index) => ({
        rank: offset + index + 1,
        participant_id: row.participant_id,
        event_session_id: row.event_session_id,
        username: row.participants?.participant_code || 'P000',
        participant_code: row.participants?.participant_code || 'P000',
        full_name: row.participants?.full_name || 'Competitor',
        email: row.participants?.email || '',
        quiz_points: row.online_points || 0,
        offline_points: row.offline_points || 0,
        game_points: row.offline_points || 0,
        total_points: row.total_points || 0,
        last_updated: row.last_updated_at
      }));
    }

    const list = eventStore.getLeaderboard();
    let result = [...list];

    if (options.track && options.track !== 'all') {
      result = result.filter((item) => item.track === options.track);
    }

    if (options.offset !== undefined || options.limit !== undefined) {
      const offset = Number(options.offset) || 0;
      const limit = options.limit !== undefined ? Number(options.limit) : result.length;
      result = result.slice(offset, offset + limit);
    }

    return result;
  },

  /**
   * Officially lock the leaderboard and declare winners.
   */
  async declareWinners(declarationData = {}) {
    if (isLiveSupabaseMode()) {
      const targetSessionId = await resolveTargetSessionId(declarationData.eventSessionId || null);
      const rankings = await this.getRankings({ limit: 3, eventSessionId: targetSessionId });
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('admin-award-points', {
        headers: { 'x-admin-user': 'ADMIN2026' },
        body: {
          action: 'declare_winners',
          event_session_id: targetSessionId,
          title: declarationData.title || 'samVITya 2026 Grand Championship Winners',
          winners_snapshot: rankings
        }
      });
      if (fnErr || !fnData?.success) {
        const msg = await parseEdgeFunctionError(fnErr, fnData, 'Failed to declare winners');
        throw new Error(msg);
      }
      const data = fnData.declaration;
      return {
        ...data,
        winners: data.winners_snapshot || rankings
      };
    }

    return eventStore.declareWinners({
      title: declarationData.title || 'samVITya 2026 Grand Championship Winners',
      adminId: declarationData.adminId || 'admin-001'
    });
  },

  /**
   * Unlock leaderboard to accept further scores.
   */
  async unlockLeaderboard(eventSessionId = null) {
    if (isLiveSupabaseMode()) {
      const targetSessionId = await resolveTargetSessionId(eventSessionId);
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('admin-award-points', {
        headers: { 'x-admin-user': 'ADMIN2026' },
        body: { action: 'unlock_leaderboard', event_session_id: targetSessionId }
      });
      if (fnErr || !fnData?.success) {
        const msg = await parseEdgeFunctionError(fnErr, fnData, 'Failed to unlock leaderboard');
        throw new Error(msg);
      }
      return { success: true };
    }

    return eventStore.unlockLeaderboard();
  },

  /**
   * Check if leaderboard is currently locked.
   */
  async isLocked(eventSessionId = null) {
    if (isLiveSupabaseMode()) {
      const targetSessionId = await resolveTargetSessionId(eventSessionId);
      const { data } = await supabase
        .from('winner_declarations')
        .select('is_locked')
        .eq('is_locked', true)
        .eq('event_session_id', targetSessionId)
        .limit(1)
        .maybeSingle();
      return Boolean(data?.is_locked);
    }

    return eventStore.isLeaderboardLocked();
  },

  /**
   * Get winner declaration metadata.
   */
  async getWinnerDeclaration(eventSessionId = null) {
    if (isLiveSupabaseMode()) {
      const targetSessionId = await resolveTargetSessionId(eventSessionId);
      const { data } = await supabase
        .from('winner_declarations')
        .select('*')
        .eq('is_locked', true)
        .eq('event_session_id', targetSessionId)
        .order('declared_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!data) return null;
      return {
        ...data,
        winners: data.winners_snapshot || []
      };
    }

    return eventStore.getWinnerDeclaration();
  }
};
export default leaderboardService;
