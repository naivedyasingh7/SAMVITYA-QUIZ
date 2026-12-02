import { eventStore } from '../../../shared/services/eventStore.js';
import { isLiveSupabaseMode, parseEdgeFunctionError, supabase } from '../../../shared/services/supabaseMode.js';
import { pointsService } from '../../automatic-scoring/services/pointsService.js';
import { leaderboardService } from '../../leaderboard/services/leaderboardService.js';

export const adminService = {
  /**
   * Compute aggregate live statistics for Protocol Zero admin overview.
   */
  async getOverviewStats() {
    if (isLiveSupabaseMode()) {
      const [
        { count: participantCount },
        { data: activities },
        { data: txs },
        isLocked
      ] = await Promise.all([
        supabase.from('participants').select('id', { count: 'exact', head: true }),
        supabase.from('activities').select('id, is_active'),
        supabase.from('points_transactions').select('points, transaction_type'),
        leaderboardService.isLocked()
      ]);

      const totalParticipants = participantCount || 0;
      const txList = txs || [];
      const totalPointsAwarded = txList.reduce((sum, tx) => sum + (tx.points || 0), 0);
      const activeActivities = (activities || []).filter((a) => a.is_active).length;
      const avgScore = totalParticipants > 0 ? Math.round(totalPointsAwarded / totalParticipants) : 0;
      const quizCount = txList.filter((t) => t.transaction_type === 'quiz_award').length;

      return {
        totalParticipants,
        totalPointsAwarded,
        activeActivities,
        averageScore: avgScore,
        totalQuizzesCompleted: quizCount,
        isLeaderboardLocked: isLocked
      };
    }

    const participants = eventStore.getParticipants();
    const activities = eventStore.getActivities();
    const transactions = eventStore.getTransactions();

    const totalPointsAwarded = transactions.reduce((sum, tx) => sum + (tx.points || 0), 0);
    const activeActivities = activities.filter((a) => a.is_active).length;
    const avgScore = participants.length > 0 ? Math.round(totalPointsAwarded / participants.length) : 0;
    const quizCount = transactions.filter((t) => t.transaction_type === 'quiz_award').length;

    return {
      totalParticipants: participants.length,
      totalPointsAwarded,
      activeActivities,
      averageScore: avgScore,
      totalQuizzesCompleted: quizCount,
      isLeaderboardLocked: eventStore.isLeaderboardLocked()
    };
  },

  /**
   * Award offline-game points to an individual participant with mandatory audit reason.
   */
  async awardOfflinePoints({ participant_id, activity_id, points, reason, admin_id = 'admin-001' }) {
    if (isLiveSupabaseMode()) {
      const res = await pointsService.recordTransaction({
        participant_id,
        activity_id,
        points: Number(points),
        transaction_type: 'offline_challenge',
        reason,
        admin_id
      });
      return res.transaction;
    }

    return eventStore.recordTransaction({
      participant_id,
      activity_id,
      points: Number(points),
      transaction_type: 'offline_challenge',
      reason,
      admin_id
    });
  },

  /**
   * Fetch all participants with their live calculated rank and point balance.
   */
  async getAllParticipants() {
    if (isLiveSupabaseMode()) {
      const [{ data: participants, error: pErr }, { data: lbRows, error: lbErr }] = await Promise.all([
        supabase
          .from('participants')
          .select('id, participant_code, full_name, email, organization, team_name, status, created_at')
          .eq('status', 'active'),
        supabase
          .from('leaderboard')
          .select('participant_id, total_points, online_points, offline_points, last_updated_at')
      ]);

      if (pErr) throw new Error(pErr.message);
      if (lbErr) throw new Error(lbErr.message);

      const lbMap = new Map((lbRows || []).map((r) => [r.participant_id, r]));

      return (participants || [])
        .map((p) => {
          const lb = lbMap.get(p.id) || {};
          return {
            id: p.id,
            participant_id: p.id,
            username: p.participant_code || 'P000',
            participant_code: p.participant_code || 'P000',
            full_name: p.full_name || 'Competitor',
            email: p.email || '',
            organization: p.organization || '',
            team_name: p.team_name || null,
            quiz_points: lb.online_points || 0,
            offline_points: lb.offline_points || 0,
            game_points: lb.offline_points || 0,
            total_points: lb.total_points || 0,
            last_updated: lb.last_updated_at || p.created_at
          };
        })
        .sort(
          (a, b) =>
            (b.total_points - a.total_points) ||
            (b.quiz_points - a.quiz_points) ||
            (a.participant_code || '').localeCompare(b.participant_code || '')
        )
        .map((row, index) => ({ ...row, rank: index + 1 }));
    }

    return eventStore.getLeaderboard();
  },

  /**
   * Fetch all active registered teams with their login passwords and live scores (Admin only).
   */
  async listTeams() {
    if (isLiveSupabaseMode()) {
      const { data, error } = await supabase.functions.invoke('admin-award-points', {
        headers: { 'x-admin-user': 'ADMIN2026' },
        body: { action: 'list_teams' }
      });
      if (error || !data?.success) {
        const msg = await parseEdgeFunctionError(error, data, 'Failed to load team credentials');
        throw new Error(msg);
      }
      return data.teams || [];
    }

    return eventStore.getTeams();
  }
};
export default adminService;
