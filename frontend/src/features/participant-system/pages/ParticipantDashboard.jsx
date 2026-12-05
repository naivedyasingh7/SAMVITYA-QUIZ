import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../shared/hooks/useAuth.js';
import { participantService } from '../services/participantService.js';
import { leaderboardService } from '../../leaderboard/services/leaderboardService.js';
import { activityService } from '../../admin-system/services/activityService.js';
import { eventStore } from '../../../shared/services/eventStore.js';
import { isLiveSupabaseMode, supabase } from '../../../shared/services/supabaseMode.js';
import { Award, Zap, Target, History, Trophy, User, Users, Sparkles, CheckCircle, Radio, PlayCircle, Copy, Check } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function ParticipantDashboard() {
  const { currentUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [teamData, setTeamData] = useState(null);
  const [history, setHistory] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [offlineGames, setOfflineGames] = useState([]);
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const isTeamSession = Boolean(currentUser?.isTeam);
  const activeIdentifier = currentUser?.code || currentUser?.username || currentUser?.id || null;
  const activeSessionId = currentUser?.eventSessionId || null;

  const loadData = async () => {
    try {
      if (!currentUser) {
        setIsLoading(false);
        return;
      }

      if (isTeamSession) {
        const [td, lb] = await Promise.all([
          participantService.getTeamDashboard({
            teamId: currentUser.teamId || currentUser.id,
            teamUsername: currentUser.teamUsername || currentUser.username
          }),
          leaderboardService.getRankings({ eventSessionId: activeSessionId })
        ]);
        setTeamData(td);
        setLeaderboard(lb);
      } else {
        if (!activeIdentifier) {
          setProfile(null);
          setHistory([]);
          return;
        }
        const p = await participantService.getProfile(activeIdentifier);
        const h = await participantService.getMyHistory(p?.id || activeIdentifier);
        const sessionForQuery = p?.event_session_id || activeSessionId;
        const lb = await leaderboardService.getRankings({ eventSessionId: sessionForQuery });
        const allActs = await activityService.listActivities();
        const games = (allActs || []).filter(
          (a) => a.type === 'offline_challenge' || a.activity_type === 'offline_game'
        );
        setProfile(p);
        setHistory(h);
        setLeaderboard(lb);
        setOfflineGames(games);
      }
    } catch (err) {
      console.error('Error loading participant dashboard:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsubscribe = eventStore.subscribe(() => {
      loadData();
    });
    let channel = null;
    const timer = isLiveSupabaseMode() ? setInterval(loadData, 10000) : null;
    if (isLiveSupabaseMode() && supabase?.channel) {
      const sessFilter = activeSessionId ? `event_session_id=eq.${activeSessionId}` : undefined;
      channel = supabase
        .channel(`participant-dash-${activeIdentifier || 'guest'}-${Math.random().toString(36).slice(2, 7)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'leaderboard', ...(sessFilter ? { filter: sessFilter } : {}) },
          () => loadData()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'points_transactions', ...(sessFilter ? { filter: sessFilter } : {}) },
          () => loadData()
        )
        .subscribe();
    }
    return () => {
      unsubscribe();
      if (timer) clearInterval(timer);
      if (channel && supabase?.removeChannel) supabase.removeChannel(channel);
    };
  }, [activeIdentifier, isTeamSession, currentUser?.teamUsername, activeSessionId]);

  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto my-16 px-4">
        <div className="glass-surface rounded-2xl p-8 text-center space-y-4 border border-purple-500/30">
          <Users className="w-10 h-10 text-purple-300 mx-auto" />
          <h2 className="text-xl font-bold text-white">Team Sign In Required</h2>
          <p className="text-xs text-slate-400">
            Sign in with your Team Leader&apos;s registered email (or Team ID) and Team Password to view your team&apos;s dashboard.
          </p>
          <Link
            to="/register"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-bold shadow-md"
          >
            Go to Team Login
          </Link>
        </div>
      </div>
    );
  }

  if (isTeamSession) {
    const team = teamData || {
      team_name: currentUser?.teamName || 'Team Dashboard',
      team_username: currentUser?.teamUsername || '',
      total_points: 0,
      quiz_points: 0,
      offline_points: 0,
      members: [],
      transactions: []
    };

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Top Banner: Team Name & Aggregate Score */}
        <div className="glass-surface rounded-3xl p-6 sm:p-8 border border-purple-500/25 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-br from-purple-600/15 to-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 border border-white/20 flex items-center justify-center text-white shadow-xl shadow-purple-600/30 shrink-0">
                <Users className="w-8 h-8" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight font-space">
                    {team.team_name}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    <CheckCircle className="w-3 h-3" />
                    <span>{team.members.length} Members</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-400 font-mono">
                  <span>Team ID: <strong className="text-indigo-300">{team.team_username}</strong></span>
                  <span>•</span>
                  <span>Shared Team Live Tracker</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 bg-white/[0.03] p-4 rounded-2xl border border-white/10">
              <div className="text-right">
                <span className="text-[10px] uppercase font-mono tracking-widest text-slate-400 block">
                  Combined Team Score
                </span>
                <span className="text-2xl sm:text-3xl font-black font-space bg-gradient-to-r from-amber-200 to-amber-400 bg-clip-text text-transparent tabular-nums">
                  {team.total_points} pts
                </span>
              </div>
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
                <Trophy className="w-6 h-6" />
              </div>
            </div>
          </div>
        </div>

        {/* Team KPI Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="glass-card p-5 border border-purple-500/30">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">Team Total Points</span>
            <div className="text-3xl font-black font-space text-white tabular-nums mt-1">{team.total_points}</div>
            <span className="text-[11px] font-mono text-slate-400 mt-1 block">Quiz + Offline combined</span>
          </div>
          <div className="glass-card p-5 border border-indigo-500/30">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">Team Quiz Points</span>
            <div className="text-3xl font-black font-space text-indigo-300 tabular-nums mt-1">{team.quiz_points}</div>
            <span className="text-[11px] font-mono text-indigo-300/70 mt-1 block">Online speed &amp; trivia quizzes</span>
          </div>
          <div className="glass-card p-5 border border-emerald-500/30">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">Team Offline Game Points</span>
            <div className="text-3xl font-black font-space text-emerald-300 tabular-nums mt-1">{team.offline_points}</div>
            <span className="text-[11px] font-mono text-emerald-300/70 mt-1 block">Dare wheel, Blind.exe, Unknown Object.exe, Pairadox</span>
          </div>
        </div>

        {/* Team Members Table: See every participant's quiz, offline points & what they are doing */}
        <div className="glass-card border border-white/10 overflow-hidden shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-5 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-white font-mono">
                Team Participants &amp; Live Activity
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {currentUser?.participantId && (
                <Link
                  to={`/quiz-simulation?act=11111111-1111-1111-1111-111111111111&pid=${currentUser.participantId}${
                    activeSessionId ? `&sid=${activeSessionId}` : ''
                  }`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold shadow-md"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Play Live Quiz</span>
                </Link>
              )}
              <Link
                to={`/register?team=${encodeURIComponent(team.team_username || team.team_name || '')}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/15 text-slate-200 text-xs font-semibold transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Register Member</span>
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
              <thead className="bg-white/[0.02] text-slate-400 font-mono uppercase text-[10px]">
                <tr>
                  <th className="py-3.5 px-4">Code</th>
                  <th className="py-3.5 px-4">Participant Name</th>
                  <th className="py-3.5 px-4">Currently Doing / Latest Activity</th>
                  <th className="py-3.5 px-4 text-right">Quiz Pts</th>
                  <th className="py-3.5 px-4 text-right">Offline Pts</th>
                  <th className="py-3.5 px-4 text-right font-bold">Total Pts</th>
                  <th className="py-3.5 px-4 text-right">Global Rank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-slate-300">
                {team.members.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-slate-500 font-mono">
                      No participants linked to this team yet.
                    </td>
                  </tr>
                ) : (
                  team.members.map((m) => (
                    <tr key={m.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-indigo-300">{m.participant_code}</td>
                      <td className="py-3.5 px-4 font-bold text-white text-sm">{m.full_name}</td>
                      <td className="py-3.5 px-4 text-slate-300 max-w-xs truncate" title={m.latest_activity}>
                        {m.latest_activity}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-indigo-300 font-semibold tabular-nums">
                        {m.quiz_points}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-emerald-300 font-semibold tabular-nums">
                        {m.offline_points}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-black text-white text-sm tabular-nums">
                        {m.total_points}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-amber-300 font-bold">
                        #{m.rank}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Combined Team Activity Feed */}
        <div className="glass-card border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white font-mono">
                Team Activity Feed ({team.transactions.length} events)
              </h3>
            </div>
            <Link to="/leaderboard" className="text-xs text-purple-300 hover:text-purple-200 font-mono">
              Full Leaderboard &rarr;
            </Link>
          </div>

          {team.transactions.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6 font-mono">
              No quiz or offline game scores logged for this team yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {team.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 font-mono font-bold text-indigo-300 text-[10px]">
                        {tx.participant_code}
                      </span>
                      <span className="font-bold text-white">{tx.participant_name}</span>
                    </div>
                    <p className="text-slate-300 mt-1 truncate">{tx.reason}</p>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <span className={`font-bold px-2 py-0.5 rounded border ${tx.points >= 0 ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-rose-400 bg-rose-500/10 border-rose-500/20'}`}>
                      {tx.points >= 0 ? `+${tx.points}` : tx.points} pts
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-1">
                      {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-lg mx-auto my-16 px-4 text-center space-y-5">
        <div className="glass-surface p-8 rounded-3xl border border-white/10 space-y-4">
          <User className="w-10 h-10 text-purple-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Participant Sign-In Required</h2>
          <p className="text-xs text-slate-400">
            Register or sign in with your unique Participant ID to view your personal dashboard, quiz scores, and offline game progress.
          </p>
          <Link
            to="/register"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-bold shadow-lg shadow-purple-600/30"
          >
            Go to Participant Registration
          </Link>
        </div>
      </div>
    );
  }

  const pData = profile;
  const username = pData.username || pData.participant_code;
  const liveLbEntry = leaderboard.find(
    (item) => item.participant_id === pData.id || item.username === username
  );
  const displayRank = liveLbEntry?.rank || pData.rank || '-';
  const displayTotalPoints = liveLbEntry ? liveLbEntry.total_points : (pData.total_points || 0);
  const displayQuizPoints = liveLbEntry ? liveLbEntry.quiz_points : (pData.quiz_points || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Banner: My Profile */}
      <div className="glass-surface rounded-3xl p-6 sm:p-8 border border-white/10 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-purple-600/10 to-pink-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-600 to-pink-500 border border-white/20 flex items-center justify-center text-white font-black text-2xl font-space shadow-xl shadow-purple-600/30">
              {username}
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl font-black text-white tracking-tight">{pData.full_name}</h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  <CheckCircle className="w-3 h-3" />
                  <span>{pData.status || 'Active'}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-400 font-mono">
                <span>Unique Username: <strong className="text-indigo-300">{username}</strong></span>
                <span>•</span>
                <span>{pData.organization || 'VIT Technical Guild'}</span>
                <span>•</span>
                <span>{pData.email}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 bg-white/[0.03] p-4 rounded-2xl border border-white/10">
            <div className="text-right">
              <span className="text-[10px] uppercase font-mono tracking-widest text-slate-400 block">
                Leaderboard Position
              </span>
              <span className="text-2xl sm:text-3xl font-black font-space bg-gradient-to-r from-amber-200 to-amber-400 bg-clip-text text-transparent">
                Rank #{displayRank}
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
              <Trophy className="w-6 h-6" />
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: My Scores (Score Breakdown Cards) */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 font-mono flex items-center gap-2">
            <Award className="w-4 h-4 text-purple-400" />
            <span>My Scores — Participant {username}</span>
          </h3>
          <span className="text-xs text-slate-400 font-mono">Read-Only Participant Verified Ledger</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card p-5 border border-purple-500/30 hover:border-purple-400/50 transition-all">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
              Total Points
            </span>
            <div className="text-3xl font-black font-space text-white">
              {displayTotalPoints}
            </div>
            <span className="text-[10px] text-purple-300/80 font-mono mt-1 block">
              Quiz Points + Offline Points
            </span>
          </div>

          <div className="glass-card p-5 border border-white/10 hover:border-indigo-500/30 transition-all">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
              Leaderboard Rank
            </span>
            <div className="text-3xl font-black font-space text-amber-300">
              #{displayRank}
            </div>
            <span className="text-[10px] text-slate-400 font-mono mt-1 block">
              Across all competitors
            </span>
          </div>

          <div className="glass-card p-5 border border-white/10 hover:border-indigo-500/30 transition-all">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
              Online Quiz
            </span>
            <div className="text-3xl font-black font-space text-indigo-300">
              {displayQuizPoints}
            </div>
            <span className="text-[10px] text-indigo-300/70 font-mono mt-1 block">
              Speed & trivia points
            </span>
          </div>

          <div className="glass-card p-5 border border-white/10 hover:border-emerald-500/30 transition-all">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block mb-1">
              Offline Games
            </span>
            <div className="text-3xl font-black font-space text-emerald-300">
              {pData.game_points ?? pData.offline_points ?? 0}
            </div>
            <span className="text-[10px] text-emerald-300/70 font-mono mt-1 block">
              Dare wheel, Blind.exe, Unknown Object.exe, Pairadox
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Grid: Left = Activity History & Live Leaderboard; Right = QR 2 Badge */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column (2 spans): My Activity & Embedded Live Leaderboard */}
        <div className="lg:col-span-2 space-y-8">
          {/* Section 3: My Activity Feed */}
          <div className="glass-card p-6 border border-white/10 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-purple-400" />
                <h3 className="font-bold text-sm text-white font-space">
                  My Activity Feed
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {history.length} events logged
              </span>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No points activity recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {history.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between text-xs hover:bg-white/[0.04] transition-colors"
                  >
                    <div className="space-y-0.5">
                      <span className="font-semibold text-white block">
                        {tx.reason}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {tx.transaction_type === 'quiz_award' ? 'Online Quiz' : 'Offline Game'} • {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <span className="font-mono font-black text-sm text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                      +{tx.points}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 4: Live Leaderboard (Embedded on Participant Portal) */}
          <div className="glass-card p-6 border border-white/10 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                <h3 className="font-bold text-sm text-white font-space">
                  Live Event Leaderboard
                </h3>
              </div>
              <Link to="/leaderboard" className="text-xs text-purple-300 hover:text-white font-semibold transition-colors">
                Full Rankings &rarr;
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
                <thead className="bg-white/[0.02] text-slate-400 font-mono uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3 w-16">Rank</th>
                    <th className="py-2.5 px-3">Username</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04] text-slate-300 font-mono">
                  {leaderboard.slice(0, 5).map((entry) => {
                    const isMe = (entry.username || entry.participant_code) === username;
                    return (
                      <tr
                        key={entry.participant_id}
                        className={`transition-colors ${
                          isMe
                            ? 'bg-purple-600/20 text-purple-100 font-bold border-l-2 border-l-purple-400'
                            : 'hover:bg-white/[0.02]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-bold">
                          {entry.rank === 1 ? '🥇 1' : entry.rank === 2 ? '🥈 2' : entry.rank === 3 ? '🥉 3' : `#${entry.rank}`}
                        </td>
                        <td className="py-2.5 px-3 text-indigo-300 font-bold">
                          {entry.username || entry.participant_code}
                          {isMe && <span className="ml-1 text-[10px] text-purple-300 font-normal font-sans">(You)</span>}
                        </td>
                        <td className="py-2.5 px-3 font-sans font-medium text-white">
                          {entry.full_name}
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-white">
                          {entry.total_points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column (1 span): Unique Participant ID & Play Online Quiz */}
        <div className="space-y-6">
          <div className="glass-surface rounded-2xl p-6 border border-purple-500/30 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-widest text-purple-300 font-bold">
                Your Unique Participant ID
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(username);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="text-[11px] font-mono text-slate-300 hover:text-white flex items-center gap-1 bg-white/[0.05] px-2 py-1 rounded-md border border-white/10"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy ID'}</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-black/40 border border-white/10 text-center">
              <div className="text-4xl font-black font-space tracking-wider text-white">
                {username}
              </div>
              <div className="text-xs text-slate-400 mt-1">{pData.full_name}</div>
            </div>

            <Link
              to={`/quiz-simulation?act=11111111-1111-1111-1111-111111111111&pid=${pData.id}${
                pData.event_session_id || activeSessionId
                  ? `&sid=${pData.event_session_id || activeSessionId}`
                  : ''
              }`}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white text-xs font-bold shadow-lg shadow-purple-600/30 transition-all flex items-center justify-center gap-2"
            >
              <PlayCircle className="w-4 h-4" />
              <span>Play Online Quiz (10 Questions)</span>
            </Link>
          </div>

          <div className="glass-card p-5 border border-white/10 space-y-3">
            <h4 className="font-bold text-xs text-white uppercase tracking-wider font-mono">
              Offline Games Status
            </h4>
            <div className="space-y-2">
              {offlineGames.map((game) => {
                const isDone = history.some(
                  (tx) =>
                    tx.activity_id === game.id ||
                    (tx.reason || '').toLowerCase().includes(game.title.toLowerCase())
                );
                return (
                  <div
                    key={game.id}
                    className={`flex items-center justify-between p-2.5 rounded-lg border text-xs ${
                      isDone
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                        : 'bg-white/[0.02] border-white/[0.06] text-slate-400'
                    }`}
                  >
                    <span className="font-medium">{game.title}</span>
                    <span className="font-mono text-[10px] font-bold uppercase">
                      {isDone ? '✓ Completed' : 'Pending'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
