/**
 * In-House Native Quiz Question Bank Service
 * Live quiz questions and answer keys are stored strictly on the server (Supabase `public.quiz_questions`)
 * and never bundled into the client. This local store is only used in offline/mock test mode.
 */

const STORAGE_KEY = 'epms_quiz_questions_bank_v6';
const ASSIGNMENT_PREFIX = 'epms_quiz_assign_v2_';

const memoryStore = new Map();

function safeGetItem(key) {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch (_) {}
  return memoryStore.get(key) || null;
}

function safeSetItem(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
  } catch (_) {}
  memoryStore.set(key, value);
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const IS_MOCK_OR_TEST =
  import.meta.env.MODE === 'test' || import.meta.env.VITE_ENABLE_MOCK_DATA === 'true';

// Only populate synthetic placeholder questions in test/mock mode;
// live production builds tree-shake this out so zero real questions or answer keys ship to the browser.
export const DEFAULT_QUESTIONS = IS_MOCK_OR_TEST
  ? Array.from({ length: 50 }, (_, idx) => ({
      id: `mock-q-${idx + 1}`,
      activityId: 'act-quiz-tech-trivia',
      prompt: `Sample mock technical question #${idx + 1}`,
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctIndex: idx % 4,
      points: 10
    }))
  : [];

const UUID_QUIZ_ID = '11111111-1111-1111-1111-111111111111';

class QuestionBankService {
  constructor() {
    this._initStorage();
  }

  _initStorage() {
    try {
      const raw = safeGetItem(STORAGE_KEY);
      if (!raw) {
        safeSetItem(STORAGE_KEY, JSON.stringify(DEFAULT_QUESTIONS));
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length < 50) {
        safeSetItem(STORAGE_KEY, JSON.stringify(DEFAULT_QUESTIONS));
      }
    } catch (_) {
      safeSetItem(STORAGE_KEY, JSON.stringify(DEFAULT_QUESTIONS));
    }
  }

  getQuestions(activityId = 'act-quiz-tech-trivia') {
    try {
      const raw = safeGetItem(STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : DEFAULT_QUESTIONS;
      const normalizedActId =
        activityId === 'act-quiz-trivia' || activityId === 'act-quiz-algo' || activityId === UUID_QUIZ_ID
          ? 'act-quiz-tech-trivia'
          : activityId;
      const filtered = list.filter((q) => !activityId || q.activityId === normalizedActId || q.activityId === activityId);
      return filtered.length > 0 ? filtered : list;
    } catch {
      return DEFAULT_QUESTIONS;
    }
  }

  getRandomizedQuizQuestions(activityId = 'act-quiz-tech-trivia', count = 10, assignmentKey = null) {
    const bank = this.getQuestions(activityId);
    const targetCount = Math.min(count, bank.length);

    if (assignmentKey) {
      const cacheKey = `${ASSIGNMENT_PREFIX}${assignmentKey}`;
      try {
        const cachedIdsRaw = safeGetItem(cacheKey);
        if (cachedIdsRaw) {
          const ids = JSON.parse(cachedIdsRaw);
          if (Array.isArray(ids) && ids.length === targetCount) {
            const byId = new Map(bank.map((q) => [q.id, q]));
            const resolved = ids.map((id) => byId.get(id)).filter(Boolean);
            if (resolved.length === targetCount) {
              return resolved;
            }
          }
        }
      } catch (_) {}

      const selected = shuffleArray(bank).slice(0, targetCount);
      try {
        safeSetItem(cacheKey, JSON.stringify(selected.map((q) => q.id)));
      } catch (_) {}
      return selected;
    }

    return shuffleArray(bank).slice(0, targetCount);
  }

  addQuestion({ activityId = 'act-quiz-tech-trivia', prompt, options, correctIndex = 0, points = 10 }) {
    if (!prompt || !prompt.trim()) throw new Error('Question prompt cannot be empty');
    if (!Array.isArray(options) || options.length < 2) throw new Error('At least 2 answer options are required');

    const newQuestion = {
      id: `q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      activityId,
      prompt: prompt.trim(),
      options: options.map((opt) => opt.trim()),
      correctIndex: Number(correctIndex),
      points: Number(points) || 10,
      createdAt: new Date().toISOString()
    };

    try {
      const raw = safeGetItem(STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [...DEFAULT_QUESTIONS];
      list.push(newQuestion);
      safeSetItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}

    return newQuestion;
  }

  updateQuestion(questionId, updates) {
    try {
      const raw = safeGetItem(STORAGE_KEY);
      let list = raw ? JSON.parse(raw) : [...DEFAULT_QUESTIONS];
      list = list.map((q) => (q.id === questionId ? { ...q, ...updates } : q));
      safeSetItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  deleteQuestion(questionId) {
    try {
      const raw = safeGetItem(STORAGE_KEY);
      let list = raw ? JSON.parse(raw) : [...DEFAULT_QUESTIONS];
      list = list.filter((q) => q.id !== questionId);
      safeSetItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  resetToDefault() {
    try {
      safeSetItem(STORAGE_KEY, JSON.stringify(DEFAULT_QUESTIONS));
      return DEFAULT_QUESTIONS;
    } catch {
      return DEFAULT_QUESTIONS;
    }
  }

  getActivities() {
    return [
      { id: 'act-quiz-tech-trivia', title: 'Tech & CS Fundamentals (50-Question Bank • 10 Random)', maxPoints: 100 },
      { id: UUID_QUIZ_ID, title: 'Online Quiz: Tech & CS Trivia', maxPoints: 100 },
      { id: 'act-quiz-db-mastery', title: 'Database & SQL Challenge', maxPoints: 100 },
      { id: 'act-quiz-general-science', title: 'General Event Knowledge', maxPoints: 50 }
    ];
  }
}

export const questionBankService = new QuestionBankService();
