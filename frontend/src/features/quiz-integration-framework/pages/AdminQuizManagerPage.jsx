import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { quizService } from '../services/quizService.js';
import { questionBankService } from '../services/questionBankService.js';
import { QuizCsvManualIngest } from '../components/QuizCsvManualIngest.jsx';
import { isLiveSupabaseMode, supabase } from '../../../shared/services/supabaseMode.js';
import { Card } from '../../../shared/components/Card.jsx';
import { Button } from '../../../shared/components/Button.jsx';
import { Play, Plus, Check, Edit3, Trash2, X, FileText, RotateCcw, AlertCircle, FileSpreadsheet, Radio, ChevronLeft, ChevronRight, Square } from 'lucide-react';

export default function AdminQuizManagerPage() {
  const [activeTab, setActiveTab] = useState('questions'); // 'questions' | 'ingest'
  const [activities] = useState(questionBankService.getActivities());
  const [selectedActivity, setSelectedActivity] = useState('11111111-1111-1111-1111-111111111111');
  const [questions, setQuestions] = useState([]);

  // Shared Event Session Control State
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  const [showCreateSession, setShowCreateSession] = useState(false);
  const [newEventName, setNewEventName] = useState('');
  const [newEventPassword, setNewEventPassword] = useState('');

  // Form State for creating/editing a question
  const [prompt, setPrompt] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctIndex, setCorrectIndex] = useState(0);
  const [points, setPoints] = useState(10);
  const [editingId, setEditingId] = useState(null);
  const [notification, setNotification] = useState(null);

  const loadQuestions = useCallback(async () => {
    try {
      const list = await quizService.listAdminQuestions(selectedActivity);
      setQuestions(list || []);
    } catch (err) {
      setNotification({ type: 'error', message: err.message || 'Failed to load questions' });
    }
  }, [selectedActivity]);

  const loadSessions = useCallback(async () => {
    if (!isLiveSupabaseMode()) return;
    try {
      const list = await quizService.listEventSessions();
      setSessions(list || []);
      if (list.length > 0 && !list.some((s) => s.id === selectedSessionId)) {
        setSelectedSessionId(list[0].id);
      }
    } catch (err) {
      console.warn('Session list error:', err.message);
    }
  }, [selectedSessionId]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    loadSessions();
    if (!isLiveSupabaseMode() || !supabase?.channel) return undefined;
    const channel = supabase
      .channel(`admin-event-sessions-sync-${Math.random().toString(36).slice(2, 7)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_sessions' },
        () => loadSessions()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadSessions]);

  const activeSession = sessions.find((s) => s.id === selectedSessionId) || null;

  const handleUpdateSession = async (patch) => {
    if (!activeSession) return;
    try {
      const updated = await quizService.updateEventSessionState({
        session_id: activeSession.id,
        ...patch
      });
      setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setNotification({ type: 'success', text: undefined, message: `Updated live session state (${updated.status}, ${updated.quiz_mode}).` });
      setTimeout(() => setNotification(null), 2500);
    } catch (err) {
      setNotification({ type: 'error', message: err.message });
    }
  };

  const handleResetQuizData = async () => {
    if (!window.confirm('Reset ALL quiz attempts, quiz results, and online quiz points for every team? Offline game points will be preserved.')) {
      return;
    }
    try {
      await quizService.resetQuizData();
      await loadSessions();
      setNotification({ type: 'success', message: 'All quiz attempts, results, and online quiz scores have been reset.' });
      setTimeout(() => setNotification(null), 4000);
    } catch (err) {
      setNotification({ type: 'error', message: err.message || 'Failed to reset quiz data' });
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!newEventName.trim() || !newEventPassword.trim()) return;
    try {
      const created = await quizService.createEventSession({
        event_name: newEventName.trim(),
        event_password: newEventPassword.trim(),
        activity_id: '11111111-1111-1111-1111-111111111111'
      });
      await loadSessions();
      if (created?.id) setSelectedSessionId(created.id);
      setNewEventName('');
      setNewEventPassword('');
      setShowCreateSession(false);
      setNotification({ type: 'success', message: `Created isolated event session "${created.event_name}".` });
    } catch (err) {
      setNotification({ type: 'error', message: err.message });
    }
  };

  const resetForm = () => {
    setPrompt('');
    setOptionA('');
    setOptionB('');
    setOptionC('');
    setOptionD('');
    setCorrectIndex(0);
    setPoints(10);
    setEditingId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || !optionA.trim() || !optionB.trim()) {
      setNotification({ type: 'error', message: 'Question prompt and at least Options A & B are required.' });
      return;
    }

    const options = [optionA.trim(), optionB.trim()];
    if (optionC.trim()) options.push(optionC.trim());
    if (optionD.trim()) options.push(optionD.trim());

    if (correctIndex >= options.length) {
      setNotification({ type: 'error', message: 'Selected correct answer option does not exist.' });
      return;
    }

    try {
      await quizService.upsertAdminQuestion({
        id: editingId || undefined,
        activityId: selectedActivity,
        prompt: prompt.trim(),
        options,
        correctIndex,
        points: Number(points)
      });

      setNotification({
        type: 'success',
        message: editingId ? 'Question updated in Supabase.' : 'New question created in Supabase for all devices.'
      });
      resetForm();
      await loadQuestions();
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      setNotification({ type: 'error', message: err.message || 'Operation failed' });
    }
  };

  const handleEdit = (q) => {
    setEditingId(q.id);
    setPrompt(q.prompt);
    setOptionA(q.options[0] || '');
    setOptionB(q.options[1] || '');
    setOptionC(q.options[2] || '');
    setOptionD(q.options[3] || '');
    setCorrectIndex(q.correctIndex ?? q.correct_index ?? 0);
    setPoints(q.points || 10);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this question?')) {
      await quizService.deleteAdminQuestion(id);
      await loadQuestions();
      setNotification({ type: 'success', message: 'Question removed.' });
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleResetDefaults = () => {
    if (window.confirm('Reset local fallback questions to default sample questions?')) {
      questionBankService.resetToDefault();
      loadQuestions();
    }
  };

  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-semibold rounded-md bg-white/[0.06] text-slate-300 border border-white/10">
              Admin Access Active
            </span>
            <span className="text-xs text-slate-400 font-medium">Phase 3 • Quiz Framework</span>
          </div>
          <h1 className="text-xl font-bold text-white mt-1.5 tracking-tight">Quiz Question & Score Operations</h1>
          <p className="text-xs text-slate-400">
            Author native questions, or import external quiz scores via CSV and manual score entry into the verified points ledger.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleResetQuizData}
            className="px-3.5 py-2 text-xs font-semibold bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 rounded-md border border-rose-500/40 transition-colors flex items-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5 stroke-[1.75]" />
            <span>Reset Quiz Data</span>
          </button>
          <Link
            to="/quiz-session"
            className="px-3.5 py-2 text-xs font-medium bg-white/[0.05] hover:bg-white/[0.09] text-white rounded-md border border-white/10 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] transition-colors flex items-center gap-2"
          >
            <Play className="w-3.5 h-3.5 stroke-[1.75]" />
            <span>Test Quiz as Participant</span>
          </Link>
        </div>
      </div>

      {/* Live Event Session Controller (Realtime Sync across all Participant Devices) */}
      {isLiveSupabaseMode() && (
        <div className="glass-surface p-4 rounded-xl border border-indigo-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-white">
                Shared Live Event Session Control
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="glass-input px-3 py-1.5 text-xs bg-slate-900 text-white"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                    {s.event_name} ({s.status.toUpperCase()})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowCreateSession((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-slate-200 font-semibold"
              >
                {showCreateSession ? 'Close' : '+ New Event Session'}
              </button>
            </div>
          </div>

          {showCreateSession && (
            <form onSubmit={handleCreateSession} className="flex flex-wrap items-end gap-2 pt-2 border-t border-white/[0.06] text-xs">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[10px] font-mono text-slate-400 uppercase mb-1">Event Name</label>
                <input
                  type="text"
                  required
                  value={newEventName}
                  onChange={(e) => setNewEventName(e.target.value)}
                  placeholder="e.g. Finals Round 2"
                  className="glass-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex-1 min-w-[160px]">
                <label className="block text-[10px] font-mono text-slate-400 uppercase mb-1">Shared Event Password</label>
                <input
                  type="text"
                  required
                  value={newEventPassword}
                  onChange={(e) => setNewEventPassword(e.target.value)}
                  placeholder="e.g. FINALS2026"
                  className="glass-input w-full px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <Button type="submit" className="px-4 py-1.5 text-xs font-semibold">
                Create Session
              </Button>
            </form>
          )}

          {activeSession && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateSession({ status: 'waiting' })}
                  className={`px-3 py-1.5 rounded-lg border font-semibold ${activeSession.status === 'waiting'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-white/[0.04] border-white/10 text-slate-300'
                    }`}
                >
                  Waiting Lobby
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateSession({ status: 'live' })}
                  className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1 ${activeSession.status === 'live'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-white/[0.04] border-white/10 text-slate-300'
                    }`}
                >
                  <Play className="w-3 h-3" />
                  <span>Start Live Quiz</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateSession({ status: 'ended' })}
                  className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1 ${activeSession.status === 'ended'
                      ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-white/[0.04] border-white/10 text-slate-300'
                    }`}
                >
                  <Square className="w-3 h-3" />
                  <span>End Quiz</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={activeSession.quiz_mode}
                  onChange={(e) => handleUpdateSession({ quiz_mode: e.target.value })}
                  className="glass-input px-2.5 py-1.5 text-xs bg-slate-900 text-white"
                >
                  <option value="self_paced">Self-Paced (10 Random)</option>
                  <option value="admin_paced">Admin-Paced Live Sync</option>
                </select>

                {activeSession.quiz_mode === 'admin_paced' && (
                  <div className="flex items-center gap-1.5 bg-white/[0.04] px-2 py-1 rounded-lg border border-white/10">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSession({
                          current_question_index: Math.max(0, (activeSession.current_question_index || 0) - 1)
                        })
                      }
                      className="p-1 text-slate-300 hover:text-white"
                      title="Previous Question"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-[11px] text-indigo-300 font-bold">
                      Q{(activeSession.current_question_index || 0) + 1}/{questions.length || 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSession({
                          current_question_index: Math.min(
                            Math.max(0, questions.length - 1),
                            (activeSession.current_question_index || 0) + 1
                          )
                        })
                      }
                      className="p-1 text-slate-300 hover:text-white"
                      title="Next Question"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode Tabs */}
      <div className="flex bg-white/[0.03] p-1 rounded-xl border border-white/[0.08] text-xs font-medium max-w-md">
        <button
          type="button"
          onClick={() => setActiveTab('questions')}
          className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors ${activeTab === 'questions'
              ? 'bg-purple-600/30 text-white border border-purple-500/40 shadow-sm font-semibold'
              : 'text-slate-400 hover:text-white'
            }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Question Bank & Builder</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ingest')}
          className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors ${activeTab === 'ingest'
              ? 'bg-indigo-600/30 text-white border border-indigo-500/40 shadow-sm font-semibold'
              : 'text-slate-400 hover:text-white'
            }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>CSV Import & Manual Entry</span>
        </button>
      </div>

      {activeTab === 'ingest' ? (
        <QuizCsvManualIngest />
      ) : (
        <>
          {/* Activity Filter & Stats Bar */}
          <div className="glass-surface p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-300 uppercase tracking-wider">
                Quiz Activity
              </label>
              <select
                value={selectedActivity}
                onChange={(e) => setSelectedActivity(e.target.value)}
                className="glass-input text-xs px-3 py-1.5 text-white font-medium bg-slate-900/90 outline-none"
              >
                {activities.map((act) => (
                  <option key={act.id} value={act.id} className="bg-slate-900 text-white">
                    {act.title} ({act.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-5 text-xs">
              <div>
                <span className="text-slate-400">Questions: </span>
                <span className="font-mono font-medium text-white tabular-nums">{questions.length}</span>
              </div>
              <div>
                <span className="text-slate-400">Total Points: </span>
                <span className="font-mono font-medium text-indigo-300 tabular-nums">{totalPoints} pts</span>
              </div>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="text-[11px] text-slate-400 hover:text-slate-200 transition-colors flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3 stroke-[1.75]" />
                <span>Reset Defaults</span>
              </button>
            </div>
          </div>

          {/* Notification Banner */}
          {notification && (
            <div
              className={`p-3.5 rounded-md text-xs font-medium border flex items-center justify-between transition-colors ${notification.type === 'error'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                }`}
            >
              <div className="flex items-center gap-2">
                {notification.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 stroke-[1.75]" />
                ) : (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 stroke-[2]" />
                )}
                <span>{notification.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotification(null)}
                className="ml-4 text-slate-400 hover:text-white p-0.5 rounded transition-colors"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5 stroke-[1.75]" />
              </button>
            </div>
          )}

          {/* Main Grid: Form on Left (5 cols), Question List on Right (7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Question Form */}
            <div className="lg:col-span-5 space-y-6">
              <Card title={editingId ? 'Edit Quiz Question' : 'Add New Question & Answers'}>
                <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-medium text-slate-300 uppercase tracking-wider mb-1.5 text-[11px]">
                      Question Prompt *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="e.g. Which data structure operates on a FIFO basis?"
                      className="glass-input w-full px-3 py-2 text-xs"
                    />
                  </div>

                  {/* Options */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block font-medium text-slate-300 uppercase tracking-wider text-[11px]">
                        Answer Options
                      </label>
                      <span className="text-[10px] text-slate-400">Select correct option radio</span>
                    </div>

                    {/* Option A */}
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct-answer"
                        checked={correctIndex === 0}
                        onChange={() => setCorrectIndex(0)}
                        className="h-4 w-4 text-indigo-500 focus:ring-indigo-400 accent-indigo-600 cursor-pointer"
                      />
                      <input
                        type="text"
                        required
                        value={optionA}
                        onChange={(e) => setOptionA(e.target.value)}
                        placeholder="Option A (Required)"
                        className={`glass-input flex-1 px-3 py-1.5 text-xs ${correctIndex === 0 ? 'border-emerald-500/50 bg-emerald-500/[0.06]' : ''
                          }`}
                      />
                      {correctIndex === 0 && (
                        <span className="text-[10px] text-emerald-400 font-mono font-medium shrink-0">CORRECT</span>
                      )}
                    </div>

                    {/* Option B */}
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct-answer"
                        checked={correctIndex === 1}
                        onChange={() => setCorrectIndex(1)}
                        className="h-4 w-4 text-indigo-500 focus:ring-indigo-400 accent-indigo-600 cursor-pointer"
                      />
                      <input
                        type="text"
                        required
                        value={optionB}
                        onChange={(e) => setOptionB(e.target.value)}
                        placeholder="Option B (Required)"
                        className={`glass-input flex-1 px-3 py-1.5 text-xs ${correctIndex === 1 ? 'border-emerald-500/50 bg-emerald-500/[0.06]' : ''
                          }`}
                      />
                      {correctIndex === 1 && (
                        <span className="text-[10px] text-emerald-400 font-mono font-medium shrink-0">CORRECT</span>
                      )}
                    </div>

                    {/* Option C */}
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct-answer"
                        checked={correctIndex === 2}
                        onChange={() => setCorrectIndex(2)}
                        className="h-4 w-4 text-indigo-500 focus:ring-indigo-400 accent-indigo-600 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={optionC}
                        onChange={(e) => setOptionC(e.target.value)}
                        placeholder="Option C (Optional)"
                        className={`glass-input flex-1 px-3 py-1.5 text-xs ${correctIndex === 2 ? 'border-emerald-500/50 bg-emerald-500/[0.06]' : ''
                          }`}
                      />
                      {correctIndex === 2 && (
                        <span className="text-[10px] text-emerald-400 font-mono font-medium shrink-0">CORRECT</span>
                      )}
                    </div>

                    {/* Option D */}
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct-answer"
                        checked={correctIndex === 3}
                        onChange={() => setCorrectIndex(3)}
                        className="h-4 w-4 text-indigo-500 focus:ring-indigo-400 accent-indigo-600 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={optionD}
                        onChange={(e) => setOptionD(e.target.value)}
                        placeholder="Option D (Optional)"
                        className={`glass-input flex-1 px-3 py-1.5 text-xs ${correctIndex === 3 ? 'border-emerald-500/50 bg-emerald-500/[0.06]' : ''
                          }`}
                      />
                      {correctIndex === 3 && (
                        <span className="text-[10px] text-emerald-400 font-mono font-medium shrink-0">CORRECT</span>
                      )}
                    </div>
                  </div>

                  {/* Points */}
                  <div>
                    <label className="block font-medium text-slate-300 uppercase tracking-wider mb-1 text-[11px]">
                      Points Value
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={points}
                      onChange={(e) => setPoints(e.target.value)}
                      className="glass-input w-full px-3 py-1.5 font-mono tabular-nums text-xs"
                    />
                  </div>

                  <div className="pt-2 flex gap-2">
                    <Button
                      type="submit"
                      className="flex-1 py-2 text-xs font-semibold"
                    >
                      {editingId ? (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[2]" />
                          <span>Save Changes</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 stroke-[2]" />
                          <span>Add Question</span>
                        </>
                      )}
                    </Button>
                    {editingId && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={resetForm}
                        className="py-2 text-xs"
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </form>
              </Card>
            </div>

            {/* Questions List */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Question Bank ({questions.length})
                </h3>
                <span className="text-[11px] text-slate-400">Live participant content</span>
              </div>

              {questions.length === 0 ? (
                <div className="p-12 text-center glass-card border-dashed">
                  <FileText className="w-8 h-8 text-slate-500 mx-auto mb-2 stroke-[1.5]" />
                  <p className="text-xs font-medium text-slate-300">No questions in this quiz yet</p>
                  <p className="text-xs text-slate-500 mt-1">Author questions using the form on the left.</p>
                </div>
              ) : (
                questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="glass-card glass-card-hover p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-slate-300 text-[11px] font-mono font-medium">
                          #{idx + 1}
                        </span>
                        <h4 className="text-xs font-semibold text-white leading-relaxed">{q.prompt}</h4>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.04] text-slate-300 border border-white/10 text-[10px] font-mono tabular-nums">
                          {q.points || 25} pts
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEdit(q)}
                          className="text-xs text-slate-400 hover:text-white px-1.5 py-0.5 rounded transition-colors inline-flex items-center gap-1"
                          title="Edit question"
                        >
                          <Edit3 className="w-3 h-3 stroke-[1.75]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(q.id)}
                          className="text-xs text-rose-400 hover:text-rose-300 px-1.5 py-0.5 rounded transition-colors inline-flex items-center gap-1"
                          title="Delete question"
                        >
                          <Trash2 className="w-3 h-3 stroke-[1.75]" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Options List */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        return (
                          <div
                            key={optIdx}
                            className={`p-2 rounded-md border flex items-center justify-between transition-colors ${isCorrect
                                ? 'bg-emerald-500/[0.08] border-emerald-500/30 text-emerald-200 font-medium'
                                : 'bg-white/[0.02] border-white/[0.06] text-slate-300'
                              }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span className="font-mono text-slate-500 text-[11px]">
                                {String.fromCharCode(65 + optIdx)}.
                              </span>
                              <span className="truncate">{opt}</span>
                            </div>
                            {isCorrect && (
                              <span className="text-[10px] text-emerald-400 font-mono font-medium uppercase tracking-wider shrink-0 ml-2 flex items-center gap-1">
                                <Check className="w-2.5 h-2.5 stroke-[2]" />
                                <span>Correct</span>
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
