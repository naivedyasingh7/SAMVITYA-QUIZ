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

function seededRandom(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  const rand = seededRandom(seedStr);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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
    const action = body.action || "submit_result";

    // Fetch sanitized quiz session + questions (WITHOUT correct_index) + persistent attempt/existing submission
    if (action === "get_session_quiz") {
      const requestedSessionId = body.event_session_id || null;
      const participantId = body.participant_id || null;
      const deviceToken = String(body.device_token || "").trim();

      let sessionQuery = supabase.from("event_sessions").select("*");
      if (requestedSessionId) {
        sessionQuery = sessionQuery.eq("id", requestedSessionId);
      } else {
        sessionQuery = sessionQuery.eq("is_default_public", true);
      }
      const { data: session, error: sessErr } = await sessionQuery.maybeSingle();
      if (sessErr) throw sessErr;
      if (!session) {
        return new Response(
          JSON.stringify({ success: false, error: "Event quiz session not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const resolvedActivityId = body.activity_id || session.activity_id || "11111111-1111-1111-1111-111111111111";

      const { data: activity } = await supabase
        .from("activities")
        .select("*")
        .eq("id", resolvedActivityId)
        .maybeSingle();

      // Load active questions WITHOUT correct_index so answers never leak to browser
      const { data: allQuestions, error: qErr } = await supabase
        .from("quiz_questions")
        .select("id, activity_id, prompt, options, points, sort_order")
        .eq("activity_id", resolvedActivityId)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (qErr) throw qErr;

      let servedQuestions = allQuestions || [];
      if (session.quiz_mode !== "admin_paced" && servedQuestions.length > 10) {
        const seedKey = `${session.id}:${participantId || "guest"}:${resolvedActivityId}`;
        servedQuestions = deterministicShuffle(servedQuestions, seedKey).slice(0, 10);
      }

      let attempt = null;
      let existingResult = null;
      let lockedToOtherDevice = false;

      if (participantId) {
        // Check participant belongs to this session and resolve team_id
        const { data: participantRow } = await supabase
          .from("participants")
          .select("id, event_session_id, team_id, participant_code, full_name")
          .eq("id", participantId)
          .maybeSingle();

        if (!participantRow) {
          return new Response(
            JSON.stringify({ success: false, error: "Registered participant record not found" }),
            { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (participantRow.event_session_id && participantRow.event_session_id !== session.id) {
          return new Response(
            JSON.stringify({ success: false, error: "Participant is registered under a different event session." }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const resolvedTeamId = body.team_id || participantRow.team_id || null;

        // 1-chance-per-team check: if ANY member of the team already submitted, block all members
        let resultQuery = supabase
          .from("quiz_results")
          .select("*")
          .eq("event_session_id", session.id)
          .eq("activity_id", resolvedActivityId)
          .eq("completion_status", "completed")
          .order("created_at", { ascending: false })
          .limit(1);

        if (resolvedTeamId) {
          resultQuery = resultQuery.eq("team_id", resolvedTeamId);
        } else {
          resultQuery = resultQuery.eq("participant_id", participantId);
        }
        const { data: completedResult } = await resultQuery.maybeSingle();
        existingResult = completedResult || null;

        // 1-device-per-team lock check on quiz_attempts
        let attemptQuery = supabase
          .from("quiz_attempts")
          .select("*")
          .eq("event_session_id", session.id)
          .eq("activity_id", resolvedActivityId)
          .order("started_at", { ascending: false })
          .limit(1);

        if (resolvedTeamId) {
          attemptQuery = attemptQuery.eq("team_id", resolvedTeamId);
        } else {
          attemptQuery = attemptQuery.eq("participant_id", participantId);
        }
        const { data: existingAttempt } = await attemptQuery.maybeSingle();

        if (existingAttempt) {
          if (
            existingAttempt.device_token &&
            deviceToken &&
            existingAttempt.device_token !== deviceToken
          ) {
            lockedToOtherDevice = true;
            servedQuestions = [];
          } else {
            attempt = existingAttempt;
          }
        } else if (session.status === "live" && !existingResult) {
          // Only lock the attempt to this device once the quiz is actually LIVE
          const { data: createdAttempt, error: createAttErr } = await supabase
            .from("quiz_attempts")
            .insert({
              participant_id: participantId,
              team_id: resolvedTeamId,
              device_token: deviceToken || null,
              activity_id: resolvedActivityId,
              event_session_id: session.id,
              status: "in_progress"
            })
            .select()
            .single();

          if (createAttErr) {
            // Handle race condition if two devices clicked at the exact same millisecond
            if (createAttErr.code === "23505" && resolvedTeamId) {
              const { data: racedAttempt } = await supabase
                .from("quiz_attempts")
                .select("*")
                .eq("event_session_id", session.id)
                .eq("activity_id", resolvedActivityId)
                .eq("team_id", resolvedTeamId)
                .maybeSingle();

              if (racedAttempt && racedAttempt.device_token && deviceToken && racedAttempt.device_token !== deviceToken) {
                lockedToOtherDevice = true;
                servedQuestions = [];
              } else {
                attempt = racedAttempt;
              }
            } else {
              throw createAttErr;
            }
          } else {
            attempt = createdAttempt;
          }
        }
      }

      // Never serve questions while waiting
      if (session.status !== "live") {
        servedQuestions = [];
      }

      return new Response(
        JSON.stringify({
          success: true,
          session,
          activity,
          questions: servedQuestions,
          attempt,
          existing_result: existingResult,
          locked_to_other_device: lockedToOtherDevice
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Default: Submit & validate quiz answers server-side
    const {
      attempt_id,
      participant_id,
      event_session_id,
      activity_id,
      provider = "native",
      external_result_id,
      answers,
      answer_times,
      question_ids,
      raw_score,
      max_score,
      completion_status = "completed",
      metadata = {}
    } = body;

    if (!participant_id || !activity_id) {
      return new Response(
        JSON.stringify({ success: false, error: "participant_id and activity_id are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify participant & session ownership
    const { data: participant, error: pErr } = await supabase
      .from("participants")
      .select("id, event_session_id, team_id, status")
      .eq("id", participant_id)
      .maybeSingle();

    if (pErr || !participant) {
      return new Response(
        JSON.stringify({ success: false, error: "Participant not found in database" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (participant.status !== "active") {
      return new Response(
        JSON.stringify({ success: false, error: "Participant is not active in this event" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const resolvedTeamId = body.team_id || participant.team_id || null;
    const deviceToken = String(body.device_token || "").trim();

    const resolvedSessionId =
      event_session_id || participant.event_session_id || "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

    if (participant.event_session_id && participant.event_session_id !== resolvedSessionId) {
      return new Response(
        JSON.stringify({ success: false, error: "Cross-session submission rejected: participant belongs to a different event." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify session state (waiting / live / ended)
    const { data: session, error: sessErr } = await supabase
      .from("event_sessions")
      .select("*")
      .eq("id", resolvedSessionId)
      .maybeSingle();

    if (sessErr || !session) {
      return new Response(
        JSON.stringify({ success: false, error: "Event session not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (session.status === "waiting") {
      return new Response(
        JSON.stringify({ success: false, error: "Quiz has not started yet. Please wait for the host to start." }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (session.status === "ended") {
      return new Response(
        JSON.stringify({ success: false, error: "This quiz session has ended and no longer accepts answers." }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if leaderboard is locked for this event session
    const { data: lockRow } = await supabase
      .from("winner_declarations")
      .select("is_locked")
      .eq("is_locked", true)
      .or(`event_session_id.eq.${resolvedSessionId},event_session_id.is.null`)
      .limit(1)
      .maybeSingle();

    if (lockRow?.is_locked) {
      return new Response(
        JSON.stringify({ success: false, error: "Leaderboard is locked. Score submissions are closed." }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Enforce 1 chance per team (and 1 device lock) regardless of allow_multiple_attempts
    if (resolvedTeamId) {
      const { data: teamExistingResult } = await supabase
        .from("quiz_results")
        .select("*")
        .eq("event_session_id", resolvedSessionId)
        .eq("team_id", resolvedTeamId)
        .eq("activity_id", activity_id)
        .eq("completion_status", "completed")
        .limit(1)
        .maybeSingle();

      if (teamExistingResult) {
        return new Response(
          JSON.stringify({
            success: false,
            duplicate: true,
            existing_result: teamExistingResult,
            error: "Your team has already submitted the quiz. Only 1 attempt per team is allowed."
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: teamAttempt } = await supabase
        .from("quiz_attempts")
        .select("id, device_token")
        .eq("event_session_id", resolvedSessionId)
        .eq("team_id", resolvedTeamId)
        .eq("activity_id", activity_id)
        .limit(1)
        .maybeSingle();

      if (teamAttempt?.device_token && deviceToken && teamAttempt.device_token !== deviceToken) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "Submission rejected: this team's quiz is locked to a different device."
          }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Prevent duplicate attempts per participant in the same session when allow_multiple_attempts is false
    if (!session.allow_multiple_attempts) {
      const { data: existingForParticipant } = await supabase
        .from("quiz_results")
        .select("*")
        .eq("event_session_id", resolvedSessionId)
        .eq("participant_id", participant_id)
        .eq("activity_id", activity_id)
        .eq("completion_status", "completed")
        .limit(1)
        .maybeSingle();

      if (existingForParticipant) {
        return new Response(
          JSON.stringify({
            success: false,
            duplicate: true,
            existing_result: existingForParticipant,
            error: "You have already submitted your quiz for this session."
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const finalExternalId =
      resolvedTeamId
        ? `TEAM-${resolvedSessionId}-${resolvedTeamId}-${activity_id}`
        : !session.allow_multiple_attempts && provider === "native"
        ? `NATIVE-${resolvedSessionId}-${participant_id}-${activity_id}`
        : (external_result_id || `EXT-${Date.now()}-${Math.floor(Math.random() * 1000)}`);

    // Idempotency check on (activity_id, external_result_id)
    const { data: existingResult } = await supabase
      .from("quiz_results")
      .select("*")
      .eq("activity_id", activity_id)
      .eq("external_result_id", finalExternalId)
      .maybeSingle();

    if (existingResult) {
      return new Response(
        JSON.stringify({ success: true, duplicate: true, quiz_result: existingResult, message: "Result already processed" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: activity } = await supabase
      .from("activities")
      .select("max_points, title")
      .eq("id", activity_id)
      .single();

    const maxPts = Number(activity?.max_points || 100);

    let boundedRaw = 0;
    let safeMaxScore = 100;
    let correctCount = Number(metadata?.correct_answers || 0);
    let gradedServerSide = false;

    const hasAnswersPayload = answers && typeof answers === "object" && !Array.isArray(answers);

    // Server-side grading whenever native quiz or answers object is provided (never trust client raw_score)
    if (provider === "native" || hasAnswersPayload) {
      const { data: allActiveQuestions, error: qFetchErr } = await supabase
        .from("quiz_questions")
        .select("id, options, correct_index, points, sort_order")
        .eq("activity_id", activity_id)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (qFetchErr) throw qFetchErr;

      if (!allActiveQuestions || allActiveQuestions.length === 0) {
        return new Response(
          JSON.stringify({ success: false, error: "No valid active questions found for server-side verification" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: sessRow } = await supabase
        .from("event_sessions")
        .select("quiz_mode")
        .eq("id", resolvedSessionId)
        .maybeSingle();

      let assignedQuestions = allActiveQuestions;
      if (sessRow?.quiz_mode !== "admin_paced" && assignedQuestions.length > 10) {
        const seedKey = `${resolvedSessionId}:${participant_id}:${activity_id}`;
        assignedQuestions = deterministicShuffle(assignedQuestions, seedKey).slice(0, 10);
      }

      let serverEarned = 0;
      let serverMax = 0;
      let serverCorrect = 0;

      for (const q of assignedQuestions) {
        const pts = Number(q.points) || 10;
        serverMax += pts;
        const selectedIdx = (answers || {})[q.id];
        if (
          typeof selectedIdx === "number" &&
          Number.isInteger(selectedIdx) &&
          selectedIdx >= 0 &&
          Array.isArray(q.options) &&
          selectedIdx < q.options.length &&
          selectedIdx === Number(q.correct_index)
        ) {
          const rawElapsed = answer_times && typeof answer_times === "object" ? answer_times[q.id] : undefined;
          const safeElapsed = Number.isFinite(Number(rawElapsed))
            ? Math.max(0, Math.min(10, Number(rawElapsed)))
            : 10;
          const speedEarned =
            safeElapsed <= 5
              ? pts
              : Math.max(0, Math.round(pts - 2 * (safeElapsed - 5) * (pts / 10)));
          serverEarned += speedEarned;
          serverCorrect += 1;
        }
      }

      boundedRaw = serverEarned;
      safeMaxScore = Math.max(1, serverMax);
      correctCount = serverCorrect;
      gradedServerSide = true;
    } else {
      const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (!token) {
        return new Response(
          JSON.stringify({ success: false, error: "External quiz score submission requires admin authentication." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const { data: authData, error: authErr } = await supabase.auth.getUser(token);
      if (authErr || !authData?.user) {
        return new Response(
          JSON.stringify({ success: false, error: "Invalid admin session token." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const { data: adminRow } = await supabase
        .from("admins")
        .select("id, is_active")
        .eq("id", authData.user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (!adminRow) {
        return new Response(
          JSON.stringify({ success: false, error: "Admin privileges required for manual score ingestion." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      safeMaxScore = Math.max(1, Number(max_score || 100));
      boundedRaw = Math.max(0, Math.min(safeMaxScore, Number(raw_score || 0)));
    }

    const awardedPoints = completion_status === "disqualified"
      ? 0
      : Math.round((boundedRaw / safeMaxScore) * maxPts);

    let resolvedAttemptId = crypto.randomUUID();
    if (attempt_id) {
      const { data: existingAtt } = await supabase
        .from("quiz_attempts")
        .select("id, participant_id, team_id")
        .eq("id", attempt_id)
        .maybeSingle();
      if (!existingAtt || existingAtt.participant_id === participant_id || (resolvedTeamId && existingAtt.team_id === resolvedTeamId)) {
        resolvedAttemptId = attempt_id;
      }
    }
    const { error: attErr } = await supabase
      .from("quiz_attempts")
      .upsert({
        id: resolvedAttemptId,
        participant_id,
        team_id: resolvedTeamId,
        device_token: deviceToken || null,
        activity_id,
        event_session_id: resolvedSessionId,
        status: completion_status === "completed" ? "completed" : "abandoned",
        completed_at: new Date().toISOString()
      });

    if (attErr) throw attErr;

    const { data: quizResult, error: resErr } = await supabase
      .from("quiz_results")
      .insert({
        attempt_id: resolvedAttemptId,
        participant_id,
        team_id: resolvedTeamId,
        activity_id,
        event_session_id: resolvedSessionId,
        provider,
        external_result_id: finalExternalId,
        raw_score: boundedRaw,
        max_score: safeMaxScore,
        completion_status,
        answers: hasAnswersPayload ? answers : {},
        submitted_at: new Date().toISOString(),
        metadata: {
          ...(metadata || {}),
          correct_answers: correctCount,
          graded_server_side: gradedServerSide
        }
      })
      .select()
      .single();

    if (resErr) throw resErr;

    const { data: tx, error: txErr } = await supabase
      .from("points_transactions")
      .insert({
        participant_id,
        event_session_id: resolvedSessionId,
        activity_id,
        quiz_result_id: quizResult.id,
        points: awardedPoints,
        transaction_type: "quiz_award",
        reason: `${activity?.title || "Quiz"}: Scored ${boundedRaw}/${safeMaxScore}`
      })
      .select()
      .single();

    if (txErr) throw txErr;

    return new Response(
      JSON.stringify({
        success: true,
        awarded_points: awardedPoints,
        graded_server_side: gradedServerSide,
        quiz_result: quizResult,
        transaction: tx
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
