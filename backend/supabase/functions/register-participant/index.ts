import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeTeamKey(input: string): string {
  return String(input || "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function findMatchingTeam<T extends { team_name?: string | null; team_username?: string | null }>(
  teams: T[],
  input: string
): T | null {
  const clean = String(input || "").trim();
  if (!clean) return null;
  const rawLower = clean.toLowerCase();
  const normInput = normalizeTeamKey(clean);

  const exact = teams.find(
    (t) =>
      String(t.team_username || "").trim().toLowerCase() === rawLower ||
      String(t.team_name || "").trim().toLowerCase() === rawLower
  );
  if (exact || !normInput) return exact || null;

  return teams.find((t) => normalizeTeamKey(String(t.team_name || "")) === normInput) || null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY secret");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json();
    const action = body.action || "register";

    // Team credential verification without exposing passwords on client REST queries
    if (action === "team_login") {
      const cleanInput = String(body.team_username || body.team_name || "").trim();
      const cleanPass = String(body.team_password || "").trim();
      if (!cleanInput || !cleanPass) {
        return new Response(
          JSON.stringify({ success: false, error: "Team name and password are required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: teamsList, error: teamErr } = await supabase
        .from("teams")
        .select(
          "id, team_name, team_username, team_password, primary_participant_id, leader_name, leader_reg_no, team_size, is_active, event_session_id"
        )
        .eq("is_active", true);

      if (teamErr) throw teamErr;

      const team = findMatchingTeam(teamsList || [], cleanInput);

      if (!team || team.team_password !== cleanPass) {
        return new Response(
          JSON.stringify({ success: false, error: "Invalid team name or password." }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const resolvedSessionId = team.event_session_id || "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
      let primaryParticipantId = team.primary_participant_id || null;

      if (!primaryParticipantId) {
        const { data: linkedPart } = await supabase
          .from("participants")
          .select("id")
          .eq("team_id", team.id)
          .eq("status", "active")
          .limit(1)
          .maybeSingle();

        if (linkedPart?.id) {
          primaryParticipantId = linkedPart.id;
          await supabase
            .from("teams")
            .update({ primary_participant_id: primaryParticipantId })
            .eq("id", team.id);
        }
      }

      const { data: session } = await supabase
        .from("event_sessions")
        .select("*")
        .eq("id", resolvedSessionId)
        .maybeSingle();

      return new Response(
        JSON.stringify({
          success: true,
          team: {
            id: team.id,
            team_name: team.team_name,
            team_username: team.team_username,
            primary_participant_id: primaryParticipantId,
            leader_name: team.leader_name || null,
            leader_reg_no: team.leader_reg_no || null,
            team_size: team.team_size || 1,
            event_session_id: resolvedSessionId
          },
          session
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Returning participant login via participant_code or email (auto-resolves shared session unless optional scope passed)
    if (action === "login") {
      const cleanCodeOrEmail = String(body.code_or_email || "").trim();
      const rawEventPassword = String(body.event_password || "").trim();

      if (!cleanCodeOrEmail) {
        return new Response(
          JSON.stringify({ success: false, error: "Participant code or email is required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      let resolvedSession = null;
      if (rawEventPassword) {
        const hash = await sha256Hex(rawEventPassword);
        const { data: sessionRows, error: rpcErr } = await supabase.rpc(
          "resolve_event_session_by_password_hash",
          { p_hash: hash }
        );
        if (rpcErr) throw rpcErr;
        resolvedSession = Array.isArray(sessionRows) ? sessionRows[0] : sessionRows;
        if (!resolvedSession) {
          return new Response(
            JSON.stringify({ success: false, error: "Invalid event password." }),
            { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      let query = supabase
        .from("participants")
        .select("*")
        .or(`participant_code.ilike.${cleanCodeOrEmail},email.ilike.${cleanCodeOrEmail}`);

      if (resolvedSession?.id) {
        query = query.eq("event_session_id", resolvedSession.id);
      }

      const { data: participant, error: pErr } = await query.maybeSingle();
      if (pErr) throw pErr;
      if (!participant) {
        return new Response(
          JSON.stringify({
            success: false,
            error: resolvedSession
              ? `No participant found for "${cleanCodeOrEmail}" in event ${resolvedSession.event_name}.`
              : `No registered participant found for "${cleanCodeOrEmail}". Please register first.`
          }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!resolvedSession) {
        const sessId = participant.event_session_id || "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        const { data: sRow } = await supabase
          .from("event_sessions")
          .select("*")
          .eq("id", sessId)
          .maybeSingle();
        resolvedSession = sRow;
      }

      return new Response(
        JSON.stringify({ success: true, data: participant, session: resolvedSession }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Default: Register & join shared event session (automatic public session when no event_password is given)
    const { full_name, email, phone, organization, event_password, event_session_id } = body;
    const cleanName = String(full_name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(event_password || "").trim();
    const requestedSessionId = String(event_session_id || "").trim();

    if (!cleanName || !cleanEmail) {
      return new Response(
        JSON.stringify({ success: false, error: "full_name and email are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let session = null;
    if (cleanPass) {
      const passHash = await sha256Hex(cleanPass);
      const { data: matchedSessions, error: sessErr } = await supabase.rpc(
        "resolve_event_session_by_password_hash",
        { p_hash: passHash }
      );
      if (sessErr) throw sessErr;

      session = Array.isArray(matchedSessions) ? matchedSessions[0] : matchedSessions;
      if (!session) {
        return new Response(
          JSON.stringify({ success: false, error: "Invalid event password." }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (requestedSessionId) {
      const { data: explicitSession, error: expErr } = await supabase
        .from("event_sessions")
        .select("*")
        .eq("id", requestedSessionId)
        .maybeSingle();
      if (expErr) throw expErr;
      session = explicitSession;
    }

    if (!session) {
      const { data: defaultSession, error: defErr } = await supabase
        .from("event_sessions")
        .select("*")
        .eq("is_default_public", true)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (defErr) throw defErr;
      session = defaultSession;
    }

    if (!session) {
      const { data: fallbackSession, error: fbErr } = await supabase
        .from("event_sessions")
        .select("*")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (fbErr) throw fbErr;
      session = fallbackSession;
    }

    if (!session) {
      return new Response(
        JSON.stringify({ success: false, error: "No active shared event session configured." }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check existing participant by email
    const { data: existing } = await supabase
      .from("participants")
      .select("*")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (existing) {
      if (existing.event_session_id && existing.event_session_id !== session.id) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "This email is already registered for a different event session. Please use a separate email for this event."
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!existing.event_session_id) {
        await supabase
          .from("participants")
          .update({ event_session_id: session.id })
          .eq("id", existing.id);
        existing.event_session_id = session.id;
      }

      await supabase
        .from("leaderboard")
        .upsert({
          participant_id: existing.id,
          event_session_id: session.id,
          total_points: 0,
          online_points: 0,
          offline_points: 0
        }, { onConflict: "participant_id", ignoreDuplicates: true });

      return new Response(
        JSON.stringify({ success: true, returning: true, data: existing, session }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: codeData, error: seqErr } = await supabase.rpc("next_participant_code");
    if (seqErr) throw seqErr;

    const participantCode = codeData || `P${Math.floor(1000 + Math.random() * 9000)}`;

    // Link optional team if organization matches team_username or team_name within session
    let teamId = null;
    let teamName = organization ? String(organization).trim() : null;
    if (teamName) {
      const { data: sessionTeams } = await supabase
        .from("teams")
        .select("id, team_name, team_username")
        .eq("event_session_id", session.id)
        .eq("is_active", true);
      const matchedTeam = findMatchingTeam(sessionTeams || [], teamName);
      if (matchedTeam) {
        teamId = matchedTeam.id;
        teamName = matchedTeam.team_name;
      }
    }

    const { data: created, error: insertErr } = await supabase
      .from("participants")
      .insert({
        participant_code: participantCode,
        full_name: cleanName,
        email: cleanEmail,
        phone: phone ? String(phone).trim() : null,
        organization: organization ? String(organization).trim() : null,
        team_id: teamId,
        team_name: teamName,
        event_session_id: session.id,
        status: "active"
      })
      .select()
      .single();

    if (insertErr) throw insertErr;

    await supabase
      .from("leaderboard")
      .upsert({
        participant_id: created.id,
        event_session_id: session.id,
        total_points: 0,
        online_points: 0,
        offline_points: 0
      });

    return new Response(
      JSON.stringify({ success: true, returning: false, data: created, session }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
