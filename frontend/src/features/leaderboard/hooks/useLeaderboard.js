import { useState, useEffect, useCallback } from 'react';
import { leaderboardService } from '../services/leaderboardService.js';
import { eventStore } from '../../../shared/services/eventStore.js';
import { isLiveSupabaseMode, supabase } from '../../../shared/services/supabaseMode.js';
import { useAuthContext } from '../../../app/providers/AuthProvider.jsx';

const DEFAULT_PUBLIC_SESSION_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

/**
 * Custom React Hook for shared event-session leaderboard rankings and Supabase Realtime sync.
 * Subscribes strictly to the active event_session_id, handles reconnects & cleanup cleanly.
 */
export function useLeaderboard(options = {}) {
  const auth = useAuthContext();
  const targetSessionId = options.eventSessionId || auth?.eventSessionId || DEFAULT_PUBLIC_SESSION_ID;

  const [entries, setEntries] = useState([]);
  const [isLocked, setIsLocked] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [realtimeStatus, setRealtimeStatus] = useState('CONNECTING');

  const refresh = useCallback(async () => {
    try {
      setIsLoading(true);
      const queryOpts = { ...options, eventSessionId: targetSessionId };
      const [rankings, locked] = await Promise.all([
        leaderboardService.getRankings(queryOpts),
        leaderboardService.isLocked(targetSessionId)
      ]);
      setEntries(rankings || []);
      setIsLocked(Boolean(locked));
    } catch (err) {
      console.error('Error fetching leaderboard data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [options.track, options.limit, options.offset, options.allSessions, targetSessionId]);

  useEffect(() => {
    refresh();

    // 1. Local event store sync (for Vitest/local mode)
    const unsubStore = eventStore.subscribe(() => {
      refresh();
    });

    // 2. Supabase Realtime WebSocket subscription scoped to event_session_id + safety fallback poll
    const isLive = isLiveSupabaseMode();
    let realtimeChannel = null;
    let pollTimer = null;

    if (isLive) {
      if (options.enableRealtime !== false && supabase && typeof supabase.channel === 'function') {
        let subscribedOnce = false;
        const sessionFilter = options.allSessions
          ? undefined
          : `event_session_id=eq.${targetSessionId}`;

        realtimeChannel = supabase
          .channel(`leaderboard-sync-${options.allSessions ? 'all' : targetSessionId}-${Math.random().toString(36).slice(2, 7)}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'leaderboard',
              ...(sessionFilter ? { filter: sessionFilter } : {})
            },
            () => refresh()
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'points_transactions',
              ...(sessionFilter ? { filter: sessionFilter } : {})
            },
            () => refresh()
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'winner_declarations'
            },
            () => refresh()
          )
          .subscribe((status) => {
            setRealtimeStatus(status);
            if (status === 'SUBSCRIBED') {
              if (subscribedOnce) {
                refresh();
              }
              subscribedOnce = true;
            }
          });
      }

      // Auto-refresh polling every 6 seconds so standings stay live even if WebSocket stalls
      pollTimer = setInterval(() => {
        refresh();
      }, 6000);
    }

    return () => {
      if (typeof unsubStore === 'function') unsubStore();
      if (pollTimer) clearInterval(pollTimer);
      if (realtimeChannel && supabase && typeof supabase.removeChannel === 'function') {
        supabase.removeChannel(realtimeChannel);
      }
    };
  }, [refresh, options.enableRealtime, options.allSessions, targetSessionId]);

  return { entries, isLocked, isLoading, refresh, realtimeStatus, eventSessionId: targetSessionId };
}

export default useLeaderboard;
