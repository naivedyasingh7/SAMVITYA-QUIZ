import React, { createContext, useContext, useState } from 'react';
import { eventStore } from '../../shared/services/eventStore.js';
import { participantService } from '../../features/participant-system/services/participantService.js';
import { sanitizeEmail, sanitizeText } from '@shared/utils/sanitize.js';
import { isLiveSupabaseMode, supabase } from '../../shared/services/supabaseMode.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const AuthContext = createContext(null);

const STORAGE_KEY_ROLE = 'epms_role';
const STORAGE_KEY_USER = 'epms_user';
const STORAGE_KEY_LOCKOUT = 'epms_admin_lockout';

function readEnvAdminUsername() {
  try {
    return import.meta.env.VITE_ADMIN_USERNAME || '';
  } catch {
    return '';
  }
}

function readEnvAdminPassword() {
  try {
    return import.meta.env.VITE_ADMIN_PASSWORD || '';
  } catch {
    return '';
  }
}

// Configured via environment variables with event defaults
const EXPECTED_ADMIN_USERNAME = (readEnvAdminUsername() || 'ADMIN2026').trim();
const EXPECTED_ADMIN_SECRET = readEnvAdminPassword() || 'WRONGPASSWORD2026';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30 * 1000; // 30 seconds brute-force cooldown
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12-hour session expiry

function isSessionValid(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.expiresAt && Date.now() > user.expiresAt) return false;
  if (isLiveSupabaseMode() && user.role === 'participant' && !user.isTeam) {
    if (!UUID_REGEX.test(String(user.id || ''))) {
      return false;
    }
  }
  return true;
}

export function AuthProvider({ children }) {
  const [role, setRoleState] = useState(() => {
    try {
      const savedUser = sessionStorage.getItem(STORAGE_KEY_USER);
      const parsed = savedUser ? JSON.parse(savedUser) : null;
      if (!isSessionValid(parsed)) {
        sessionStorage.removeItem(STORAGE_KEY_ROLE);
        sessionStorage.removeItem(STORAGE_KEY_USER);
        return 'guest';
      }
      return sessionStorage.getItem(STORAGE_KEY_ROLE) || 'guest';
    } catch {
      return 'guest';
    }
  });

  const [currentUser, setCurrentUserState] = useState(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY_USER);
      const parsed = saved ? JSON.parse(saved) : null;
      return isSessionValid(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const setAuthSession = (newRole, newUser) => {
    setRoleState(newRole);
    setCurrentUserState(newUser);
    try {
      if (newRole && newRole !== 'guest' && newUser) {
        const sessionPayload = {
          ...newUser,
          expiresAt: Date.now() + SESSION_TTL_MS
        };
        sessionStorage.setItem(STORAGE_KEY_ROLE, newRole);
        sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(sessionPayload));
      } else {
        sessionStorage.removeItem(STORAGE_KEY_ROLE);
        sessionStorage.removeItem(STORAGE_KEY_USER);
      }
      localStorage.removeItem(STORAGE_KEY_ROLE);
      localStorage.removeItem(STORAGE_KEY_USER);
    } catch (_) { }
  };

  /**
   * Log in as an Administrator.
   * Uses Supabase Auth when VITE_ENABLE_MOCK_DATA === 'false', or local fallback in mock/dev mode.
   */
  const loginAdmin = async ({ username, email, password } = {}) => {
    // Check brute-force lockout
    try {
      const rawLock = localStorage.getItem(STORAGE_KEY_LOCKOUT);
      if (rawLock) {
        const lockState = JSON.parse(rawLock);
        if (lockState.lockedUntil && Date.now() < lockState.lockedUntil) {
          const secs = Math.ceil((lockState.lockedUntil - Date.now()) / 1000);
          throw new Error(`Too many failed attempts. Please wait ${secs}s before retrying.`);
        }
      }
    } catch (err) {
      if (err.message.includes('Too many failed attempts')) throw err;
    }

    const cleanUser = sanitizeText(username || email || '', 64);
    const cleanPass = String(password || '');

    if (!cleanUser || !cleanPass) {
      throw new Error('Admin username/email and password are required.');
    }

    const isLiveSupabase = isLiveSupabaseMode();

    if (isLiveSupabase) {
      if (!cleanUser.includes('@')) {
        throw new Error('Administrator email is required for Supabase sign in.');
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanUser,
        password: cleanPass
      });

      if (error || !data?.user) {
        throw new Error(error?.message || 'Invalid Supabase administrator credentials.');
      }

      const { data: adminRow, error: adminErr } = await supabase
        .from('admins')
        .select('id, full_name, email, role')
        .eq('id', data.user.id)
        .maybeSingle();

      if (adminErr || !adminRow) {
        await supabase.auth.signOut();
        throw new Error('Account is authenticated but not authorized in public.admins.');
      }

      localStorage.removeItem(STORAGE_KEY_LOCKOUT);
      const adminUser = {
        id: adminRow.id,
        name: adminRow.full_name || cleanUser,
        email: adminRow.email,
        username: adminRow.email,
        role: 'admin'
      };
      setAuthSession('admin', adminUser);
      return adminUser;
    }

    const validUser = cleanUser === EXPECTED_ADMIN_USERNAME;
    const validPass = cleanPass === EXPECTED_ADMIN_SECRET;

    if (validUser && validPass) {
      try {
        localStorage.removeItem(STORAGE_KEY_LOCKOUT);
      } catch (_) { }
      const adminUser = {
        id: 'admin-001',
        name: cleanUser,
        username: cleanUser,
        role: 'admin'
      };
      setAuthSession('admin', adminUser);
      return adminUser;
    }

    if (!validUser || !validPass) {
      try {
        const rawLock = localStorage.getItem(STORAGE_KEY_LOCKOUT);
        const lockState = rawLock ? JSON.parse(rawLock) : { attempts: 0, lockedUntil: null };
        const nextAttempts = (lockState.attempts || 0) + 1;
        const lockedUntil = nextAttempts >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_MS : null;
        localStorage.setItem(
          STORAGE_KEY_LOCKOUT,
          JSON.stringify({ attempts: lockedUntil ? 0 : nextAttempts, lockedUntil })
        );
      } catch (_) { }
      throw new Error('Invalid administrator username or password.');
    }

    // Clear lockout on success
    try {
      localStorage.removeItem(STORAGE_KEY_LOCKOUT);
    } catch (_) { }

    const adminUser = {
      id: 'admin-001',
      name: cleanUser,
      username: cleanUser,
      role: 'admin'
    };
    setAuthSession('admin', adminUser);
    return adminUser;
  };

  /**
   * Log in an existing Participant by code or email
   */
  const loginParticipant = async ({ codeOrEmail = '', eventPassword = '' } = {}) => {
    const cleanInput = sanitizeText(codeOrEmail, 128);
    if (!cleanInput) {
      throw new Error('Participant username or email is required.');
    }

    const target = await participantService.login({
      code_or_email: cleanInput,
      ...(eventPassword ? { event_password: String(eventPassword).trim() } : {})
    });
    if (!target) {
      throw new Error(`No registered participant found for "${cleanInput}". Please register first.`);
    }

    const participantUser = {
      id: target.id,
      name: target.full_name,
      email: target.email,
      code: target.username || target.participant_code,
      username: target.username || target.participant_code,
      organization: target.organization,
      track: target.track,
      eventSessionId: target.event_session_id || target.eventSession?.id || null,
      eventName: target.eventSession?.event_name || null,
      role: 'participant'
    };
    setAuthSession('participant', participantUser);
    return participantUser;
  };

  /**
   * Register a new Participant with sequential unique username P00x inside an Event Session
   */
  const registerParticipant = async ({
    fullName,
    email,
    organization = '',
    track = 'General Tech',
    eventSessionId = null,
    eventPassword = ''
  }) => {
    const cleanName = sanitizeText(fullName, 128);
    const cleanEmail = sanitizeEmail(email);
    const cleanOrg = sanitizeText(organization, 128);
    const cleanTrack = sanitizeText(track, 64);

    if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('A valid full name and email address are required.');
    }

    const created = await participantService.register({
      full_name: cleanName,
      email: cleanEmail,
      organization: cleanOrg,
      track: cleanTrack,
      ...(eventSessionId ? { event_session_id: eventSessionId } : {}),
      ...(eventPassword ? { event_password: String(eventPassword).trim() } : {})
    });

    const newParticipant = {
      id: created.id,
      name: created.full_name,
      email: created.email,
      organization: created.organization,
      track: created.track,
      code: created.username || created.participant_code,
      username: created.username || created.participant_code,
      eventSessionId: created.event_session_id || created.eventSession?.id || null,
      eventName: created.eventSession?.event_name || null,
      role: 'participant'
    };
    setAuthSession('participant', newParticipant);
    return newParticipant;
  };

  /**
   * Log in a Team using its unique team name (or code) and password.
   */
  const loginTeam = async ({ teamUsername, password } = {}) => {
    const team = await participantService.loginTeam({ teamUsername, password });
    const teamUser = {
      id: team.primary_participant_id || team.id,
      participantId: team.primary_participant_id || null,
      teamId: team.id,
      teamName: team.team_name,
      teamUsername: team.team_username,
      code: team.team_username,
      name: team.team_name,
      username: team.team_username,
      leaderName: team.leader_name || null,
      leaderRegNo: team.leader_reg_no || null,
      teamSize: team.team_size || 1,
      eventSessionId: team.event_session_id || team.eventSession?.id || null,
      eventName: team.eventSession?.event_name || null,
      isTeam: true,
      role: 'participant'
    };
    setAuthSession('participant', teamUser);
    return teamUser;
  };

  /**
   * Log out current user
   */
  const logout = async () => {
    setAuthSession('guest', null);
    if (isLiveSupabaseMode()) {
      try {
        await supabase.auth.signOut();
      } catch (_) {}
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        role,
        eventSessionId: currentUser?.eventSessionId || null,
        isAdmin: role === 'admin' && isSessionValid(currentUser),
        isParticipant: role === 'participant' && isSessionValid(currentUser),
        isAuthenticated: Boolean(currentUser && role !== 'guest' && isSessionValid(currentUser)),
        loginAdmin,
        loginParticipant,
        loginTeam,
        registerParticipant,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  return useContext(AuthContext);
}
