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

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ success: false, error: "Method not allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY secret");
    }

    const authHeader = req.headers.get("authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ success: false, error: "Unauthorized: Bearer token required" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = authHeader.slice("Bearer ".length).trim();
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: authData, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !authData?.user) {
      return new Response(
        JSON.stringify({ success: false, error: "Unauthorized: Invalid or expired admin session" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: adminRow, error: adminErr } = await supabase
      .from("admins")
      .select("id, role, is_active")
      .eq("id", authData.user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (adminErr || !adminRow) {
      return new Response(
        JSON.stringify({ success: false, error: "Forbidden: Active administrator privileges required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const action = body.action || "award_points";

    if (action === "list_sessions") {
      const { data, error } = await supabase
        .from("event_sessions")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, sessions: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "list_teams") {
      const [{ data: teamsData, error: teamsErr }, { data: lbData, error: lbErr }] = await Promise.all([
        supabase
          .from("teams")
          .select(
            "id, team_name, team_username, leader_name, leader_reg_no, leader_email, team_size, is_active, primary_participant_id, event_session_id, created_at"
          )
          .eq("is_active", true)
          .order("team_username", { ascending: true }),
        supabase
          .from("leaderboard")
          .select("participant_id, total_points, online_points, offline_points")
      ]);
      if (teamsErr) throw teamsErr;
      if (lbErr) throw lbErr;

      const lbMap = new Map((lbData || []).map((row) => [row.participant_id, row]));
      const teams = (teamsData || []).map((t) => {
        const lb = t.primary_participant_id ? lbMap.get(t.primary_participant_id) : null;
        return {
          ...t,
          total_points: lb?.total_points || 0,
          quiz_points: lb?.online_points || 0,
          offline_points: lb?.offline_points || 0
        };
      });

      return new Response(JSON.stringify({ success: true, teams }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "create_session") {
      const {
        event_name,
        event_password,
        activity_id = "11111111-1111-1111-1111-111111111111",
        quiz_mode = "self_paced",
        allow_multiple_attempts = false
      } = body;

      const cleanName = String(event_name || "").trim();
      const cleanPass = String(event_password || "").trim();
      if (!cleanName || !cleanPass) {
        throw new Error("event_name and event_password are required");
      }

      const eventCode =
        cleanName
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 32) +
        "-" +
        Math.floor(100 + Math.random() * 900);

      const { data: session, error: createErr } = await supabase
        .from("event_sessions")
        .insert({
          event_code: eventCode,
          event_name: cleanName.slice(0, 128),
          activity_id,
          status: "waiting",
          quiz_mode,
          allow_multiple_attempts: Boolean(allow_multiple_attempts),
          is_default_public: false
        })
        .select()
        .single();

      if (createErr) throw createErr;

      const passHash = await sha256Hex(cleanPass);
      const { error: pwErr } = await supabase.rpc("set_event_session_password", {
        p_session_id: session.id,
        p_hash: passHash
      });
      if (pwErr) throw pwErr;

      return new Response(JSON.stringify({ success: true, session }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "update_session_state") {
      const { session_id, status, quiz_mode, current_question_index, allow_multiple_attempts } = body;
      if (!session_id) throw new Error("session_id is required");

      const updates: Record<string, unknown> = {};
      if (status && ["waiting", "live", "ended"].includes(status)) {
        updates.status = status;
        if (status === "live") updates.started_at = new Date().toISOString();
        if (status === "ended") updates.ended_at = new Date().toISOString();
      }
      if (quiz_mode && ["self_paced", "admin_paced"].includes(quiz_mode)) {
        updates.quiz_mode = quiz_mode;
      }
      if (typeof current_question_index === "number" && current_question_index >= 0) {
        updates.current_question_index = Math.floor(current_question_index);
      }
      if (typeof allow_multiple_attempts === "boolean") {
        updates.allow_multiple_attempts = allow_multiple_attempts;
      }

      const { data, error } = await supabase
        .from("event_sessions")
        .update(updates)
        .eq("id", session_id)
        .select()
        .single();

      if (error) throw error;
      return new Response(JSON.stringify({ success: true, session: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "reset_quiz_data") {
      await supabase.from("quiz_results").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("quiz_attempts").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("points_transactions").delete().eq("transaction_type", "quiz_award");

      const { data: lbRows } = await supabase
        .from("leaderboard")
        .select("participant_id, offline_points");

      if (Array.isArray(lbRows) && lbRows.length > 0) {
        for (const row of lbRows) {
          const offlinePts = Number(row.offline_points) || 0;
          await supabase
            .from("leaderboard")
            .update({ online_points: 0, total_points: offlinePts, last_updated_at: new Date().toISOString() })
            .eq("participant_id", row.participant_id);
        }
      }

      await supabase
        .from("event_sessions")
        .update({ status: "waiting", current_question_index: 0 })
        .neq("id", "00000000-0000-0000-0000-000000000000");

      return new Response(JSON.stringify({ success: true, message: "All quiz data reset." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "list_questions") {
      const activityId = body.activity_id || "11111111-1111-1111-1111-111111111111";
      const { data, error } = await supabase
        .from("quiz_questions")
        .select("*")
        .eq("activity_id", activityId)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, questions: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "upsert_question") {
      const {
        id,
        activity_id = "11111111-1111-1111-1111-111111111111",
        prompt,
        options,
        correct_index = 0,
        points = 10
      } = body;
      if (!prompt || !Array.isArray(options) || options.length < 2) {
        throw new Error("Question prompt and at least 2 options are required");
      }
      const qId = id || `q-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const { data, error } = await supabase
        .from("quiz_questions")
        .upsert({
          id: qId,
          activity_id,
          prompt: String(prompt).trim(),
          options,
          correct_index: Number(correct_index) || 0,
          points: Number(points) || 10,
          is_active: true
        })
        .select()
        .single();
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, question: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "delete_question") {
      const { id } = body;
      if (!id) throw new Error("Question id is required");
      const { error } = await supabase
        .from("quiz_questions")
        .update({ is_active: false })
        .eq("id", id);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "list_all_activities") {
      const { data, error } = await supabase
        .from("activities")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, activities: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "create_activity") {
      const { title, description = "", activity_type = "offline_game", max_points = 100 } = body;
      if (!title) throw new Error("Activity title is required");
      const { data, error } = await supabase
        .from("activities")
        .insert({
          title: String(title).trim().slice(0, 128),
          description: String(description || "").trim().slice(0, 512),
          activity_type,
          max_points: Number(max_points) || 100,
          is_active: true
        })
        .select()
        .single();
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, activity: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "toggle_activity") {
      const { id } = body;
      const { data: current, error: fetchErr } = await supabase
        .from("activities")
        .select("is_active")
        .eq("id", id)
        .single();
      if (fetchErr) throw fetchErr;
      const { data, error } = await supabase
        .from("activities")
        .update({ is_active: !current.is_active })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, activity: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "declare_winners") {
      const {
        title = "samVITya 2026 Grand Championship Winners",
        winners_snapshot = [],
        event_session_id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
      } = body;
      const { data, error } = await supabase
        .from("winner_declarations")
        .insert({
          title,
          winners_snapshot,
          event_session_id,
          is_locked: true
        })
        .select()
        .single();
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, declaration: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "unlock_leaderboard") {
      const { event_session_id } = body;
      let query = supabase
        .from("winner_declarations")
        .update({ is_locked: false })
        .eq("is_locked", true);
      if (event_session_id) {
        query = query.eq("event_session_id", event_session_id);
      }
      const { error } = await query;
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Default action: award_points
    const {
      participant_id,
      team_id = null,
      activity_id = null,
      event_session_id = null,
      points,
      transaction_type = "offline_award",
      reason = "Admin points adjustment"
    } = body;

    let resolvedParticipantId = participant_id || null;
    if (!resolvedParticipantId && team_id) {
      const { data: teamRow } = await supabase
        .from("teams")
        .select("primary_participant_id")
        .eq("id", team_id)
        .maybeSingle();
      resolvedParticipantId = teamRow?.primary_participant_id || null;
    }

    if (!resolvedParticipantId || typeof points !== "number" || Number.isNaN(points)) {
      return new Response(
        JSON.stringify({ success: false, error: "participant_id (or team_id) and valid numeric points are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: partRow } = await supabase
      .from("participants")
      .select("event_session_id")
      .eq("id", resolvedParticipantId)
      .maybeSingle();

    const resolvedSessionId =
      event_session_id || partRow?.event_session_id || "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

    const boundedPoints = Math.max(-500, Math.min(1000, Math.round(points)));
    const allowedTypes = ["quiz_award", "offline_award", "bonus", "deduction", "manual_correction"];
    const sqlType = allowedTypes.includes(transaction_type) ? transaction_type : "offline_award";

    const { data, error } = await supabase
      .from("points_transactions")
      .insert({
        participant_id: resolvedParticipantId,
        activity_id: activity_id || null,
        event_session_id: resolvedSessionId,
        points: boundedPoints,
        transaction_type: sqlType,
        reason: String(reason || "Points adjustment").slice(0, 256)
      })
      .select()
      .single();

    if (error) throw error;

    return new Response(
      JSON.stringify({ success: true, transaction: data }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
