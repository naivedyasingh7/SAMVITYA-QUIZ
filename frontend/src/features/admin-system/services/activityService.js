import { eventStore } from '../../../shared/services/eventStore.js';
import { isLiveSupabaseMode, supabase } from '../../../shared/services/supabaseMode.js';

export const activityService = {
  /**
   * List all registered event activities.
   */
  async listActivities(options = {}) {
    if (isLiveSupabaseMode()) {
      if (options.includeInactive) {
        const { data: fnData, error: fnErr } = await supabase.functions.invoke('admin-award-points', {
          headers: { 'x-admin-user': 'ADMIN2026' },
          body: { action: 'list_all_activities' }
        });
        if (!fnErr && fnData?.success) {
          return (fnData.activities || []).map((a) => ({
            ...a,
            type: a.activity_type === 'online_quiz' ? 'quiz' : 'offline_challenge'
          }));
        }
      }

      const { data, error } = await supabase
        .from('activities')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data || []).map((a) => ({
        ...a,
        type: a.activity_type === 'online_quiz' ? 'quiz' : 'offline_challenge'
      }));
    }

    return eventStore.getActivities();
  },

  /**
   * Create a new club activity.
   */
  async createActivity(activityData) {
    if (isLiveSupabaseMode()) {
      const activity_type = activityData.type === 'quiz' ? 'online_quiz' : 'offline_game';
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('admin-award-points', {
        headers: { 'x-admin-user': 'ADMIN2026' },
        body: {
          action: 'create_activity',
          title: activityData.title,
          description: activityData.description || '',
          activity_type,
          max_points: Number(activityData.max_points) || 100
        }
      });
      if (fnErr) throw new Error(fnErr.message || 'Failed to create activity');
      if (!fnData?.success) throw new Error(fnData?.error || 'Failed to create activity');
      const data = fnData.activity;
      return {
        ...data,
        type: data.activity_type === 'online_quiz' ? 'quiz' : 'offline_challenge'
      };
    }

    return eventStore.createActivity(activityData);
  },

  /**
   * Toggle active/inactive state of an activity.
   */
  async toggleActivity(id) {
    if (isLiveSupabaseMode()) {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('admin-award-points', {
        headers: { 'x-admin-user': 'ADMIN2026' },
        body: { action: 'toggle_activity', id }
      });
      if (fnErr) throw new Error(fnErr.message || 'Failed to toggle activity');
      if (!fnData?.success) throw new Error(fnData?.error || 'Failed to toggle activity');
      const data = fnData.activity;
      return {
        ...data,
        type: data.activity_type === 'online_quiz' ? 'quiz' : 'offline_challenge'
      };
    }

    return eventStore.toggleActivity(id);
  }
};
export default activityService;
