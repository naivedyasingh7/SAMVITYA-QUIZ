import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../../shared/hooks/useAuth.js';
import { getSupabaseConnectionDiagnostics } from '../../../shared/services/supabaseMode.js';
import { Button } from '../../../shared/components/Button.jsx';
import { Card } from '../../../shared/components/Card.jsx';
import { Users, AlertCircle, Lock } from 'lucide-react';

export default function RegisterPage() {
  const [teamUsername, setTeamUsername] = useState('');
  const [teamPassword, setTeamPassword] = useState('');

  const supabaseDiag = getSupabaseConnectionDiagnostics();
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const { loginTeam, currentUser, isAdmin } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (currentUser) {
      navigate(isAdmin ? '/admin/dashboard' : '/participant/dashboard', { replace: true });
    }
  }, [currentUser, isAdmin, navigate]);

  const handleTeamLoginSubmit = async (e) => {
    e?.preventDefault();
    setError(null);
    if (!teamUsername.trim() || !teamPassword.trim()) {
      setError("Please enter your Team Leader's Email (or Team ID) and Team Password.");
      return;
    }

    setIsLoading(true);
    try {
      await loginTeam({
        teamUsername: teamUsername.trim(),
        password: teamPassword.trim()
      });
      navigate('/participant/dashboard');
    } catch (err) {
      setError(err.message || 'Invalid team credentials');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-14 px-4">
      <Card className="p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-1">
            <Users className="w-8 h-8 text-purple-300 stroke-[1.5]" />
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">Team Sign In</h2>
          <p className="text-xs text-slate-400">
            Sign in using your Team Leader&apos;s registered email (or Team ID) and the password sent to you.
          </p>
        </div>

        {typeof window !== 'undefined' && !supabaseDiag.isLive && !supabaseDiag.isVitest && (
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-md text-[11px] font-mono text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Offline Browser Mode ({supabaseDiag.reason}). Set <strong>VITE_SUPABASE_URL</strong> &amp; <strong>VITE_SUPABASE_ANON_KEY</strong> to connect live.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-md text-xs text-rose-300 font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 stroke-[1.75]" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleTeamLoginSubmit} className="space-y-4 text-xs" autoComplete="off">
          <div>
            <label className="block font-medium text-slate-300 uppercase tracking-wider mb-1.5 text-[11px]">
              Leader&apos;s Registered Email (or Team ID)
            </label>
            <input
              type="text"
              required
              value={teamUsername}
              onChange={(e) => setTeamUsername(e.target.value)}
              placeholder="leader@vitbhopal.ac.in or T001"
              className="glass-input w-full px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-300 uppercase tracking-wider mb-1.5 text-[11px]">
              Team Password
            </label>
            <input
              type="password"
              required
              value={teamPassword}
              onChange={(e) => setTeamPassword(e.target.value)}
              placeholder="••••••••••••"
              className="glass-input w-full px-3 py-2 text-xs font-mono"
            />
          </div>

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{isLoading ? 'Verifying Team...' : 'Sign In to Team Dashboard'}</span>
          </Button>
        </form>

        <div className="pt-4 border-t border-white/[0.08] text-center text-xs text-slate-400">
          Are you an event staff member or admin?{' '}
          <Link to="/admin/login" className="text-indigo-400 hover:text-indigo-300 font-medium underline transition-colors">
            Admin Login Portal
          </Link>
        </div>
      </Card>
    </div>
  );
}
