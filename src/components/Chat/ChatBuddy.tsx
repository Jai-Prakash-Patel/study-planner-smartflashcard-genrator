'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Send, X, Sparkles, Loader2, AlertTriangle, RefreshCw, Clock } from 'lucide-react';
import { getActiveSchedule, getDecks, ensureGeminiKeyAvailable } from '@/lib/storage';
import { askStudyBuddy } from '@/lib/gemini';
import { renderMarkdown } from '@/lib/markdown';

// Extract retry seconds from rate-limit error message
function parseRetrySeconds(msg: string): number | null {
  const match = msg.match(/retry in (\d+)/i);
  return match ? parseInt(match[1], 10) : null;
}

function isRateLimitError(msg: string) {
  return msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('quota');
}

// Rate-limit error bubble with live countdown
function RateLimitBubble({ message, onRetry }: { message: string; onRetry: () => void }) {
  const seconds = parseRetrySeconds(message);
  const [countdown, setCountdown] = useState(seconds ?? 30);
  const [canRetry, setCanRetry] = useState(seconds === null || seconds === 0);

  useEffect(() => {
    if (canRetry) return;
    const t = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { setCanRetry(true); clearInterval(t); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [canRetry]);

  return (
    <div className="p-3 bg-amber-950/60 border border-amber-500/40 rounded-2xl rounded-tl-none space-y-2 shadow-sm text-xs">
      <div className="flex items-center gap-2 text-amber-300 font-extrabold">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Rate Limit Reached</span>
      </div>
      <p className="text-amber-200/80 font-medium leading-relaxed">
        Free tier quota hit. Try again in a moment, or use a different Gemini API key.
      </p>
      {!canRetry ? (
        <div className="flex items-center gap-1.5 text-amber-400 font-bold">
          <Clock className="w-3 h-3" />
          <span>Auto-retry in {countdown}s…</span>
        </div>
      ) : (
        <button
          onClick={onRetry}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-lg font-bold transition-all"
        >
          <RefreshCw className="w-3 h-3" /> Retry Now
        </button>
      )}
    </div>
  );
}

export default function ChatBuddy() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'model'; text: string; isRateLimit?: boolean }>>([
    {
      role: 'model',
      text: "Hi! I'm **Zen**, your AI Study Buddy! ⚡\n\nAsk me to explain concepts, quiz you, or help organize your study goals!"
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastUserMessage, setLastUserMessage] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading]);

  const sendMessage = async (textToSend: string) => {
    if (!textToSend.trim()) return;
    if (!(await ensureGeminiKeyAvailable())) {
      alert('Please set your Gemini API Key in Settings or .env.local to use the AI Study Buddy.');
      return;
    }

    setLastUserMessage(textToSend);
    const newMessages = [...messages, { role: 'user' as const, text: textToSend }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    let studyContext = '';
    const activePlan = getActiveSchedule();
    if (activePlan) {
      studyContext += `Current Study Subject: ${activePlan.subject}. Level: ${activePlan.difficulty}. Progress: ${activePlan.progress}%.\n`;
    }
    const decks = getDecks();
    if (decks.length > 0) {
      studyContext += `Flashcard Decks: ${decks.map(d => `${d.name} (${d.cards.length} cards)`).join(', ')}.\n`;
    }

    try {
      const history = messages.map(m => ({ role: m.role, parts: m.text }));
      const reply = await askStudyBuddy(textToSend, history, studyContext);
      setMessages(prev => [...prev, { role: 'model', text: reply }]);
    } catch (err) {
      const msg = (err as Error).message || 'Could not connect. Check your API key.';
      const isRL = isRateLimitError(msg);
      setMessages(prev => [...prev, { role: 'model', text: msg, isRateLimit: isRL }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = (customMessage?: string) => {
    sendMessage(customMessage || input);
  };

  const handleRetry = () => {
    // Remove the last rate-limit error message and retry
    setMessages(prev => prev.filter((_, i) => i < prev.length - 1));
    sendMessage(lastUserMessage);
  };

  const quickActions = [
    { label: '✍️ Quiz me', message: 'Give me a 3-question quiz on my current study subject.' },
    { label: '🔬 Explain concept', message: 'Explain a key concept from my active study subject simply.' },
    { label: '🔥 Motivate me', message: 'I need some motivation to keep studying. Give me an inspiring tip!' },
  ];

  return (
    <>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="studybuddy-fab pulse-glow-indigo fixed bottom-6 right-6 z-40 p-3.5 md:p-4 shadow-xl transition-all"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        <MessageSquare className="w-4.5 h-4.5 text-white" />
        <span className="hidden md:inline text-white text-xs font-bold tracking-wide">Study Buddy</span>
      </button>

      {isOpen && (
        <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 bg-[#0a0d1a]/85 backdrop-blur-3xl border-l border-violet-500/15 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 text-slate-100">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-white/8 bg-gradient-to-r from-violet-950/80 via-[#0d1120] to-[#0a0d1a]">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-violet-500/15 border border-violet-500/25 text-violet-300">
                <Sparkles className="w-4 h-4 text-violet-400 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-sm text-white" style={{ fontFamily: 'var(--font-outfit)' }}>Zen — Study Buddy</h3>
                  <div className="flex items-end gap-0.5 h-4 px-1.5 py-0.5 bg-violet-950/60 rounded-full border border-violet-500/25">
                    <div className="voice-wave-bar"></div>
                    <div className="voice-wave-bar"></div>
                    <div className="voice-wave-bar"></div>
                  </div>
                </div>
                <span className="block text-[9px] text-slate-500 font-bold tracking-wide uppercase mt-0.5">AI Learning Assistant</span>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-full hover:bg-white/8 text-slate-500 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#070b14]/95">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col max-w-[88%] ${m.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'}`}>
                <span className="text-[9px] font-extrabold text-violet-400 mb-1 uppercase tracking-wider">
                  {m.role === 'user' ? 'You' : 'Zen'}
                </span>
                {m.isRateLimit ? (
                  <RateLimitBubble message={m.text} onRetry={handleRetry} />
                ) : (
                  <div className={`p-3 text-xs leading-relaxed rounded-2xl border space-y-1 ${
                    m.role === 'user'
                      ? 'bg-gradient-to-r from-violet-600 to-purple-600 border-violet-500/40 text-white rounded-tr-none shadow-md shadow-violet-500/20'
                      : 'bg-[#0f1426]/90 border-white/8 text-slate-200 rounded-tl-none shadow-sm font-medium'
                  }`}>
                    {renderMarkdown(m.text, { theme: 'dark' })}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex flex-col items-start max-w-[80%]">
                <span className="text-[9px] font-extrabold text-violet-400 mb-1 uppercase">Zen</span>
                <div className="p-3 bg-[#0f1426]/90 border border-white/8 rounded-2xl rounded-tl-none flex items-center gap-2 text-xs text-slate-400 shadow-sm font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                  <span>Synthesizing answer...</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Actions */}
          {messages.length === 1 && (
            <div className="px-4 py-3 flex flex-wrap gap-1.5 border-t border-white/8 bg-[#070b14]/90 backdrop-blur-md">
              {quickActions.map((action, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(action.message)}
                  className="text-[10px] bg-violet-950/70 hover:bg-violet-900/80 border border-violet-500/30 text-violet-200 font-extrabold px-3 py-1.5 rounded-full transition-all shadow-sm hover:scale-105"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <div className="p-3.5 border-t border-white/8 bg-[#0a0d1a] flex gap-2">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask Zen anything..."
              className="flex-1 bg-[#070b14] border border-violet-500/25 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20 transition-all font-semibold shadow-inner"
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
              disabled={loading}
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={loading || !input.trim()}
              className="p-2.5 bg-gradient-to-r from-violet-600 via-purple-600 to-violet-600 hover:opacity-90 disabled:opacity-40 text-white rounded-xl shadow-lg shadow-violet-500/20 transition-all active:scale-95 flex items-center justify-center"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
