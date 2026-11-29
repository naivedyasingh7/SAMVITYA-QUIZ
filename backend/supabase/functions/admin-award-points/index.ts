import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-user",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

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

    const adminUser = req.headers.get("x-admin-user") || "";
    if (adminUser !== "ADMIN2026") {
      return new Response(
        JSON.stringify({ success: false, error: "Unauthorized: Valid admin header required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const action = body.action || "award_points";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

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
      const { title = "samVITya 2026 Grand Championship Winners", winners_snapshot = [] } = body;
      const { data, error } = await supabase
        .from("winner_declarations")
        .insert({
          title,
          winners_snapshot,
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
      const { error } = await supabase
        .from("winner_declarations")
        .update({ is_locked: false })
        .eq("is_locked", true);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Default action: award_points
    const {
      participant_id,
      activity_id = null,
      points,
      transaction_type = "offline_award",
      reason = "Admin points adjustment"
    } = body;

    if (!participant_id || typeof points !== "number" || Number.isNaN(points)) {
      return new Response(
        JSON.stringify({ success: false, error: "participant_id and valid numeric points are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const boundedPoints = Math.max(-500, Math.min(1000, Math.round(points)));
    const allowedTypes = ["quiz_award", "offline_award", "bonus", "deduction", "manual_correction"];
    const sqlType = allowedTypes.includes(transaction_type) ? transaction_type : "offline_award";

    const { data, error } = await supabase
      .from("points_transactions")
      .insert({
        participant_id,
        activity_id: activity_id || null,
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
