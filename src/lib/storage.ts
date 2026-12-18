export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  hint?: string;
  interval: number; // in days
  repetitions: number;
  easeFactor: number;
  dueDate: string; // ISO String
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  cards: Flashcard[];
}

export interface DayPlan {
  day: number;
  topics: string[];
  durationMin: number;
  actions: string[];
  id: string; // e.g. "week-1-day-1"
}

export interface WeekPlan {
  week: number;
  goal: string;
  days: DayPlan[];
}

export interface StudySchedule {
  id: string;
  subject: string;
  difficulty: string;
  dailyHours: number;
  durationWeeks: number;
  startDate: string;
  endDate: string;
  weeks: WeekPlan[];
  completedDays: string[]; // List of day IDs (e.g., "week-1-day-1")
  progress: number; // percentage
  createdAt: string;
}

export interface ProgressStats {
  streak: number;
  lastStudyDate: string | null; // YYYY-MM-DD
  totalReviewed: number;
  dailyStudyLog: Record<string, number>; // { 'YYYY-MM-DD': cardsReviewed }
}

export interface FocusSession {
  id: string;
  durationMinutes: number;
  completedAt: string;
  tag: string;
  mode: string;
}

export interface Goal {
  id: string;
  title: string;
  category: 'hours' | 'cards' | 'streak' | 'custom';
  target: number;
  current: number;
  unit: string;
  deadline?: string;
  completed: boolean;
  createdAt: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  subject: string;
  color: string;
  updatedAt: string;
  createdAt: string;
}

export interface UserSettings {
  studentName: string;
  dailyHoursTarget: number;
  dailyCardsTarget: number;
  defaultPomodoroMinutes: number;
  preferredDifficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  soundEnabled: boolean;
  theme: 'light' | 'dark' | 'system';
}

const KEYS = {
  GEMINI_API_KEY: 'smart_flashcard_gemini_api_key',
  DECKS: 'smart_flashcard_decks',
  SCHEDULES: 'smart_flashcard_schedules',
  STATS: 'smart_flashcard_stats',
  FOCUS: 'smart_flashcard_focus_sessions',
  GOALS: 'smart_flashcard_goals',
  NOTES: 'smart_flashcard_notes',
  SETTINGS: 'smart_flashcard_settings',
};

// --- API Key Storage ---
let serverGeminiConfigured: boolean | null = null;
let serverCanPersistToEnv = false;
let serverCheckPromise: Promise<boolean> | null = null;

export function saveApiKey(key: string): void {
  if (typeof window !== 'undefined') {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(KEYS.GEMINI_API_KEY, trimmed);
    } else {
      localStorage.removeItem(KEYS.GEMINI_API_KEY);
    }
  }
}

export function getApiKey(): string {
  if (typeof window !== 'undefined') {
    const localKey = localStorage.getItem(KEYS.GEMINI_API_KEY);
    if (localKey && localKey.trim()) {
      return localKey.trim();
    }
  }
  return (process.env.NEXT_PUBLIC_GEMINI_API_KEY || '').trim();
}

export function removeApiKey(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(KEYS.GEMINI_API_KEY);
  }
}

export function isServerGeminiConfigured(): boolean {
  return serverGeminiConfigured === true;
}

export function canPersistServerGeminiKey(): boolean {
  return serverCanPersistToEnv;
}

export async function checkServerGeminiConfigured(force: boolean = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!force && serverGeminiConfigured !== null) return serverGeminiConfigured;
  if (!force && serverCheckPromise) return serverCheckPromise;

  serverCheckPromise = fetch('/api/gemini')
    .then(async (res) => {
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      serverCanPersistToEnv = Boolean(data?.canPersistToEnv);
      return Boolean(data?.configured);
    })
    .catch(() => false)
    .then((configured) => {
      serverGeminiConfigured = configured;
      serverCheckPromise = null;
      return configured;
    });

  return serverCheckPromise;
}

export async function persistServerGeminiKey(key: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const trimmed = key.trim();
  if (!trimmed) return false;
  try {
    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'persist', apiKey: trimmed }),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    if (data?.persisted) {
      serverGeminiConfigured = true;
      window.dispatchEvent(new CustomEvent('aetherstudy:server-key-updated'));
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function hasGeminiKey(): boolean {
  return Boolean(getApiKey()) || isServerGeminiConfigured();
}

export async function ensureGeminiKeyAvailable(): Promise<boolean> {
  if (getApiKey()) return true;
  return await checkServerGeminiConfigured();
}

// --- Decks & Flashcards Storage ---
export function getDecks(): Deck[] {
  if (typeof window === 'undefined') return [];
  const decksRaw = localStorage.getItem(KEYS.DECKS);
  if (!decksRaw) return [];
  try {
    return JSON.parse(decksRaw);
  } catch {
    return [];
  }
}

export function saveDecks(decks: Deck[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.DECKS, JSON.stringify(decks));
  }
}

export function saveDeck(deck: Deck): void {
  const decks = getDecks();
  const index = decks.findIndex(d => d.id === deck.id);
  if (index >= 0) {
    decks[index] = deck;
  } else {
    decks.push(deck);
  }
  saveDecks(decks);
}

export function deleteDeck(deckId: string): void {
  const decks = getDecks().filter(d => d.id !== deckId);
  saveDecks(decks);
}

// --- Study Schedules Storage ---
export function getSchedules(): StudySchedule[] {
  if (typeof window === 'undefined') return [];
  const schedulesRaw = localStorage.getItem(KEYS.SCHEDULES);
  if (!schedulesRaw) return [];
  try {
    return JSON.parse(schedulesRaw);
  } catch {
    return [];
  }
}

export function saveSchedules(schedules: StudySchedule[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.SCHEDULES, JSON.stringify(schedules));
  }
}

export function saveSchedule(schedule: StudySchedule): void {
  const schedules = getSchedules();
  const index = schedules.findIndex(s => s.id === schedule.id);
  if (index >= 0) {
    schedules[index] = schedule;
  } else {
    schedules.push(schedule);
  }
  saveSchedules(schedules);
}

export function getActiveSchedule(): StudySchedule | null {
  const schedules = getSchedules();
  if (schedules.length === 0) return null;
  // Return the most recently updated/created schedule
  return schedules[schedules.length - 1];
}

export function deleteSchedule(scheduleId: string): void {
  const schedules = getSchedules().filter(s => s.id !== scheduleId);
  saveSchedules(schedules);
}

// --- Progress Tracking Stats ---
export function getProgressStats(): ProgressStats {
  const defaultStats: ProgressStats = {
    streak: 0,
    lastStudyDate: null,
    totalReviewed: 0,
    dailyStudyLog: {},
  };
  if (typeof window === 'undefined') return defaultStats;
  const statsRaw = localStorage.getItem(KEYS.STATS);
  if (!statsRaw) return defaultStats;
  try {
    const parsed = JSON.parse(statsRaw);
    // Ensure dailyStudyLog exists for older data
    if (!parsed.dailyStudyLog) parsed.dailyStudyLog = {};
    return parsed;
  } catch {
    return defaultStats;
  }
}

export function saveProgressStats(stats: ProgressStats): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.STATS, JSON.stringify(stats));
  }
}

export function recordReviewSession(cardCount: number): ProgressStats {
  const stats = getProgressStats();
  const today = new Date().toISOString().split('T')[0];

  // Update daily log
  stats.dailyStudyLog[today] = (stats.dailyStudyLog[today] || 0) + cardCount;

  if (stats.lastStudyDate === today) {
    // Already studied today, just increment card count
    stats.totalReviewed += cardCount;
  } else {
    // Check streak continuity
    if (stats.lastStudyDate) {
      const lastDate = new Date(stats.lastStudyDate);
      const currentDate = new Date(today);
      const diffTime = Math.abs(currentDate.getTime() - lastDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        stats.streak += 1;
      } else if (diffDays > 1) {
        stats.streak = 1; // Streak broken, restart
      }
    } else {
      stats.streak = 1; // First study session
    }
    stats.lastStudyDate = today;
    stats.totalReviewed += cardCount;
  }

  saveProgressStats(stats);
  return stats;
}

// --- Focus Sessions Storage ---
export function getFocusSessions(): FocusSession[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(KEYS.FOCUS);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveFocusSessions(sessions: FocusSession[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.FOCUS, JSON.stringify(sessions));
  }
}

export function recordFocusSession(durationMinutes: number, tag: string = 'General', mode: string = 'pomodoro'): FocusSession {
  const sessions = getFocusSessions();
  const session: FocusSession = {
    id: `focus-${Date.now()}`,
    durationMinutes,
    completedAt: new Date().toISOString(),
    tag,
    mode,
  };
  sessions.unshift(session);
  saveFocusSessions(sessions.slice(0, 100));
  return session;
}

export function getTotalFocusMinutes(): number {
  return getFocusSessions().reduce((acc, s) => acc + s.durationMinutes, 0);
}

// --- Goals Storage ---
export const DEFAULT_GOALS: Goal[] = [
  { id: 'goal-1', title: 'Complete 2 hours of deep focus study', category: 'hours', target: 2, current: 0.8, unit: 'hours', completed: false, createdAt: new Date().toISOString() },
  { id: 'goal-2', title: 'Review 30 flashcards for spaced repetition', category: 'cards', target: 30, current: 15, unit: 'cards', completed: false, createdAt: new Date().toISOString() },
  { id: 'goal-3', title: 'Maintain 7 days study streak', category: 'streak', target: 7, current: 3, unit: 'days', completed: false, createdAt: new Date().toISOString() },
  { id: 'goal-4', title: 'Master Data Structures & Algorithms topic', category: 'custom', target: 100, current: 65, unit: '%', completed: false, createdAt: new Date().toISOString() },
];

export function getGoals(): Goal[] {
  if (typeof window === 'undefined') return DEFAULT_GOALS;
  const raw = localStorage.getItem(KEYS.GOALS);
  if (!raw) {
    saveGoals(DEFAULT_GOALS);
    return DEFAULT_GOALS;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed.length > 0 ? parsed : DEFAULT_GOALS;
  } catch {
    return DEFAULT_GOALS;
  }
}

export function saveGoals(goals: Goal[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.GOALS, JSON.stringify(goals));
  }
}

export function addGoal(goal: Omit<Goal, 'id' | 'createdAt'>): Goal {
  const goals = getGoals();
  const newGoal: Goal = {
    ...goal,
    id: `goal-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  goals.unshift(newGoal);
  saveGoals(goals);
  return newGoal;
}

export function toggleGoal(goalId: string): void {
  const goals = getGoals();
  const updated = goals.map(g => g.id === goalId ? { ...g, completed: !g.completed } : g);
  saveGoals(updated);
}

export function updateGoalProgress(goalId: string, current: number): void {
  const goals = getGoals();
  const updated = goals.map(g => g.id === goalId ? { ...g, current, completed: current >= g.target } : g);
  saveGoals(updated);
}

export function deleteGoal(goalId: string): void {
  const goals = getGoals().filter(g => g.id !== goalId);
  saveGoals(goals);
}

// --- Notes Storage ---
export const DEFAULT_NOTES: Note[] = [
  {
    id: 'note-1',
    title: 'Data Structures - Tree Traversal Summary',
    content: 'Binary Tree Traversals:\n1. Preorder (Root, Left, Right): Useful for creating copies of tree.\n2. Inorder (Left, Root, Right): Generates nodes in sorted order for Binary Search Tree (BST).\n3. Postorder (Left, Right, Root): Used for tree deletion and bottom-up evaluation.\n4. Level Order (BFS): Uses a Queue. Time complexity O(N), Space complexity O(W) where W is maximum width.',
    subject: 'Data Structures',
    color: '#ef4444',
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  },
  {
    id: 'note-2',
    title: 'Machine Learning - Bias-Variance Tradeoff',
    content: 'Bias vs Variance:\n- High Bias = Underfitting: Model is too simplistic (e.g. Linear regression on quadratic data). Solution: More complex model, more features.\n- High Variance = Overfitting: Model memorizes noise and fits training data too tightly. Solution: Regularization (L1/L2), cross-validation, more training data, pruning trees.',
    subject: 'Machine Learning',
    color: '#3b82f6',
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  },
  {
    id: 'note-3',
    title: 'Operating Systems - Deadlock Prevention',
    content: 'Coffman Deadlock Conditions:\n1. Mutual Exclusion\n2. Hold and Wait\n3. No Preemption\n4. Circular Wait\n\nTo prevent deadlocks, eliminate any ONE of these four conditions (e.g. impose a linear global ordering on all resource acquisition).',
    subject: 'Operating System',
    color: '#f59e0b',
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  },
];

export function getNotes(): Note[] {
  if (typeof window === 'undefined') return DEFAULT_NOTES;
  const raw = localStorage.getItem(KEYS.NOTES);
  if (!raw) {
    saveNotes(DEFAULT_NOTES);
    return DEFAULT_NOTES;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed.length > 0 ? parsed : DEFAULT_NOTES;
  } catch {
    return DEFAULT_NOTES;
  }
}

export function saveNotes(notes: Note[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.NOTES, JSON.stringify(notes));
  }
}

export function addNote(note: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>): Note {
  const notes = getNotes();
  const now = new Date().toISOString();
  const newNote: Note = {
    ...note,
    id: `note-${Date.now()}`,
    createdAt: now,
    updatedAt: now,
  };
  notes.unshift(newNote);
  saveNotes(notes);
  return newNote;
}

export function updateNote(id: string, updates: Partial<Omit<Note, 'id' | 'createdAt'>>): Note | null {
  const notes = getNotes();
  const index = notes.findIndex(n => n.id === id);
  if (index === -1) return null;
  notes[index] = {
    ...notes[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  saveNotes(notes);
  return notes[index];
}

export function deleteNote(id: string): void {
  const notes = getNotes().filter(n => n.id !== id);
  saveNotes(notes);
}

// --- Settings Storage ---
export const DEFAULT_SETTINGS: UserSettings = {
  studentName: 'Student',
  dailyHoursTarget: 2,
  dailyCardsTarget: 30,
  defaultPomodoroMinutes: 25,
  preferredDifficulty: 'Intermediate',
  soundEnabled: true,
  theme: 'light',
};

/**
 * Extract and format a clean human-friendly display name from an email address.
 * E.g.: "rahul.sharma@gmail.com" -> "Rahul Sharma"
 *       "priya_k@domain.com"     -> "Priya K"
 *       "alex123@gmail.com"      -> "Alex"
 */
export function formatNameFromEmail(email?: string | null): string {
  if (!email || typeof email !== 'string') return '';
  const localPart = email.split('@')[0] || '';
  if (!localPart) return '';

  const segments = localPart.split(/[._\-+]+/).filter(Boolean);
  const formatted = segments.map(seg => {
    // If ends with numbers, strip them if 2+ letters remain (e.g. "priya123" -> "priya")
    const lettersOnly = seg.replace(/\d+$/, '');
    const clean = lettersOnly.length >= 2 ? lettersOnly : seg;
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  }).filter(Boolean);

  if (formatted.length > 0) {
    return formatted.join(' ');
  }
  return localPart.charAt(0).toUpperCase() + localPart.slice(1);
}

/**
 * Derives the best display name from a Clerk user object, falling back to email or settings.
 */
export function getClerkUserDisplayName(user: any): string {
  if (!user) return '';

  // 1. Full name
  if (user.fullName && typeof user.fullName === 'string' && user.fullName.trim()) {
    return user.fullName.trim();
  }

  // 2. First name (+ Last name if present)
  const names = [user.firstName, user.lastName]
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .map(n => n.trim());
  if (names.length > 0) {
    return names.join(' ');
  }

  // 3. Username
  if (user.username && typeof user.username === 'string' && user.username.trim()) {
    return user.username.trim();
  }

  // 4. Primary or first email address
  const email = user.primaryEmailAddress?.emailAddress || user.emailAddresses?.[0]?.emailAddress;
  if (email) {
    const formatted = formatNameFromEmail(email);
    if (formatted) return formatted;
  }

  return '';
}

export function getUserSettings(): UserSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  const raw = localStorage.getItem(KEYS.SETTINGS);
  if (!raw) {
    saveUserSettings(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveUserSettings(settings: UserSettings): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  }
}

// --- Group Study / Study Rooms ---
export interface RoomParticipant {
  id: string;
  name: string;
  avatar: string;
  role: 'host' | 'member';
  status: 'focusing' | 'break' | 'reviewing';
  focusMinutes: number;
  streak: number;
  joinedAt: string;
}

export interface RoomMessage {
  id: string;
  senderId: string;
  senderName: string;
  avatar: string;
  text: string;
  timestamp: string;
  type: 'chat' | 'system' | 'quiz' | 'deck_share';
  metadata?: any;
}

export interface StudyRoom {
  id: string;
  code: string;
  name: string;
  subject: string;
  topic: string;
  description: string;
  hostId: string;
  hostName: string;
  createdAt: string;
  isPrivate: boolean;
  maxParticipants: number;
  participants: RoomParticipant[];
  timer: {
    isRunning: boolean;
    mode: 'pomodoro' | 'shortBreak' | 'longBreak';
    timeLeft: number; // seconds
    totalDuration: number; // seconds
    lastUpdated: string;
  };
  messages: RoomMessage[];
  sharedDecks: Array<{
    id: string;
    name: string;
    cardCount: number;
    sharedBy: string;
    deckData: Deck;
  }>;
  activeQuiz?: {
    id: string;
    deckName: string;
    question: string;
    answer: string;
    hint?: string;
    answersSubmitted: Record<string, { answer: string; isCorrect: boolean; timeSeconds: number }>;
    status: 'active' | 'revealed';
  } | null;
}

const DEFAULT_ROOMS: StudyRoom[] = [
  {
    id: 'room-gate-cs',
    code: 'GATE-2027',
    name: 'GATE CS Deep Work Sprint',
    subject: 'Computer Science',
    topic: 'Graph Algorithms & Dynamic Programming',
    description: 'Focused 25-minute Pomodoro sprints for GATE & Tech Placement aspirants. Silent focus during work, discussion during breaks!',
    hostId: 'host-1',
    hostName: 'Aman Sharma',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    isPrivate: false,
    maxParticipants: 12,
    participants: [
      { id: 'host-1', name: 'Aman Sharma', avatar: '👨‍💻', role: 'host', status: 'focusing', focusMinutes: 110, streak: 12, joinedAt: new Date().toISOString() },
      { id: 'user-2', name: 'Priya Patel', avatar: '👩‍🔬', role: 'member', status: 'focusing', focusMinutes: 85, streak: 8, joinedAt: new Date().toISOString() },
      { id: 'user-3', name: 'Rohan Verma', avatar: '🧑‍🎓', role: 'member', status: 'reviewing', focusMinutes: 60, streak: 5, joinedAt: new Date().toISOString() },
      { id: 'user-4', name: 'Ananya Iyer', avatar: '⚡', role: 'member', status: 'break', focusMinutes: 45, streak: 14, joinedAt: new Date().toISOString() },
    ],
    timer: {
      isRunning: true,
      mode: 'pomodoro',
      timeLeft: 1045, // ~17 mins left
      totalDuration: 1500,
      lastUpdated: new Date().toISOString(),
    },
    messages: [
      { id: 'm-1', senderId: 'host-1', senderName: 'Aman Sharma', avatar: '👨‍💻', text: 'Welcome everyone! We are currently in Session 3. Stay in deep focus!', timestamp: '22:15', type: 'system' },
      { id: 'm-2', senderId: 'user-2', senderName: 'Priya Patel', avatar: '👩‍🔬', text: 'I just finished reviewing the Dijkstra algorithm cards. Who wants a quick battle on Trees next break?', timestamp: '22:30', type: 'chat' },
      { id: 'm-3', senderId: 'user-3', senderName: 'Rohan Verma', avatar: '🧑‍🎓', text: 'Count me in! I am revising BFS/DFS traversals right now.', timestamp: '22:32', type: 'chat' },
    ],
    sharedDecks: [],
    activeQuiz: null,
  },
  {
    id: 'room-ml-lab',
    code: 'MLAI-512',
    name: 'Machine Learning & Neural Networks',
    subject: 'Artificial Intelligence',
    topic: 'Backpropagation, Transformers & Attention',
    description: 'Collaborative group study on deep learning fundamentals, mathematics of gradients, and attention mechanisms.',
    hostId: 'host-2',
    hostName: 'Dr. Vikram Rao',
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    isPrivate: false,
    maxParticipants: 8,
    participants: [
      { id: 'host-2', name: 'Dr. Vikram Rao', avatar: '🧠', role: 'host', status: 'focusing', focusMinutes: 140, streak: 21, joinedAt: new Date().toISOString() },
      { id: 'user-5', name: 'Sneha Roy', avatar: '✨', role: 'member', status: 'focusing', focusMinutes: 90, streak: 9, joinedAt: new Date().toISOString() },
      { id: 'user-6', name: 'Aditya K', avatar: '🚀', role: 'member', status: 'focusing', focusMinutes: 75, streak: 4, joinedAt: new Date().toISOString() },
    ],
    timer: {
      isRunning: true,
      mode: 'pomodoro',
      timeLeft: 780, // ~13 mins left
      totalDuration: 1500,
      lastUpdated: new Date().toISOString(),
    },
    messages: [
      { id: 'm-4', senderId: 'host-2', senderName: 'Dr. Vikram Rao', avatar: '🧠', text: 'Remember to check Query-Key-Value vector derivations before the quiz.', timestamp: '21:40', type: 'chat' }
    ],
    sharedDecks: [],
    activeQuiz: null,
  },
  {
    id: 'room-silent-night',
    code: 'NIGHT-99',
    name: 'Late Night 50/10 Focus Lounge',
    subject: 'General Study',
    topic: 'Deep Solitary Work Together',
    description: 'No microphone noise. Just shared presence, synced timer, and collective motivation for late-night exam prep.',
    hostId: 'host-3',
    hostName: 'Sanya Mirza',
    createdAt: new Date(Date.now() - 3600000 * 1).toISOString(),
    isPrivate: false,
    maxParticipants: 16,
    participants: [
      { id: 'host-3', name: 'Sanya Mirza', avatar: '🌙', role: 'host', status: 'focusing', focusMinutes: 195, streak: 30, joinedAt: new Date().toISOString() },
      { id: 'user-7', name: 'Kabir Das', avatar: '☕', role: 'member', status: 'focusing', focusMinutes: 130, streak: 15, joinedAt: new Date().toISOString() },
    ],
    timer: {
      isRunning: true,
      mode: 'pomodoro',
      timeLeft: 1820,
      totalDuration: 3000, // 50 mins
      lastUpdated: new Date().toISOString(),
    },
    messages: [
      { id: 'm-5', senderId: 'host-3', senderName: 'Sanya Mirza', avatar: '🌙', text: 'Starting our 50-minute deep block. Let’s crush tonight’s goals!', timestamp: '23:10', type: 'system' }
    ],
    sharedDecks: [],
    activeQuiz: null,
  }
];

export function getStudyRooms(): StudyRoom[] {
  if (typeof window === 'undefined') return DEFAULT_ROOMS;
  try {
    const raw = localStorage.getItem('study_rooms_data');
    if (!raw) {
      localStorage.setItem('study_rooms_data', JSON.stringify(DEFAULT_ROOMS));
      return DEFAULT_ROOMS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ROOMS;
  } catch {
    return DEFAULT_ROOMS;
  }
}

export function saveStudyRooms(rooms: StudyRoom[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('study_rooms_data', JSON.stringify(rooms));
  }
}

export function getStudyRoom(idOrCode: string): StudyRoom | undefined {
  const rooms = getStudyRooms();
  const search = idOrCode.trim().toLowerCase();
  return rooms.find(r => r.id.toLowerCase() === search || r.code.toLowerCase() === search);
}

export function createStudyRoom(roomData: Partial<StudyRoom>): StudyRoom {
  const rooms = getStudyRooms();
  const randomNum = Math.floor(100 + Math.random() * 900);
  const codePrefix = (roomData.subject || 'STUDY').substring(0, 4).toUpperCase();
  const newCode = `${codePrefix}-${randomNum}`;

  const newRoom: StudyRoom = {
    id: `room-${Date.now()}`,
    code: roomData.code || newCode,
    name: roomData.name || 'New Study Room',
    subject: roomData.subject || 'General Study',
    topic: roomData.topic || 'General Practice',
    description: roomData.description || 'Welcome to our collaborative group study room!',
    hostId: roomData.hostId || 'me',
    hostName: roomData.hostName || 'Student',
    createdAt: new Date().toISOString(),
    isPrivate: !!roomData.isPrivate,
    maxParticipants: roomData.maxParticipants || 10,
    participants: roomData.participants || [
      {
        id: roomData.hostId || 'me',
        name: roomData.hostName || 'Student',
        avatar: '🎓',
        role: 'host',
        status: 'focusing',
        focusMinutes: 0,
        streak: 1,
        joinedAt: new Date().toISOString(),
      }
    ],
    timer: {
      isRunning: false,
      mode: 'pomodoro',
      timeLeft: (roomData.timer?.totalDuration || 25) * 60,
      totalDuration: (roomData.timer?.totalDuration || 25) * 60,
      lastUpdated: new Date().toISOString(),
    },
    messages: [
      {
        id: `msg-${Date.now()}`,
        senderId: 'system',
        senderName: 'AetherStudy System',
        avatar: '🤖',
        text: `Room "${roomData.name || 'New Study Room'}" created! Invite friends with code: ${roomData.code || newCode}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        type: 'system',
      }
    ],
    sharedDecks: [],
    activeQuiz: null,
  };

  rooms.unshift(newRoom);
  saveStudyRooms(rooms);
  return newRoom;
}

export function joinStudyRoom(roomIdOrCode: string, participant: RoomParticipant): StudyRoom | null {
  const rooms = getStudyRooms();
  const room = rooms.find(r => r.id === roomIdOrCode || r.code.toUpperCase() === roomIdOrCode.toUpperCase());
  if (!room) return null;

  const exists = room.participants.find(p => p.id === participant.id);
  if (!exists) {
    room.participants.push(participant);
    room.messages.push({
      id: `msg-${Date.now()}`,
      senderId: 'system',
      senderName: 'AetherStudy System',
      avatar: '👋',
      text: `${participant.name} joined the study room!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: 'system',
    });
    saveStudyRooms(rooms);
  }
  return room;
}

export function leaveStudyRoom(roomId: string, participantId: string): void {
  const rooms = getStudyRooms();
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  const leaving = room.participants.find(p => p.id === participantId);
  room.participants = room.participants.filter(p => p.id !== participantId);
  if (leaving) {
    room.messages.push({
      id: `msg-${Date.now()}`,
      senderId: 'system',
      senderName: 'AetherStudy System',
      avatar: '🚪',
      text: `${leaving.name} left the room.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: 'system',
    });
  }
  saveStudyRooms(rooms);
}

export function addRoomMessage(roomId: string, message: RoomMessage): void {
  const rooms = getStudyRooms();
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.messages.push(message);
  saveStudyRooms(rooms);
}

export function updateRoomTimer(roomId: string, timerState: Partial<StudyRoom['timer']>): void {
  const rooms = getStudyRooms();
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.timer = {
    ...room.timer,
    ...timerState,
    lastUpdated: new Date().toISOString(),
  };
  saveStudyRooms(rooms);
}

export function updateRoomQuiz(roomId: string, quizState: StudyRoom['activeQuiz']): void {
  const rooms = getStudyRooms();
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.activeQuiz = quizState;
  saveStudyRooms(rooms);
}

export function shareDeckToRoom(roomId: string, deck: Deck, sharedBy: string): void {
  const rooms = getStudyRooms();
  const room = rooms.find(r => r.id === roomId);
  if (!room) return;

  room.sharedDecks.push({
    id: `share-${Date.now()}`,
    name: deck.name,
    cardCount: deck.cards.length,
    sharedBy,
    deckData: deck,
  });

  room.messages.push({
    id: `msg-${Date.now()}`,
    senderId: 'system',
    senderName: 'AetherStudy System',
    avatar: '📚',
    text: `${sharedBy} shared a flashcard deck: "${deck.name}" (${deck.cards.length} cards)!`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    type: 'deck_share',
  });

  saveStudyRooms(rooms);
}

// --- Backup & Restore ---
export function exportAllData(): string {
  if (typeof window === 'undefined') return '{}';
  const data = {
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    decks: getDecks(),
    schedules: getSchedules(),
    stats: getProgressStats(),
    focus: getFocusSessions(),
    goals: getGoals(),
    notes: getNotes(),
    settings: getUserSettings(),
    studyRooms: getStudyRooms(),
  };
  return JSON.stringify(data, null, 2);
}

export function importAllData(jsonString: string): boolean {
  try {
    const data = JSON.parse(jsonString);
    if (data.decks) saveDecks(data.decks);
    if (data.schedules) saveSchedules(data.schedules);
    if (data.stats) saveProgressStats(data.stats);
    if (data.focus) saveFocusSessions(data.focus);
    if (data.goals) saveGoals(data.goals);
    if (data.notes) saveNotes(data.notes);
    if (data.settings) saveUserSettings(data.settings);
    if (data.studyRooms) saveStudyRooms(data.studyRooms);
    return true;
  } catch (err) {
    console.error('Import error:', err);
    return false;
  }
}

// --- AI Mock Exam History ---
export interface ExamResult {
  id: string;
  topic: string;
  difficulty: string;
  totalQuestions: number;
  correctAnswers: number;
  scorePercentage: number;
  timeSpentSeconds: number;
  date: string;
}

export function getExamHistory(): ExamResult[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem('study_exam_history');
  return stored ? JSON.parse(stored) : [];
}

export function saveExamResult(result: ExamResult): void {
  if (typeof window === 'undefined') return;
  const history = getExamHistory();
  const updated = [result, ...history].slice(0, 50);
  localStorage.setItem('study_exam_history', JSON.stringify(updated));
}



