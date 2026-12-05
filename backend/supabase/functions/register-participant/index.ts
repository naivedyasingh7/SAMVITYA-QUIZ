import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.3";

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/([a-z0-9-]+\.)?vercel\.app$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("origin") || "";
  const configuredOrigin = Deno.env.get("ALLOWED_ORIGIN") || "";
  const allowed =
    (configuredOrigin && origin === configuredOrigin) ||
    ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
  return {
    "Access-Control-Allow-Origin": allowed ? origin : configuredOrigin || "https://samvitya-quiz.vercel.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
  };
}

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

function findMatchingTeam<
  T extends { team_name?: string | null; team_username?: string | null; leader_email?: string | null }
>(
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
      String(t.leader_email || "").trim().toLowerCase() === rawLower ||
      String(t.team_name || "").trim().toLowerCase() === rawLower
  );
  if (exact || !normInput) return exact || null;

  return teams.find((t) => normalizeTeamKey(String(t.team_name || "")) === normInput) || null;
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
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
          "id, team_name, team_username, team_password, primary_participant_id, leader_name, leader_reg_no, leader_email, team_size, is_active, event_session_id"
        )
        .eq("is_active", true);

      if (teamErr) throw teamErr;

      const team = findMatchingTeam(teamsList || [], cleanInput);

      const passwordMatches = Boolean(team && team.team_password === cleanPass);

      if (!team || !passwordMatches) {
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

    // Only pre-registered Team Login is permitted; open self-registration and passwordless code login are disabled.
    return new Response(
      JSON.stringify({
        success: false,
        error:
          action === "login"
            ? "Passwordless code login is disabled. Please use Team Login with your leader email and team password."
            : "Open registration is disabled. Only pre-registered teams can sign in via Team Login."
      }),
      { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
