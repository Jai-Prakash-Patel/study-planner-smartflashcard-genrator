'use client';

import React, { useState, useMemo } from 'react';
import {
  Sparkles, BookOpen, HelpCircle, FileText, CheckCircle2,
  XCircle, ArrowRight, ArrowLeft, RotateCcw, Copy, ExternalLink, Download,
  Layers, Search, Check, AlertCircle, Play, Key, Clock
} from 'lucide-react';
import {
  generateStudyMaterialFromTranscript,
  VideoStudyMaterial,
  QuizQuestion
} from '@/lib/gemini';
import { saveDeck, Deck, Flashcard, ensureGeminiKeyAvailable } from '@/lib/storage';
import { extractYouTubeVideoId } from '@/lib/youtube';

function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
    </svg>
  );
}

interface YouTubeConverterProps {
  setActiveTab: (tab: string) => void;
  setSelectedDeckId?: (id: string) => void;
  openApiKeyModal?: () => void;
}

interface TranscriptSegment {
  timestamp: string;
  seconds: number;
  text: string;
}

interface VideoMetadata {
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  wordCount: number;
  durationMinutes: number;
}

const SAMPLE_VIDEOS = [
  {
    title: '3Blue1Brown - Neural Networks',
    url: 'https://www.youtube.com/watch?v=aircAruvnKk',
  },
  {
    title: 'MIT - Introduction to Algorithms',
    url: 'https://www.youtube.com/watch?v=ZA-tUyM_y7s',
  },
  {
    title: 'Veritasium - The Simplest Math Problem',
    url: 'https://www.youtube.com/watch?v=094y1Z2wpJg',
  },
];

export default function YouTubeConverter({
  setActiveTab,
  setSelectedDeckId,
  openApiKeyModal,
}: YouTubeConverterProps) {
  // Input state
  const [url, setUrl] = useState('');
  const [quizCount, setQuizCount] = useState(5);
  const [cardCount, setCardCount] = useState(8);

  // Process status
  const [loadingStep, setLoadingStep] = useState<null | 'transcript' | 'ai'>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetched data
  const [videoMeta, setVideoMeta] = useState<VideoMetadata | null>(null);
  const [transcript, setTranscript] = useState<TranscriptSegment[]>([]);
  const [studyMaterial, setStudyMaterial] = useState<VideoStudyMaterial | null>(null);

  // Active view tab in results
  const [activeView, setActiveView] = useState<'quiz' | 'flashcards' | 'transcript'>('quiz');

  // Interactive Quiz state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showQuizResults, setShowQuizResults] = useState(false);

  // Flashcards state
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
  const [savedDeckId, setSavedDeckId] = useState<string | null>(null);

  // Transcript search
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  // Handle URL generation
  const handleConvert = async (targetUrl?: string) => {
    const rawInput = typeof targetUrl === 'string' ? targetUrl : url;
    const inputUrl = rawInput.trim();
    if (!inputUrl) {
      setError('Please provide a valid YouTube video URL.');
      return;
    }

    const videoId = extractYouTubeVideoId(inputUrl);
    if (!videoId) {
      setError(
        'Could not extract Video ID. Please check the YouTube link format (e.g. youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/..., youtube.com/live/..., or an 11-character Video ID).'
      );
      return;
    }

    if (!(await ensureGeminiKeyAvailable())) {
      setError('Gemini API key is required to generate quiz and flashcards. Please set your key.');
      openApiKeyModal?.();
      return;
    }

    setError(null);
    setStudyMaterial(null);
    setSelectedAnswers({});
    setShowQuizResults(false);
    setFlippedCards({});
    setSavedDeckId(null);

    try {
      // Step 1: Fetch Transcript & Metadata from our API route
      setLoadingStep('transcript');
      const res = await fetch('/api/youtube/transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: inputUrl }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error || 'Failed to extract transcript from YouTube.');
        setLoadingStep(null);
        return;
      }

      setVideoMeta({
        videoId: data.videoId,
        title: data.title,
        author: data.author,
        thumbnail: data.thumbnail,
        wordCount: data.wordCount,
        durationMinutes: data.durationMinutes,
      });
      setTranscript(data.transcript);

      // Step 2: Generate Quiz & Flashcards using Gemini
      setLoadingStep('ai');
      const generated = await generateStudyMaterialFromTranscript(
        data.fullText,
        data.title,
        quizCount,
        cardCount
      );

      setStudyMaterial(generated);
      setLoadingStep(null);
      setActiveView('quiz');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Something went wrong while processing the video.';
      setError(message);
      setLoadingStep(null);
    }
  };

  // Save generated flashcards as a new Deck in localStorage
  const handleSaveToDecks = () => {
    if (!studyMaterial || !videoMeta) return;

    const newCards: Flashcard[] = studyMaterial.flashcards.map((c, i) => ({
      id: `yt-card-${Date.now()}-${i}`,
      question: c.question,
      answer: c.answer,
      hint: c.hint,
      interval: 1,
      repetitions: 0,
      easeFactor: 2.5,
      dueDate: new Date().toISOString(),
    }));

    const deckId = `deck-yt-${videoMeta.videoId}-${Date.now()}`;
    const newDeck: Deck = {
      id: deckId,
      name: videoMeta.title.slice(0, 50),
      description: `Generated from YouTube: "${videoMeta.title}" (${videoMeta.author})`,
      createdAt: new Date().toISOString(),
      cards: newCards,
    };

    saveDeck(newDeck);
    setSavedDeckId(deckId);
  };

  // Jump to study in Flashcards tab
  const handleStudyInFlashcards = () => {
    if (savedDeckId) {
      setSelectedDeckId?.(savedDeckId);
      setActiveTab('flashcards');
    } else {
      handleSaveToDecks();
      setTimeout(() => {
        setActiveTab('flashcards');
      }, 100);
    }
  };

  // Copy full transcript to clipboard
  const handleCopyTranscript = () => {
    if (transcript.length === 0) return;
    const text = transcript.map(t => `[${t.timestamp}] ${t.text}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopiedTranscript(true);
    setTimeout(() => setCopiedTranscript(false), 2000);
  };

  // Download transcript as .txt file
  const handleDownloadTranscript = () => {
    if (!videoMeta || transcript.length === 0) return;
    const text = `# ${videoMeta.title}\nBy ${videoMeta.author}\n\n` +
      transcript.map(t => `[${t.timestamp}] ${t.text}`).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${videoMeta.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_transcript.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Filtered transcript search
  const filteredTranscript = useMemo(() => {
    if (!transcriptSearch.trim()) return transcript;
    const q = transcriptSearch.toLowerCase();
    return transcript.filter(t => t.text.toLowerCase().includes(q));
  }, [transcript, transcriptSearch]);

  // Quiz calculations
  const totalQuestions = studyMaterial?.quiz.length || 0;
  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = useMemo(() => {
    if (!studyMaterial) return 0;
    return studyMaterial.quiz.reduce((acc, q, idx) => {
      return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
    }, 0);
  }, [studyMaterial, selectedAnswers]);

  return (
    <div className="space-y-8 max-w-6xl mx-auto min-w-0 pb-12">
      {/* ── Hero Banner ── */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
        style={{
          background: 'linear-gradient(135deg, #b91c1c 0%, #dc2626 50%, #4338ca 100%)',
          boxShadow: '0 8px 32px rgba(220, 38, 38, 0.25)',
        }}
      >
        <div className="absolute -top-12 -right-12 w-56 h-56 rounded-full bg-white/10 blur-xl pointer-events-none" />
        <div className="absolute -bottom-10 right-32 w-40 h-40 rounded-full bg-indigo-500/20 blur-xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold mb-3 backdrop-blur-sm">
            <YoutubeIcon className="w-4 h-4 text-red-300" />
            <span>AI Video Learning Suite</span>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
            YouTube to Transcript, Quiz &amp; Flashcards
          </h1>
          <p className="text-red-100 text-sm md:text-base mt-2 leading-relaxed">
            Paste any YouTube video link to extract its transcript, test your knowledge with an interactive quiz, and generate spaced-repetition flashcards in seconds.
          </p>
        </div>
      </div>

      {/* ── Input Card ── */}
      <div className="sm-card p-6 md:p-8 space-y-5">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Enter YouTube Video URL
          </label>
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-red-500">
                <YoutubeIcon className="w-5 h-5" />
              </div>
              <input
                type="text"
                placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                value={url}
                onChange={e => setUrl(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleConvert(); }}
                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-400 focus:bg-white transition-all shadow-inner"
              />
              {url && (
                <button
                  onClick={() => setUrl('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold p-1 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              onClick={() => handleConvert()}
              disabled={loadingStep !== null}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-sm shadow-md shadow-red-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {loadingStep !== null ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Study Kit</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Options & Sample Chips */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
          {/* Sample videos */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400">Try Sample:</span>
            {SAMPLE_VIDEOS.map((sample, i) => (
              <button
                key={i}
                disabled={loadingStep !== null}
                onClick={() => {
                  setUrl(sample.url);
                  handleConvert(sample.url);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
              >
                {sample.title}
              </button>
            ))}
          </div>

          {/* Counts */}
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-500">
            <div className="flex items-center gap-1.5">
              <span>Quiz:</span>
              <select
                value={quizCount}
                onChange={e => setQuizCount(Number(e.target.value))}
                className="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 font-bold focus:outline-none"
              >
                <option value={3}>3 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={10}>10 Questions</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <span>Cards:</span>
              <select
                value={cardCount}
                onChange={e => setCardCount(Number(e.target.value))}
                className="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 font-bold focus:outline-none"
              >
                <option value={5}>5 Cards</option>
                <option value={8}>8 Cards</option>
                <option value={12}>12 Cards</option>
              </select>
            </div>
          </div>
        </div>

        {/* Error notification */}
        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-xs font-bold text-red-800">Generation Error</p>
              <p className="text-xs text-red-600 mt-0.5">{error}</p>
            </div>
            {error.includes('API key') && openApiKeyModal && (
              <button
                onClick={openApiKeyModal}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold text-xs hover:bg-red-700 transition-colors cursor-pointer"
              >
                Set Key
              </button>
            )}
          </div>
        )}

        {/* Progress indicator during loading */}
        {loadingStep && (
          <div className="p-5 rounded-2xl bg-indigo-50/70 border border-indigo-100 space-y-3 animate-fade-in">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-indigo-900 flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-ping" />
                {loadingStep === 'transcript' ? 'Step 1/2: Extracting Video Transcript...' : 'Step 2/2: Generating Quiz & Flashcards via Gemini AI...'}
              </span>
              <span className="text-indigo-500 font-medium">Please wait...</span>
            </div>
            <div className="w-full h-2 rounded-full bg-indigo-200/60 overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                style={{ width: loadingStep === 'transcript' ? '45%' : '85%' }}
              />
            </div>
            <p className="text-[11px] text-indigo-600/80">
              {loadingStep === 'transcript'
                ? 'Parsing YouTube video metadata and retrieving closed captions segments...'
                : 'Synthesizing lecture takeaways, creating multiple-choice questions, and crafting active-recall cards...'}
            </p>
          </div>
        )}
      </div>

      {/* ── Results Container ── */}
      {videoMeta && studyMaterial && (
        <div className="space-y-6 animate-fade-in">
          {/* Back button */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => {
                setVideoMeta(null);
                setStudyMaterial(null);
                setTranscript([]);
                setUrl('');
                setError(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-red-600 bg-white border border-slate-200 hover:border-red-300 hover:bg-red-50/50 transition-all shadow-xs cursor-pointer group"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
              <span>← Convert Another Video</span>
            </button>
          </div>

          {/* Video Overview Card */}
          <div className="sm-card p-5 flex flex-col md:flex-row items-center md:items-start gap-5">
            <div className="relative w-full md:w-56 aspect-video rounded-2xl overflow-hidden shadow-md shrink-0 bg-slate-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={videoMeta.thumbnail}
                alt={videoMeta.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>{videoMeta.durationMinutes}m</span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-2 text-center md:text-left">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-red-100 text-red-700">
                  YouTube Video
                </span>
                <span className="text-[10px] font-medium text-slate-400">
                  {videoMeta.wordCount.toLocaleString()} Words Transcribed
                </span>
              </div>
              <h2 className="text-lg md:text-xl font-bold text-slate-800 leading-snug line-clamp-2">
                {videoMeta.title}
              </h2>
              <p className="text-xs text-slate-500 font-medium">Channel: {videoMeta.author}</p>

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
                <a
                  href={`https://www.youtube.com/watch?v=${videoMeta.videoId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Video</span>
                </a>
                <button
                  onClick={handleSaveToDecks}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    savedDeckId
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{savedDeckId ? '✓ Saved to Decks' : 'Save as Deck'}</span>
                </button>
                <button
                  onClick={handleStudyInFlashcards}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-all cursor-pointer shadow-sm shadow-indigo-300"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Study in Flashcards →</span>
                </button>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2 overflow-x-auto">
            <button
              onClick={() => setActiveView('quiz')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeView === 'quiz'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>Interactive Quiz ({studyMaterial.quiz.length})</span>
            </button>

            <button
              onClick={() => setActiveView('flashcards')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeView === 'flashcards'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Flashcards ({studyMaterial.flashcards.length})</span>
            </button>

            <button
              onClick={() => setActiveView('transcript')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeView === 'transcript'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Transcript &amp; Summary</span>
            </button>
          </div>

          {/* ════ VIEW 1: INTERACTIVE QUIZ ════ */}
          {activeView === 'quiz' && (
            <div className="space-y-6">
              {/* Score bar */}
              <div className="sm-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="sm-card-title">Video Knowledge Assessment</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {answeredCount} of {totalQuestions} answered · Click an option to check your understanding
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {showQuizResults ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">Score:</span>
                      <span className="text-sm font-black px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {correctCount} / {totalQuestions} ({Math.round((correctCount / totalQuestions) * 100)}%)
                      </span>
                      <button
                        onClick={() => {
                          setSelectedAnswers({});
                          setShowQuizResults(false);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                        title="Retake Quiz"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setShowQuizResults(true)}
                      disabled={answeredCount === 0}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      Finish &amp; View Score
                    </button>
                  )}
                </div>
              </div>

              {/* Questions List */}
              <div className="space-y-4">
                {studyMaterial.quiz.map((q, qIndex) => {
                  const selected = selectedAnswers[qIndex];
                  const hasAnswered = selected !== undefined;
                  const isCorrect = selected === q.correctIndex;

                  return (
                    <div key={q.id || qIndex} className="sm-card p-6 space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-xl bg-indigo-50 text-indigo-700 font-black text-xs flex items-center justify-center shrink-0 border border-indigo-100">
                            {qIndex + 1}
                          </span>
                          <h4 className="text-sm sm:text-base font-bold text-slate-800 leading-snug">
                            {q.question}
                          </h4>
                        </div>

                        {hasAnswered && (
                          <div className="shrink-0">
                            {isCorrect ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                                <XCircle className="w-3.5 h-3.5" /> Incorrect
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Options */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {q.options.map((opt, optIndex) => {
                          const isOptionSelected = selected === optIndex;
                          const isOptionCorrect = optIndex === q.correctIndex;

                          let btnStyle = 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100';
                          if (hasAnswered) {
                            if (isOptionCorrect) {
                              btnStyle = 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold';
                            } else if (isOptionSelected) {
                              btnStyle = 'bg-rose-50 border-rose-300 text-rose-800 font-bold';
                            } else {
                              btnStyle = 'bg-slate-50 border-slate-200 text-slate-400 opacity-60';
                            }
                          } else if (isOptionSelected) {
                            btnStyle = 'bg-indigo-50 border-indigo-300 text-indigo-700 font-bold';
                          }

                          return (
                            <button
                              key={optIndex}
                              disabled={hasAnswered}
                              onClick={() => {
                                setSelectedAnswers(prev => ({ ...prev, [qIndex]: optIndex }));
                              }}
                              className={`p-3.5 rounded-xl border text-left text-xs transition-all flex items-start gap-2.5 cursor-pointer ${btnStyle}`}
                            >
                              <span className="w-5 h-5 rounded-md flex items-center justify-center font-bold text-[10px] shrink-0 border border-current">
                                {String.fromCharCode(65 + optIndex)}
                              </span>
                              <span className="flex-1 leading-snug">{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Explanation box */}
                      {hasAnswered && (
                        <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 text-xs space-y-1">
                          <p className="font-bold text-slate-700 flex items-center gap-1.5">
                            <span>💡 Explanation:</span>
                          </p>
                          <p className="text-slate-600 leading-relaxed">{q.explanation}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ════ VIEW 2: FLASHCARDS ════ */}
          {activeView === 'flashcards' && (
            <div className="space-y-6">
              <div className="sm-card p-5 flex items-center justify-between">
                <div>
                  <h3 className="sm-card-title">Generated Study Deck</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Click any card to flip and reveal the answer · Save deck to review using Spaced Repetition
                  </p>
                </div>
                <button
                  onClick={handleSaveToDecks}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all shadow-sm cursor-pointer"
                >
                  {savedDeckId ? '✓ Deck Saved!' : 'Save to Decks'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {studyMaterial.flashcards.map((c, i) => {
                  const isFlipped = !!flippedCards[i];
                  const showHint = !!revealedHints[i];

                  return (
                    <div
                      key={i}
                      onClick={() => setFlippedCards(prev => ({ ...prev, [i]: !prev[i] }))}
                      className="sm-card p-5 cursor-pointer select-none transition-all hover:shadow-md flex flex-col justify-between min-h-[160px]"
                      style={{
                        background: isFlipped ? '#f0fdf4' : '#ffffff',
                        borderColor: isFlipped ? '#bbf7d0' : '#e2e8f0',
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2.5">
                          <span
                            className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md"
                            style={{
                              background: isFlipped ? '#dcfce7' : '#eef2ff',
                              color: isFlipped ? '#166534' : '#4338ca',
                            }}
                          >
                            {isFlipped ? 'Answer' : 'Question'}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">Card {i + 1}</span>
                        </div>

                        {!isFlipped ? (
                          <p className="text-sm font-semibold text-slate-800 leading-snug">{c.question}</p>
                        ) : (
                          <p className="text-sm font-semibold text-emerald-900 leading-snug">{c.answer}</p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between mt-3" onClick={e => e.stopPropagation()}>
                        {c.hint ? (
                          showHint ? (
                            <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                              Hint: {c.hint}
                            </span>
                          ) : (
                            <button
                              onClick={() => setRevealedHints(prev => ({ ...prev, [i]: true }))}
                              className="text-[11px] font-bold text-amber-600 hover:text-amber-800 transition-colors"
                            >
                              💡 Show Hint
                            </button>
                          )
                        ) : (
                          <span />
                        )}
                        <span className="text-[10px] font-bold text-slate-400">Click to flip 🔁</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ════ VIEW 3: TRANSCRIPT & SUMMARY ════ */}
          {activeView === 'transcript' && (
            <div className="space-y-6">
              {/* Executive Summary Card */}
              <div className="sm-card p-6 space-y-4">
                <div className="flex items-center gap-2 text-indigo-600">
                  <Sparkles className="w-5 h-5" />
                  <h3 className="sm-card-title">AI Video Summary</h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {studyMaterial.summary}
                </p>

                {/* Key Takeaways */}
                {studyMaterial.keyTakeaways && studyMaterial.keyTakeaways.length > 0 && (
                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Core Key Takeaways
                    </h4>
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {studyMaterial.keyTakeaways.map((point, i) => (
                        <li key={i} className="text-xs text-slate-700 flex items-start gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
                          <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span className="leading-snug">{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Full Transcript Viewer with Search & Actions */}
              <div className="sm-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="sm-card-title flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-500" />
                      <span>Timestamped Transcript</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {filteredTranscript.length} segments found
                    </p>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-60">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search transcript..."
                        value={transcriptSearch}
                        onChange={e => setTranscriptSearch(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300"
                      />
                    </div>
                    <button
                      onClick={handleCopyTranscript}
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                      title="Copy full transcript"
                    >
                      {copiedTranscript ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={handleDownloadTranscript}
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                      title="Download transcript as .txt"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Transcript Segments list */}
                <div className="max-h-[500px] overflow-y-auto space-y-2 pr-2 border rounded-2xl p-3 bg-slate-50/50">
                  {filteredTranscript.map((t, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-white transition-colors border border-transparent hover:border-slate-200/80"
                    >
                      <a
                        href={`https://www.youtube.com/watch?v=${videoMeta.videoId}&t=${t.seconds}s`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-mono font-bold text-indigo-600 hover:underline px-2 py-0.5 rounded bg-indigo-50 border border-indigo-100 shrink-0"
                      >
                        {t.timestamp}
                      </a>
                      <p className="text-xs text-slate-700 leading-relaxed flex-1">{t.text}</p>
                    </div>
                  ))}
                  {filteredTranscript.length === 0 && (
                    <div className="text-center py-8 text-slate-400">
                      <p className="text-xs font-semibold">No transcript segments match &quot;{transcriptSearch}&quot;</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
