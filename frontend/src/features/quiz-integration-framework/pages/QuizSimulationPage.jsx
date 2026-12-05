import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { quizService } from '../services/quizService.js';
import { questionBankService } from '../services/questionBankService.js';
import { useAuth } from '../../../shared/hooks/useAuth.js';
import { isLiveSupabaseMode, supabase } from '../../../shared/services/supabaseMode.js';
import { Card } from '../../../shared/components/Card.jsx';
import { Button } from '../../../shared/components/Button.jsx';
import { Trophy, AlertCircle, CheckCircle2, Check, Radio, Clock, ChevronLeft, ChevronRight } from 'lucide-react';

const QUESTION_TIME_LIMIT = 10;

function computeSpeedPoints(basePoints = 10, elapsedSeconds = 0) {
  const safeElapsed = Number.isFinite(Number(elapsedSeconds))
    ? Math.max(0, Math.min(QUESTION_TIME_LIMIT, Number(elapsedSeconds)))
    : QUESTION_TIME_LIMIT;
  if (safeElapsed <= 5) return basePoints;
  const penalty = 2 * (safeElapsed - 5) * (basePoints / 10);
  return Math.max(0, Math.round(basePoints - penalty));
}
const DEVICE_TOKEN_KEY = 'epms_device_token';

function getOrCreateDeviceToken() {
  try {
    let token = localStorage.getItem(DEVICE_TOKEN_KEY);
    if (!token) {
      token =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_TOKEN_KEY, token);
    }
    return token;
  } catch {
    return `dev-${Date.now()}`;
  }
}

export default function QuizSimulationPage() {
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();

  const participantId = currentUser?.participantId || (!currentUser?.isTeam ? currentUser?.id : '') || '';
  const teamId = currentUser?.teamId || null;
  const deviceToken = useRef(getOrCreateDeviceToken()).current;
  const requestedSessionId = searchParams.get('sid') || currentUser?.eventSessionId || null;
  const activityId = searchParams.get('act') || '11111111-1111-1111-1111-111111111111';

  const [sessionState, setSessionState] = useState(null);
  const [attemptId, setAttemptId] = useState(() => searchParams.get('aid') || '');
  const [questions, setQuestions] = useState([]);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [answerTimes, setAnswerTimes] = useState({});
  const [expiredQuestions, setExpiredQuestions] = useState({});
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [timeLeftByQuestion, setTimeLeftByQuestion] = useState({});
  const advanceTimerRef = useRef(null);
  const handleSubmitRef = useRef(null);
  const [isLoadingSession, setIsLoadingSession] = useState(Boolean(participantId));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [lockedToOtherDevice, setLockedToOtherDevice] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [realtimeStatus, setRealtimeStatus] = useState('CONNECTING');

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  const loadSessionQuiz = useCallback(async () => {
    if (!participantId) {
      setIsLoadingSession(false);
      return;
    }

    try {
      const data = await quizService.getSessionQuiz({
        eventSessionId: requestedSessionId,
        participantId,
        teamId,
        deviceToken,
        activityId
      });

      setSessionState(data.session);
      setLockedToOtherDevice(Boolean(data.locked_to_other_device));
      setQuestions(data.questions || []);

      if (data.attempt?.id) {
        setAttemptId(data.attempt.id);
      } else if (!attemptId) {
        setAttemptId(
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`
        );
      }

      if (data.existing_result) {
        setSubmissionResult({
          success: true,
          alreadySubmitted: true,
          data: data.existing_result,
          scoring: {
            points: data.existing_result.awarded_points ?? data.existing_result.raw_score
          }
        });
      }
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err.message || 'Unable to load shared quiz session.');
    } finally {
      setIsLoadingSession(false);
    }
  }, [participantId, requestedSessionId, activityId]);

  useEffect(() => {
    loadSessionQuiz();
  }, [loadSessionQuiz]);

  // Subscribe to shared event_sessions row via Supabase Realtime (start, end, mode, current question)
  useEffect(() => {
    const activeSessionId = sessionState?.id || requestedSessionId;
    if (!participantId || !activeSessionId || !isLiveSupabaseMode() || !supabase?.channel) {
      return undefined;
    }

    let initialized = false;
    const channel = supabase
      .channel(`quiz-session-${activeSessionId}-${Math.random().toString(36).slice(2, 7)}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'event_sessions',
          filter: `id=eq.${activeSessionId}`
        },
        (payload) => {
          if (payload?.new) {
            setSessionState(payload.new);
          }
        }
      )
      .subscribe((status) => {
        setRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          if (initialized) {
            loadSessionQuiz();
          }
          initialized = true;
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [participantId, sessionState?.id, requestedSessionId, loadSessionQuiz]);

  const isAdminPaced = sessionState?.quiz_mode === 'admin_paced';
  const maxIdx = Math.max(0, questions.length - 1);
  const activeQuestionIdx = isAdminPaced
    ? Math.min(maxIdx, Math.max(0, Number(sessionState?.current_question_index) || 0))
    : Math.min(maxIdx, Math.max(0, currentQuestionIdx));
  const activeQuestion = questions.length > 0 ? questions[activeQuestionIdx] : null;
  const answeredCount = Object.keys(selectedAnswers).length;
  const isLastQuestion = questions.length > 0 && activeQuestionIdx === questions.length - 1;
  const activeQuestionId = activeQuestion?.id || null;
  const isCurrentAnswered = Boolean(activeQuestionId && selectedAnswers[activeQuestionId] !== undefined);
  const isCurrentExpired = Boolean(activeQuestionId && expiredQuestions[activeQuestionId]);
  const timeLeft = activeQuestionId
    ? (timeLeftByQuestion[activeQuestionId] ?? QUESTION_TIME_LIMIT)
    : QUESTION_TIME_LIMIT;
  const isQuizActive = Boolean(
    participantId &&
    activeQuestionId &&
    !isLoadingSession &&
    !submissionResult &&
    !isSubmitting &&
    sessionState?.status === 'live'
  );

  // Per-question 10-second countdown persisted across question navigation
  useEffect(() => {
    if (!isQuizActive || isCurrentAnswered || isCurrentExpired) {
      return undefined;
    }

    if (timeLeft <= 0) {
      setExpiredQuestions((exp) => ({ ...exp, [activeQuestionId]: true }));
      if (!isAdminPaced) {
        if (activeQuestionIdx < questions.length - 1) {
          setCurrentQuestionIdx(activeQuestionIdx + 1);
        } else {
          handleSubmitRef.current?.();
        }
      }
      return undefined;
    }

    const timer = setInterval(() => {
      setTimeLeftByQuestion((prevMap) => {
        const current = prevMap[activeQuestionId] ?? QUESTION_TIME_LIMIT;
        return { ...prevMap, [activeQuestionId]: Math.max(0, current - 1) };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isQuizActive, isCurrentAnswered, isCurrentExpired, timeLeft, activeQuestionId, activeQuestionIdx, isAdminPaced, questions.length]);

  if (!participantId) {
    return (
      <div className="max-w-lg mx-auto my-16 px-4">
        <Card className="p-8 text-center space-y-5 border-purple-500/30">
          <AlertCircle className="w-10 h-10 text-purple-400 mx-auto" />
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Participant Registration Required</h2>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Enter your Name and Email on the Registration Portal so your participant profile links to the shared event session and live leaderboard across all devices.
            </p>
          </div>
          <Link to="/register">
            <Button type="button" className="w-full py-2.5 text-xs font-semibold">
              Register / Sign In to Quiz
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const goToQuestion = (targetIdx) => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setCurrentQuestionIdx(Math.min(maxIdx, Math.max(0, targetIdx)));
  };

  const handleSelectAnswer = (qId, optionIdx, questionIdx = activeQuestionIdx) => {
    if (submissionResult || isSubmitting || expiredQuestions[qId]) return;
    const remaining = timeLeftByQuestion[qId] ?? QUESTION_TIME_LIMIT;
    const elapsed = Math.max(0, QUESTION_TIME_LIMIT - remaining);
    setSelectedAnswers((prev) => ({ ...prev, [qId]: optionIdx }));
    setAnswerTimes((prev) => (prev[qId] !== undefined ? prev : { ...prev, [qId]: elapsed }));

    if (!isAdminPaced && questionIdx < questions.length - 1) {
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
      }
      const nextIdx = questionIdx + 1;
      advanceTimerRef.current = setTimeout(() => {
        setCurrentQuestionIdx(nextIdx);
        advanceTimerRef.current = null;
      }, 200);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submissionResult) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    const maxPossiblePoints = questions.reduce((sum, q) => sum + (Number(q.points) || 10), 0) || 100;

    // Only calculate local score when running in offline/mock Vitest mode; live Supabase calculates strictly server-side
    let localRawScore = 0;
    let localCorrectCount = 0;
    if (!isLiveSupabaseMode()) {
      const fullBank = questionBankService.getQuestions(activityId);
      const byId = new Map(fullBank.map((q) => [q.id, q]));
      questions.forEach((q) => {
        const ref = byId.get(q.id) || q;
        const pts = Number(ref.points) || 10;
        if (selectedAnswers[q.id] === ref.correctIndex) {
          localRawScore += computeSpeedPoints(pts, answerTimes[q.id] ?? 0);
          localCorrectCount += 1;
        }
      });
    }

    const rawPayload = {
      attempt_id: attemptId,
      participant_id: participantId,
      team_id: teamId,
      device_token: deviceToken,
      event_session_id: sessionState?.id || requestedSessionId || null,
      activity_id: sessionState?.activity_id || activityId,
      provider: 'native',
      external_result_id: `NATIVE-${sessionState?.id || 'default'}-${participantId}-${attemptId || Date.now()}`,
      answers: selectedAnswers,
      answer_times: answerTimes,
      question_ids: questions.map((q) => q.id),
      raw_score: localRawScore,
      max_score: maxPossiblePoints,
      completion_status: 'completed',
      metadata: {
        correct_answers: localCorrectCount,
        total_questions: questions.length,
        answered_count: Object.keys(selectedAnswers).length,
        engine: 'Native In-House Quiz Platform',
        submitted_at: new Date().toISOString()
      }
    };

    try {
      const response = await quizService.ingestResult(rawPayload, 'native');
      setSubmissionResult(response);
    } catch (err) {
      setErrorMessage(err.message || 'Failed to submit quiz result');
    } finally {
      setIsSubmitting(false);
    }
  };
  handleSubmitRef.current = handleSubmit;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider rounded-md bg-purple-600/20 text-purple-200 border border-purple-500/30">
              {sessionState?.event_name || 'Online Quiz Centre'}
            </span>
            {isLiveSupabaseMode() && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                <Radio className="w-3 h-3" />
                <span>{realtimeStatus === 'SUBSCRIBED' ? 'Live Sync Connected' : 'Syncing Session'}</span>
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-white mt-1.5 tracking-tight">
            {isAdminPaced ? 'Live Host-Controlled Quiz' : `Technical Quiz Challenge (${questions.length || 10} Questions)`}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {isAdminPaced
              ? `Synced Question #${activeQuestionIdx + 1} of ${questions.length}. Server-verified scoring into your shared event leaderboard.`
              : `Question ${questions.length > 0 ? activeQuestionIdx + 1 : 0} of ${questions.length || 10}. Selecting an option automatically moves to the next question.`}
          </p>
        </div>

        <Link
          to="/leaderboard"
          className="text-xs text-slate-300 hover:text-white font-medium px-3.5 py-1.5 border border-white/10 bg-white/[0.04] rounded-md hover:bg-white/[0.08] transition-colors flex items-center gap-1.5 w-fit"
        >
          <Trophy className="w-3.5 h-3.5 stroke-[1.75]" />
          <span>Shared Leaderboard</span>
        </Link>
      </div>

      {/* Session Metadata Card */}
      <div className="glass-surface rounded-xl p-4 text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <span className="text-slate-400 uppercase font-medium block text-[10px] tracking-wider">Participant ID</span>
          <span className="font-mono text-white truncate block mt-0.5" title={participantId}>
            {currentUser?.code || participantId}
          </span>
        </div>
        <div>
          <span className="text-slate-400 uppercase font-medium block text-[10px] tracking-wider">Shared Session ID</span>
          <span className="font-mono text-indigo-300 truncate block mt-0.5" title={sessionState?.id || ''}>
            {sessionState?.event_code || sessionState?.id || 'Loading...'}
          </span>
        </div>
        <div>
          <span className="text-slate-400 uppercase font-medium block text-[10px] tracking-wider">Quiz Progress</span>
          <span className="text-emerald-300 font-mono tabular-nums block mt-0.5 font-semibold">
            {Object.keys(selectedAnswers).length} of {questions.length} Answered
          </span>
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-md text-rose-300 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 stroke-[1.75]" />
          <span>{errorMessage}</span>
        </div>
      )}

      {isLoadingSession ? (
        <Card className="p-10 text-center text-xs text-slate-400 font-mono">
          Connecting to shared Supabase quiz session...
        </Card>
      ) : submissionResult ? (
        /* Personal Result View (Kept distinct from Shared Leaderboard) */
        <Card className="text-center py-12 space-y-6 border-emerald-500/30 bg-emerald-500/[0.02]">
          <div className="flex justify-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 stroke-[1.5]" />
          </div>
          <div>
            <span className="px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {submissionResult.alreadySubmitted ? 'Personal Quiz Result Already Recorded' : 'Personal Result Verified'}
            </span>
            <h2 className="text-xl font-bold text-white tracking-tight mt-2">Quiz Completed</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Your answers have been server-verified and synced to the shared session leaderboard for {sessionState?.event_name || 'your event'}.
            </p>
          </div>

          <div className="inline-flex items-center gap-6 p-5 glass-surface rounded-xl">
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">Your Score</div>
              <div className="text-2xl font-bold text-slate-100 font-mono tabular-nums mt-0.5">
                {submissionResult.data.raw_score} / {submissionResult.data.max_score}
              </div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">Points Credited</div>
              <div className="text-xl font-bold text-indigo-300 font-mono tabular-nums mt-0.5">
                +{submissionResult.scoring?.points ?? submissionResult.data.raw_score} pts
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link to="/leaderboard">
              <Button type="button" className="py-2.5 px-6 font-semibold">
                View Shared Live Leaderboard
              </Button>
            </Link>
            <Link to="/participant/dashboard">
              <Button type="button" variant="secondary" className="py-2.5 px-6 font-semibold">
                My Dashboard
              </Button>
            </Link>
          </div>
        </Card>
      ) : sessionState?.status === 'ended' ? (
        <Card className="text-center py-12 space-y-5 border-white/10">
          <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
          <div>
            <h2 className="text-lg font-bold text-white">Quiz Session Has Ended</h2>
            <p className="text-xs text-slate-400 mt-1">
              The host has closed answer submissions for {sessionState.event_name}. Check the shared leaderboard for final rankings.
            </p>
          </div>
          <Link to="/leaderboard">
            <Button type="button" className="py-2.5 px-6 font-semibold">
              Open Shared Leaderboard
            </Button>
          </Link>
        </Card>
      ) : lockedToOtherDevice ? (
        <Card className="text-center py-12 space-y-4 border-rose-500/30 bg-rose-500/[0.03]">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">Quiz Locked to Another Device</h2>
          <p className="text-xs text-slate-300 max-w-md mx-auto">
            Your team&apos;s quiz attempt is already active on another device. Only <strong>1 device</strong> and <strong>1 attempt</strong> per team is permitted.
          </p>
          <Link to="/participant/dashboard">
            <Button type="button" variant="secondary" className="py-2.5 px-6 font-semibold">
              Return to Team Dashboard
            </Button>
          </Link>
        </Card>
      ) : sessionState?.status !== 'live' ? (
        <Card className="text-center py-12 space-y-4 border-amber-500/30 bg-amber-500/[0.02]">
          <Clock className="w-10 h-10 text-amber-400 mx-auto animate-pulse" />
          <h2 className="text-lg font-bold text-white">Waiting Lobby — Host Will Start Shortly</h2>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            You are connected to shared session <strong>{sessionState?.event_name || 'Protocol Zero'}</strong>. The quiz is currently locked and will start automatically when the Admin enables it.
          </p>
        </Card>
      ) : (
        /* One-by-One Question Form */
        <form onSubmit={handleSubmit} className="space-y-4">
          {!activeQuestion ? (
            <div className="p-12 text-center glass-card border-dashed text-slate-400 text-xs">
              No questions found for this quiz. Admins can author questions in the Admin Quiz Manager.
            </div>
          ) : (
            <>
              {/* Step Progress Bar & Question Tracker */}
              <div className="space-y-2.5 px-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-indigo-300">
                    {isAdminPaced
                      ? `Synced Live Question ${activeQuestionIdx + 1} of ${questions.length}`
                      : `Question ${activeQuestionIdx + 1} of ${questions.length}`}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {answeredCount} / {questions.length} answered
                  </span>
                </div>

                <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.round(((activeQuestionIdx + 1) / questions.length) * 100)}%` }}
                  />
                </div>

                {!isAdminPaced && questions.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {questions.map((item, idx) => {
                      const isCurrent = idx === activeQuestionIdx;
                      const isDone = selectedAnswers[item.id] !== undefined;
                      const isGone = Boolean(expiredQuestions[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => goToQuestion(idx)}
                          className={`w-7 h-7 rounded-md text-[11px] font-mono font-semibold transition-all border ${isCurrent
                              ? 'bg-indigo-500/25 border-indigo-400 text-white shadow-sm'
                              : isDone
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                                : isGone
                                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-400/75 line-through'
                                  : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white hover:border-white/25'
                            }`}
                          title={isGone ? `Question ${idx + 1} (Expired)` : `Go to Question ${idx + 1}`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Active Single Question Card */}
              <Card key={activeQuestion.id} className="space-y-4 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="px-2.5 py-0.5 text-xs font-mono font-semibold rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 shrink-0">
                      Q{activeQuestionIdx + 1}
                    </span>
                    <p className="text-sm font-semibold text-white leading-relaxed">{activeQuestion.prompt}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!isCurrentAnswered && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold tabular-nums px-2.5 py-0.5 rounded-md border ${
                          isCurrentExpired
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                            : timeLeft <= 2
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/40 animate-pulse'
                              : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{isCurrentExpired ? '0s' : `${timeLeft}s`}</span>
                      </span>
                    )}
                    <span className="text-[10px] font-mono tabular-nums bg-white/[0.04] text-slate-300 px-2 py-0.5 rounded-md border border-white/10">
                      {computeSpeedPoints(
                        activeQuestion.points || 10,
                        answerTimes[activeQuestion.id] ?? (QUESTION_TIME_LIMIT - timeLeft)
                      )}/{activeQuestion.points || 10} pts
                    </span>
                  </div>
                </div>

                {/* 5-second countdown bar */}
                {!isCurrentAnswered && (
                  <div className="w-full h-1 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-1000 linear ${
                        isCurrentExpired || timeLeft <= 2 ? 'bg-rose-500' : 'bg-amber-400'
                      }`}
                      style={{ width: `${isCurrentExpired ? 0 : Math.round((timeLeft / QUESTION_TIME_LIMIT) * 100)}%` }}
                    />
                  </div>
                )}

                {isCurrentExpired ? (
                  <div className="p-6 text-center rounded-lg border border-rose-500/25 bg-rose-500/[0.04] space-y-1.5">
                    <p className="text-xs font-mono font-semibold text-rose-300 uppercase tracking-wider">
                      Time&apos;s Up (5s) — Question Gone
                    </p>
                    <p className="text-xs text-slate-400">
                      {isAdminPaced
                        ? 'You did not answer within 5 seconds. Waiting for the host to move to the next question.'
                        : 'This question was not answered within 5 seconds and is no longer available.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1">
                    {activeQuestion.options.map((opt, optIdx) => {
                      const isSelected = selectedAnswers[activeQuestion.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectAnswer(activeQuestion.id, optIdx, activeQuestionIdx)}
                          className={`w-full text-left flex items-center gap-3 p-3.5 border rounded-lg cursor-pointer text-xs sm:text-sm transition-all ${isSelected
                              ? 'border-indigo-400 bg-indigo-500/15 text-white font-medium shadow-[0_0_20px_rgba(99,102,241,0.18)]'
                              : 'border-white/[0.08] hover:border-white/25 text-slate-200 bg-white/[0.02] hover:bg-white/[0.05]'
                            }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${isSelected ? 'border-indigo-400 bg-indigo-500/30' : 'border-slate-500'
                              }`}
                          >
                            {isSelected && <span className="w-2 h-2 rounded-full bg-indigo-300" />}
                          </span>
                          <span className="flex-1">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Step Navigation & Footer Hint */}
                {!isAdminPaced && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-white/[0.06] text-xs">
                    <button
                      type="button"
                      disabled={activeQuestionIdx === 0}
                      onClick={() => goToQuestion(activeQuestionIdx - 1)}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 sm:py-1.5 rounded-md border border-white/10 bg-white/[0.03] text-slate-300 hover:text-white hover:bg-white/[0.07] disabled:opacity-30 disabled:pointer-events-none transition-colors w-full sm:w-auto"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </button>

                    {!isLastQuestion ? (
                      selectedAnswers[activeQuestion.id] !== undefined || isCurrentExpired ? (
                        <button
                          type="button"
                          onClick={() => goToQuestion(activeQuestionIdx + 1)}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 sm:py-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20 transition-colors font-medium w-full sm:w-auto"
                        >
                          <span>Next Question</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[11px] font-mono text-slate-400 text-center sm:text-right">
                          Answer within {timeLeft}s or question expires
                        </span>
                      )
                    ) : (
                      <span className="text-[11px] font-mono text-emerald-300 text-center sm:text-right">
                        Final Question — Submit when ready
                      </span>
                    )}
                  </div>
                )}
              </Card>

              {(isLastQuestion || answeredCount + Object.keys(expiredQuestions).length >= questions.length || isAdminPaced) && (
                <Button
                  type="submit"
                  disabled={isSubmitting || (answeredCount === 0 && Object.keys(expiredQuestions).length === 0)}
                  variant="emerald"
                  className="w-full py-2.5 text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2]" />
                  <span>
                    {isSubmitting
                      ? 'Verifying & Grading on Server...'
                      : `Submit Quiz Answers (${answeredCount}/${questions.length})`}
                  </span>
                </Button>
              )}
            </>
          )}
        </form>
      )}
    </div>
  );
}
