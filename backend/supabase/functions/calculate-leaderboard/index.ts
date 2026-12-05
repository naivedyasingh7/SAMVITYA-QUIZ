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
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin"
  };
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

    const url = new URL(req.url);
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 100)));
    const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
    let eventSessionId = url.searchParams.get("event_session_id");

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    if (!eventSessionId) {
      const { data: defSession } = await supabase
        .from("event_sessions")
        .select("id")
        .eq("is_default_public", true)
        .limit(1)
        .maybeSingle();
      eventSessionId = defSession?.id || "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    }

    const { data, error } = await supabase
      .from("leaderboard")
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
          status
        )
      `)
      .eq("participants.status", "active")
      .eq("event_session_id", eventSessionId)
      .order("total_points", { ascending: false })
      .order("online_points", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const ranked = (data || []).map((row, idx) => ({
      rank: offset + idx + 1,
      participant_id: row.participant_id,
      event_session_id: row.event_session_id,
      participant_code: row.participants?.participant_code,
      full_name: row.participants?.full_name,
      quiz_points: row.online_points,
      offline_points: row.offline_points,
      total_points: row.total_points,
      last_updated: row.last_updated_at
    }));

    return new Response(
      JSON.stringify({ success: true, event_session_id: eventSessionId, count: ranked.length, data: ranked }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Cache-Control": "no-cache"
        }
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
