'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Award, Clock, CheckCircle, XCircle, AlertCircle, ArrowLeft, ArrowRight,
  RotateCcw, Sparkles, BookOpen, Layers, Flag, Check, ChevronRight,
  TrendingUp, BarChart2, ShieldCheck, HelpCircle, Save, Play
} from 'lucide-react';
import { generateMockExam, MockExamData, QuizQuestion } from '@/lib/gemini';
import {
  getDecks, saveDeck, saveExamResult, getExamHistory,
  Deck, Flashcard, ExamResult, ensureGeminiKeyAvailable
} from '@/lib/storage';
import { renderMarkdown } from '@/lib/markdown';

interface MockExamPageProps {
  setActiveTab: (tab: string) => void;
  setSelectedDeckId?: (id: string) => void;
  openApiKeyModal?: () => void;
}

type ExamPhase = 'setup' | 'taking' | 'result';

export default function MockExamPage({ setActiveTab, setSelectedDeckId, openApiKeyModal }: MockExamPageProps) {
  // Setup state
  const [topic, setTopic] = useState('');
  const [selectedDeckIdState, setSelectedDeckIdState] = useState<string>('custom');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [isTimed, setIsTimed] = useState<boolean>(true);
  const [timeMinutes, setTimeMinutes] = useState<number>(10);

  // Available decks
  const [decks, setDecks] = useState<Deck[]>([]);
  const [history, setHistory] = useState<ExamResult[]>([]);

  // Generation state
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Active exam state
  const [phase, setPhase] = useState<ExamPhase>('setup');
  const [examData, setExamData] = useState<MockExamData | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [userAnswers, setUserAnswers] = useState<Record<number, number>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [timeRemaining, setTimeRemaining] = useState(0); // in seconds
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(0);

  // Results state
  const [savedDeckSuccess, setSavedDeckSuccess] = useState<string | null>(null);

  // Load decks and history
  useEffect(() => {
    setDecks(getDecks());
    setHistory(getExamHistory());
  }, []);

  // Timer countdown
  useEffect(() => {
    if (phase !== 'taking' || !isTimed || timeRemaining <= 0) return;

    const timer = setInterval(() => {
      setTimeRemaining(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase, isTimed, timeRemaining]);

  // Handle deck select
  const handleSelectDeck = (deckId: string) => {
    setSelectedDeckIdState(deckId);
    if (deckId !== 'custom') {
      const selected = decks.find(d => d.id === deckId);
      if (selected) {
        setTopic(selected.name);
      }
    }
  };

  // Start generation
  const handleStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setErrorMessage('Please enter an exam topic or select a deck.');
      return;
    }

    if (!(await ensureGeminiKeyAvailable())) {
      openApiKeyModal?.();
      return;
    }

    setLoading(true);
    setErrorMessage('');

    // Context from deck if selected
    let contextNotes = '';
    if (selectedDeckIdState !== 'custom') {
      const selected = decks.find(d => d.id === selectedDeckIdState);
      if (selected && selected.cards.length > 0) {
        contextNotes = selected.cards
          .map(c => `Q: ${c.question}\nA: ${c.answer}`)
          .join('\n\n');
      }
    }

    try {
      const data = await generateMockExam(cleanTopic, questionCount, difficulty, contextNotes);
      setExamData(data);
      setUserAnswers({});
      setFlagged({});
      setCurrentIdx(0);
      setSavedDeckSuccess(null);
      setStartTime(Date.now());
      if (isTimed) {
        setTimeRemaining(timeMinutes * 60);
      }
      setPhase('taking');
    } catch (err: unknown) {
      setErrorMessage((err as Error).message || 'Failed to generate mock exam. Please check your API key.');
    } finally {
      setLoading(false);
    }
  };

  // Answer selection
  const handleSelectOption = (qIdx: number, optIdx: number) => {
    setUserAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
  };

  // Toggle flag
  const handleToggleFlag = (qIdx: number) => {
    setFlagged(prev => ({ ...prev, [qIdx]: !prev[qIdx] }));
  };

  // Finish exam
  const handleSubmitExam = () => {
    if (!examData) return;
    const finish = Date.now();
    setEndTime(finish);

    // Calculate score
    const questions = examData.questions;
    let correct = 0;
    questions.forEach((q, idx) => {
      if (userAnswers[idx] === q.correctIndex) {
        correct++;
      }
    });

    const scorePct = Math.round((correct / questions.length) * 100);
    const durationSec = Math.max(1, Math.round((finish - startTime) / 1000));

    // Save to history
    const resultRecord: ExamResult = {
      id: `exam_${Date.now()}`,
      topic: examData.topic,
      difficulty: examData.difficulty,
      totalQuestions: questions.length,
      correctAnswers: correct,
      scorePercentage: scorePct,
      timeSpentSeconds: durationSec,
      date: new Date().toISOString()
    };

    saveExamResult(resultRecord);
    setHistory(getExamHistory());
    setPhase('result');
  };

  // Exit with confirm
  const handleExitExam = () => {
    if (phase === 'taking') {
      if (confirm('Are you sure you want to exit the exam? Your current progress will be lost.')) {
        setPhase('setup');
      }
    } else {
      setPhase('setup');
    }
  };

  // Convert missed questions into flashcards
  const handleSaveMissedQuestionsAsDeck = () => {
    if (!examData) return;
    const questions = examData.questions;
    const missedQuestions = questions.filter((q, idx) => userAnswers[idx] !== q.correctIndex);

    if (missedQuestions.length === 0) {
      alert('You answered all questions correctly! Nothing to review.');
      return;
    }

    const newDeckId = `deck_review_${Date.now()}`;
    const newCards: Flashcard[] = missedQuestions.map((q, i) => ({
      id: `card_${Date.now()}_${i}`,
      question: q.question,
      answer: `**Correct Answer:** ${q.options[q.correctIndex]}\n\n**Explanation:** ${q.explanation}`,
      hint: `Key focus: ${q.options[q.correctIndex]}`,
      interval: 1,
      repetitions: 0,
      easeFactor: 2.5,
      dueDate: new Date().toISOString()
    }));

    const newDeck: Deck = {
      id: newDeckId,
      name: `Exam Review: ${examData.topic.slice(0, 30)}`,
      description: `Targeted review of ${missedQuestions.length} missed exam questions on ${examData.topic}.`,
      createdAt: new Date().toISOString(),
      cards: newCards
    };

    saveDeck(newDeck);
    setDecks(getDecks());
    setSavedDeckSuccess(`Created "${newDeck.name}" with ${newCards.length} flashcards!`);
  };

  // Result stats calculations
  const resultStats = useMemo(() => {
    if (!examData) return { correct: 0, incorrect: 0, unanswered: 0, scorePct: 0, durationSec: 0, grade: 'F' };
    const total = examData.questions.length;
    let correct = 0;
    let answered = 0;

    examData.questions.forEach((q, idx) => {
      if (userAnswers[idx] !== undefined) {
        answered++;
        if (userAnswers[idx] === q.correctIndex) {
          correct++;
        }
      }
    });

    const incorrect = answered - correct;
    const unanswered = total - answered;
    const scorePct = Math.round((correct / total) * 100);
    const durationSec = Math.max(1, Math.round(((endTime || Date.now()) - startTime) / 1000));

    let grade = 'F';
    if (scorePct >= 90) grade = 'A+';
    else if (scorePct >= 80) grade = 'A';
    else if (scorePct >= 70) grade = 'B';
    else if (scorePct >= 60) grade = 'C';
    else if (scorePct >= 50) grade = 'D';

    return { correct, incorrect, unanswered, scorePct, durationSec, grade };
  }, [examData, userAnswers, startTime, endTime]);

  // Format timer MM:SS
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainder = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainder.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* ── Top Navigation Bar ── */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <button
          onClick={() => {
            if (phase === 'taking') {
              handleExitExam();
            } else if (phase === 'result') {
              setPhase('setup');
            } else {
              setActiveTab('dashboard');
            }
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold text-slate-700 hover:text-indigo-600 bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all shadow-xs cursor-pointer group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform text-indigo-600" />
          <span>{phase === 'setup' ? '← Back to Dashboard' : phase === 'taking' ? '← Exit Exam' : '← Back to Setup'}</span>
        </button>

        {phase === 'taking' && (
          <div className="flex items-center gap-3">
            {isTimed && (
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-extrabold transition-colors ${
                  timeRemaining <= 120
                    ? 'bg-rose-50 border-rose-300 text-rose-600 animate-pulse'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTime(timeRemaining)}</span>
              </div>
            )}
            <button
              onClick={handleSubmitExam}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              Submit Exam ✓
            </button>
          </div>
        )}
      </div>

      {/* ── PHASE 1: SETUP ── */}
      {phase === 'setup' && (
        <div className="space-y-6">
          {/* Hero Banner */}
          <div
            className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
            style={{
              background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 50%, #8b5cf6 100%)',
              boxShadow: '0 8px 32px rgba(79, 70, 229, 0.25)',
            }}
          >
            <div className="relative z-10 max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold backdrop-blur-sm">
                <Award className="w-4 h-4 text-amber-300" />
                <span>AI Exam Simulator</span>
              </div>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
                Timed Mock Exams &amp; Practice Tests
              </h1>
              <p className="text-indigo-100 text-xs sm:text-sm font-medium leading-relaxed">
                Test your knowledge under real exam conditions with AI-generated questions, instant grading, and personalized answer breakdowns.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Form Setup Card */}
            <div className="lg:col-span-2 sm-card p-6 md:p-8 space-y-6 bg-white border border-slate-200">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                    Configure Practice Exam
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">Select a topic or choose from your active flashcard decks.</p>
                </div>
              </div>

              {loading ? (
                <div className="py-14 flex flex-col items-center justify-center space-y-4">
                  <div className="relative w-14 h-14">
                    <div className="absolute inset-0 rounded-full border-4 border-indigo-100 border-t-indigo-600 animate-spin" />
                    <Award className="absolute inset-0 m-auto w-5 h-5 text-indigo-600 animate-pulse" />
                  </div>
                  <div className="text-center space-y-1">
                    <h4 className="font-extrabold text-slate-800 text-sm">Synthesizing Exam Paper...</h4>
                    <p className="text-xs text-slate-400 font-medium">Drafting challenging multiple-choice questions &amp; deep explanations.</p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleStartExam} className="space-y-5">
                  {/* Select Deck or Custom */}
                  {decks.length > 0 && (
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                        Base Exam On Existing Deck (Optional)
                      </label>
                      <select
                        value={selectedDeckIdState}
                        onChange={e => handleSelectDeck(e.target.value)}
                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-400"
                      >
                        <option value="custom">-- Custom Topic / New Subject --</option>
                        {decks.map(d => (
                          <option key={d.id} value={d.id}>
                            Deck: {d.name} ({d.cards.length} cards)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Topic Input */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                      Exam Subject / Topic
                    </label>
                    <input
                      type="text"
                      value={topic}
                      onChange={e => setTopic(e.target.value)}
                      placeholder="e.g. Operating System Deadlocks, Quantum Mechanics, French Verbs"
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 transition-all"
                      required
                    />
                  </div>

                  {/* Difficulty & Question count */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Difficulty */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                        Difficulty Level
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['Easy', 'Medium', 'Hard'] as const).map(lvl => (
                          <button
                            type="button"
                            key={lvl}
                            onClick={() => setDifficulty(lvl)}
                            className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              difficulty === lvl
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Question count */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                        Number of Questions
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {[5, 10, 15, 20].map(cnt => (
                          <button
                            type="button"
                            key={cnt}
                            onClick={() => setQuestionCount(cnt)}
                            className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              questionCount === cnt
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Mode & Timer */}
                  <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-slate-800">Timed Exam Mode</span>
                        <p className="text-[11px] text-slate-500 font-medium">Auto-submits when countdown expires</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isTimed}
                          onChange={e => setIsTimed(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                      </label>
                    </div>

                    {isTimed && (
                      <div className="space-y-1 pt-1 border-t border-indigo-100/60">
                        <div className="flex justify-between text-xs font-bold text-indigo-900">
                          <span>Exam Duration</span>
                          <span className="font-extrabold">{timeMinutes} Minutes</span>
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="30"
                          step="5"
                          value={timeMinutes}
                          onChange={e => setTimeMinutes(Number(e.target.value))}
                          className="w-full h-1.5 bg-indigo-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                        />
                      </div>
                    )}
                  </div>

                  {errorMessage && (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold rounded-xl flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-2 rounded-xl font-bold text-sm shadow-lg shadow-indigo-200 transition-all cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Generate &amp; Start Mock Exam</span>
                  </button>
                </form>
              )}
            </div>

            {/* Past Exam History Sidebar */}
            <div className="space-y-4">
              <div className="sm-card p-5 space-y-3.5 bg-white border border-slate-200">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                  <TrendingUp className="w-4 h-4 text-indigo-500" />
                  <h3 className="font-extrabold text-xs text-slate-700 uppercase tracking-wider">
                    Recent Exam Attempts
                  </h3>
                </div>

                {history.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 space-y-1.5">
                    <Award className="w-7 h-7 mx-auto text-slate-300" />
                    <p className="text-xs font-semibold">No past exam attempts yet.</p>
                    <p className="text-[11px] text-slate-400">Your test scores and accuracy history will appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {history.slice(0, 5).map(record => (
                      <div
                        key={record.id}
                        className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1.5 hover:bg-white hover:border-indigo-200 transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-slate-800 truncate max-w-[160px]">{record.topic}</p>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              record.scorePercentage >= 70
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {record.scorePercentage}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                          <span>{record.correctAnswers} / {record.totalQuestions} correct</span>
                          <span>{new Date(record.date).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tips Card */}
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-indigo-900">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <span>Exam Simulation Tips</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed font-medium">
                  Flag tough questions using the flag icon and come back to them before submitting. After the test, you can save your missed questions directly into a flashcard deck with 1 click!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── PHASE 2: TAKING EXAM ── */}
      {phase === 'taking' && examData && (
        <div className="space-y-6 animate-fade-in">
          {/* Progress bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              <span>Question {currentIdx + 1} of {examData.questions.length}</span>
              <span className="text-indigo-600">
                {Object.keys(userAnswers).length} Answered · {examData.questions.length - Object.keys(userAnswers).length} Remaining
              </span>
            </div>
            <div className="sm-progress">
              <div
                className="sm-progress-fill"
                style={{ width: `${((currentIdx + 1) / examData.questions.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
            {/* Active Question Card */}
            <div className="lg:col-span-3 sm-card p-6 md:p-8 space-y-6 bg-white border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-xs font-black flex items-center justify-center">
                    {currentIdx + 1}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Question
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleFlag(currentIdx)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    flagged[currentIdx]
                      ? 'bg-amber-100 text-amber-700 border border-amber-300'
                      : 'bg-slate-50 text-slate-500 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{flagged[currentIdx] ? 'Flagged for Review' : 'Flag Question'}</span>
                </button>
              </div>

              {/* Question Text */}
              <div className="text-base sm:text-lg font-bold text-slate-800 leading-relaxed">
                {renderMarkdown(examData.questions[currentIdx].question, { theme: 'light' })}
              </div>

              {/* 4 Options */}
              <div className="space-y-3 pt-2">
                {examData.questions[currentIdx].options.map((opt, oIdx) => {
                  const letter = String.fromCharCode(65 + oIdx);
                  const isSelected = userAnswers[currentIdx] === oIdx;
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() => handleSelectOption(currentIdx, oIdx)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start gap-3.5 cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50 border-indigo-400 text-indigo-900 shadow-sm ring-2 ring-indigo-500/20'
                          : 'bg-slate-50/60 border-slate-200 hover:bg-slate-100/80 text-slate-700'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white border border-slate-300 text-slate-600'
                        }`}
                      >
                        {letter}
                      </div>
                      <div className="text-sm font-semibold leading-relaxed pt-0.5">
                        {renderMarkdown(opt, { theme: 'light' })}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Bottom navigation buttons */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx(prev => prev - 1)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    currentIdx === 0
                      ? 'opacity-40 cursor-not-allowed text-slate-400'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                {currentIdx < examData.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx(prev => prev + 1)}
                    className="flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-200 transition-all cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitExam}
                    className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-200 transition-all cursor-pointer"
                  >
                    <span>Finish Exam</span>
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Question Palette Sidebar */}
            <div className="sm-card p-5 space-y-4 bg-white border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  Question Palette
                </h4>
                <span className="text-[10px] font-bold text-slate-400">
                  {Object.keys(userAnswers).length} / {examData.questions.length}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {examData.questions.map((_, i) => {
                  const isAns = userAnswers[i] !== undefined;
                  const isCurrent = i === currentIdx;
                  const isFlag = flagged[i];

                  let btnStyle = 'bg-slate-100 text-slate-600 border-slate-200';
                  if (isAns) btnStyle = 'bg-indigo-600 text-white border-indigo-600 shadow-xs';
                  if (isFlag) btnStyle = 'bg-amber-100 text-amber-800 border-amber-300';
                  if (isCurrent) btnStyle += ' ring-2 ring-indigo-400 ring-offset-1 font-black';

                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCurrentIdx(i)}
                      className={`h-9 rounded-xl border text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${btnStyle}`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 text-[10px] font-medium text-slate-500">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-indigo-600" />
                  <span>Answered</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-slate-100 border border-slate-300" />
                  <span>Unanswered</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-amber-100 border border-amber-400" />
                  <span>Flagged for Review</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── PHASE 3: RESULTS & SCORE BREAKDOWN ── */}
      {phase === 'result' && examData && (
        <div className="space-y-6 animate-fade-in">
          {/* Big Score Celebration Card */}
          <div className="sm-card p-6 md:p-10 text-center flex flex-col items-center space-y-6 bg-white border border-slate-200">
            <div
              className={`w-20 h-20 rounded-full flex items-center justify-center text-3xl font-black shadow-lg ${
                resultStats.scorePct >= 70
                  ? 'bg-emerald-100 text-emerald-600 shadow-emerald-200'
                  : 'bg-rose-100 text-rose-600 shadow-rose-200'
              }`}
            >
              {resultStats.grade}
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl md:text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                {resultStats.scorePct >= 70 ? 'Congratulations! Exam Passed 🎉' : 'Keep Practicing! Needs Review 📚'}
              </h2>
              <p className="text-slate-500 text-xs md:text-sm font-medium max-w-md mx-auto leading-relaxed">
                You scored <strong className="text-slate-800">{resultStats.scorePct}%</strong> on{' '}
                <strong className="text-slate-800">{examData.topic}</strong> ({resultStats.correct} out of {examData.questions.length} correct).
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-2xl">
              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-100 text-center">
                <span className="text-[10px] font-bold text-emerald-600 uppercase">Correct</span>
                <p className="text-xl font-black text-emerald-700 mt-0.5">{resultStats.correct}</p>
              </div>
              <div className="p-3 bg-rose-50 rounded-2xl border border-rose-100 text-center">
                <span className="text-[10px] font-bold text-rose-600 uppercase">Incorrect</span>
                <p className="text-xl font-black text-rose-700 mt-0.5">{resultStats.incorrect}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Unanswered</span>
                <p className="text-xl font-black text-slate-700 mt-0.5">{resultStats.unanswered}</p>
              </div>
              <div className="p-3 bg-indigo-50 rounded-2xl border border-indigo-100 text-center">
                <span className="text-[10px] font-bold text-indigo-600 uppercase">Time Spent</span>
                <p className="text-xl font-black text-indigo-700 mt-0.5">{formatTime(resultStats.durationSec)}</p>
              </div>
            </div>

            {/* Primary Action: Save missed questions to flashcards */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {resultStats.incorrect + resultStats.unanswered > 0 && (
                <button
                  type="button"
                  onClick={handleSaveMissedQuestionsAsDeck}
                  className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-200 flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Save Missed Questions as Flashcard Deck</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setUserAnswers({});
                  setFlagged({});
                  setCurrentIdx(0);
                  setStartTime(Date.now());
                  if (isTimed) setTimeRemaining(timeMinutes * 60);
                  setPhase('taking');
                }}
                className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake This Exam</span>
              </button>

              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="px-5 py-3 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Configure New Exam
              </button>
            </div>

            {savedDeckSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>{savedDeckSuccess}</span>
                <button
                  onClick={() => setActiveTab('flashcards')}
                  className="ml-auto underline hover:text-emerald-900 cursor-pointer"
                >
                  View in Flashcards →
                </button>
              </div>
            )}
          </div>

          {/* Question by Question Detailed Review */}
          <div className="sm-card p-6 md:p-8 space-y-6 bg-white border border-slate-200">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                Detailed Question Review &amp; Explanations
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                Review your choices, check the correct solutions, and understand the core concept behind each question.
              </p>
            </div>

            <div className="space-y-4">
              {examData.questions.map((q, idx) => {
                const userChoice = userAnswers[idx];
                const isCorrect = userChoice === q.correctIndex;
                const isSkipped = userChoice === undefined;

                return (
                  <div
                    key={q.id || idx}
                    className={`p-5 rounded-2xl border transition-all space-y-3.5 ${
                      isCorrect
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : isSkipped
                        ? 'bg-slate-50/70 border-slate-200'
                        : 'bg-rose-50/40 border-rose-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-white border text-xs font-black flex items-center justify-center text-slate-700">
                          {idx + 1}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            isCorrect
                              ? 'bg-emerald-100 text-emerald-700'
                              : isSkipped
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {isCorrect ? 'Correct ✓' : isSkipped ? 'Skipped' : 'Incorrect ✗'}
                        </span>
                      </div>
                    </div>

                    {/* Question text */}
                    <div className="text-sm font-bold text-slate-800">
                      {renderMarkdown(q.question, { theme: 'light' })}
                    </div>

                    {/* Options list */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {q.options.map((opt, oIdx) => {
                        const letter = String.fromCharCode(65 + oIdx);
                        const isChosen = userChoice === oIdx;
                        const isRight = q.correctIndex === oIdx;

                        let style = 'bg-white border-slate-200 text-slate-600';
                        if (isRight) style = 'bg-emerald-100/70 border-emerald-300 text-emerald-900 font-bold';
                        else if (isChosen && !isRight) style = 'bg-rose-100/70 border-rose-300 text-rose-900 font-bold';

                        return (
                          <div
                            key={oIdx}
                            className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${style}`}
                          >
                            <span className="w-5 h-5 rounded-full bg-white text-slate-700 font-bold text-[10px] flex items-center justify-center shrink-0 border border-slate-200">
                              {letter}
                            </span>
                            <span className="truncate">{opt}</span>
                            {isRight && <CheckCircle className="w-3.5 h-3.5 text-emerald-600 ml-auto shrink-0" />}
                            {isChosen && !isRight && <XCircle className="w-3.5 h-3.5 text-rose-600 ml-auto shrink-0" />}
                          </div>
                        );
                      })}
                    </div>

                    {/* AI Explanation Box */}
                    <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1 text-xs">
                      <div className="flex items-center gap-1.5 text-indigo-700 font-extrabold text-[11px]">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                        <span>AI Conceptual Explanation</span>
                      </div>
                      <div className="text-slate-600 leading-relaxed font-medium">
                        {renderMarkdown(q.explanation, { theme: 'light' })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
