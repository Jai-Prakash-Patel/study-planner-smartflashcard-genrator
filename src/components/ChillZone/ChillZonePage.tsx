'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Headphones, Play, Pause, Volume2, VolumeX, Sparkles, Gamepad2,
  Smile, RefreshCw, Trophy, Zap, Award, CheckCircle, HelpCircle,
  Flame, Heart, Music, Waves, Coffee, Wind, Eye, RotateCcw,
  Compass, ChevronRight, ChevronLeft, Lightbulb, BookOpen
} from 'lucide-react';
import { soundEngine } from '@/lib/audioEngine';
import {
  STUDY_JOKES, FUN_FACTS, RIDDLES, SCRAMBLE_WORDS,
  MEMORY_CARDS_DATA, StudyJoke, FunFact, Riddle
} from '@/lib/chillData';
import { askStudyBuddy } from '@/lib/gemini';
import { ensureGeminiKeyAvailable } from '@/lib/storage';

interface ChillZoneProps {
  setActiveTab: (tab: string) => void;
}

export default function ChillZonePage({ setActiveTab }: ChillZoneProps) {
  const [activeSection, setActiveSection] = useState<'audio' | 'games' | 'companion' | 'zen'>('audio');

  // --- AUDIO STATE ---
  const [isLofiPlaying, setIsLofiPlaying] = useState(false);
  const [lofiVolume, setLofiVolume] = useState(0.4);
  const [activeAmbients, setActiveAmbients] = useState<Record<string, boolean>>({
    rain: false,
    cafe: false,
    fire: false,
    binaural: false,
    waves: false,
  });
  const [ambientVolumes, setAmbientVolumes] = useState<Record<string, number>>({
    rain: 0.4,
    cafe: 0.35,
    fire: 0.3,
    binaural: 0.35,
    waves: 0.35,
  });

  useEffect(() => {
    setIsLofiPlaying(soundEngine.isLoFiActive());
    const unsub = soundEngine.subscribe(() => {
      setIsLofiPlaying(soundEngine.isLoFiActive());
    });
    return unsub;
  }, []);

  const handleToggleLofi = () => {
    soundEngine.toggleLoFi(lofiVolume);
    setIsLofiPlaying(soundEngine.isLoFiActive());
  };

  const handleLofiVolChange = (v: number) => {
    setLofiVolume(v);
    soundEngine.setLoFiVolume(v);
  };

  const handleToggleAmbient = (key: 'rain' | 'cafe' | 'fire' | 'binaural' | 'waves') => {
    const next = !activeAmbients[key];
    setActiveAmbients(prev => ({ ...prev, [key]: next }));
    soundEngine.toggleAmbient(key, next, ambientVolumes[key]);
  };

  const handleAmbientVolChange = (key: string, vol: number) => {
    setAmbientVolumes(prev => ({ ...prev, [key]: vol }));
    soundEngine.setAmbientVolume(key, vol);
  };

  const applyPreset = (preset: 'deep-focus' | 'night-cafe' | 'cozy-fireplace') => {
    if (!soundEngine.isLoFiActive()) {
      soundEngine.startLoFi(0.4);
      setIsLofiPlaying(true);
    }
    if (preset === 'deep-focus') {
      soundEngine.toggleAmbient('rain', true, 0.45);
      soundEngine.toggleAmbient('binaural', true, 0.3);
      soundEngine.toggleAmbient('cafe', false);
      soundEngine.toggleAmbient('fire', false);
      setActiveAmbients({ rain: true, binaural: true, cafe: false, fire: false, waves: false });
    } else if (preset === 'night-cafe') {
      soundEngine.toggleAmbient('cafe', true, 0.4);
      soundEngine.toggleAmbient('rain', false);
      soundEngine.toggleAmbient('fire', false);
      soundEngine.toggleAmbient('binaural', false);
      setActiveAmbients({ rain: false, binaural: false, cafe: true, fire: false, waves: false });
    } else if (preset === 'cozy-fireplace') {
      soundEngine.toggleAmbient('fire', true, 0.4);
      soundEngine.toggleAmbient('waves', false);
      soundEngine.toggleAmbient('rain', false);
      setActiveAmbients({ rain: false, binaural: false, cafe: false, fire: true, waves: false });
    }
  };

  // --- MEMORY MATCH GAME STATE ---
  type Card = { uid: string; id: string; symbol: string; name: string; isFlipped: boolean; isMatched: boolean };
  const [cards, setCards] = useState<Card[]>([]);
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [gameScore, setGameScore] = useState(0);
  const [gameMoves, setGameMoves] = useState(0);
  const [gameWon, setGameWon] = useState(false);

  const initMemoryGame = () => {
    // 6 pairs = 12 cards
    const slice = MEMORY_CARDS_DATA.slice(0, 6);
    const deck: Card[] = [...slice, ...slice]
      .sort(() => Math.random() - 0.5)
      .map((item, idx) => ({
        uid: `${item.id}-${idx}`,
        id: item.id,
        symbol: item.symbol,
        name: item.name,
        isFlipped: false,
        isMatched: false,
      }));
    setCards(deck);
    setFlippedCards([]);
    setGameMoves(0);
    setGameScore(0);
    setGameWon(false);
  };

  useEffect(() => {
    initMemoryGame();
  }, []);

  const handleCardClick = (idx: number) => {
    if (flippedCards.length === 2 || cards[idx].isFlipped || cards[idx].isMatched) return;

    const newCards = [...cards];
    newCards[idx].isFlipped = true;
    setCards(newCards);

    const newFlipped = [...flippedCards, idx];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      setGameMoves(m => m + 1);
      const [firstIdx, secondIdx] = newFlipped;
      if (newCards[firstIdx].id === newCards[secondIdx].id) {
        // Matched!
        setTimeout(() => {
          newCards[firstIdx].isMatched = true;
          newCards[secondIdx].isMatched = true;
          setCards([...newCards]);
          setFlippedCards([]);
          setGameScore(s => s + 100);
          addPetXp(30);

          if (newCards.every(c => c.isMatched)) {
            setGameWon(true);
          }
        }, 400);
      } else {
        // Not matched
        setTimeout(() => {
          newCards[firstIdx].isFlipped = false;
          newCards[secondIdx].isFlipped = false;
          setCards([...newCards]);
          setFlippedCards([]);
        }, 900);
      }
    }
  };

  // --- WORD SCRAMBLE GAME STATE ---
  const [scrambleIdx, setScrambleIdx] = useState(0);
  const [userScrambleInput, setUserScrambleInput] = useState('');
  const [scrambleMessage, setScrambleMessage] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [scrambleScore, setScrambleScore] = useState(0);

  const currentScramble = SCRAMBLE_WORDS[scrambleIdx % SCRAMBLE_WORDS.length];
  const scrambledWord = React.useMemo(() => {
    const letters = currentScramble.word.split('');
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    const res = letters.join('');
    return res === currentScramble.word ? letters.reverse().join('') : res;
  }, [currentScramble.word]);

  const handleCheckScramble = (e: React.FormEvent) => {
    e.preventDefault();
    if (userScrambleInput.trim().toUpperCase() === currentScramble.word) {
      setScrambleMessage('correct');
      setScrambleScore(s => s + 50);
      addPetXp(20);
      setTimeout(() => {
        setUserScrambleInput('');
        setScrambleMessage('idle');
        setScrambleIdx(i => i + 1);
      }, 1200);
    } else {
      setScrambleMessage('wrong');
      setTimeout(() => setScrambleMessage('idle'), 1500);
    }
  };

  // --- STUDY COMPANION "NOVA" STATE ---
  const [petXp, setPetXp] = useState(120);
  const [petMood, setPetMood] = useState<'happy' | 'hyped' | 'studying' | 'laughing'>('happy');
  const [companionBubble, setCompanionBubble] = useState<string>(
    "Hey! Studying hard? Take a 2-minute chill break with me so your brain stays fresh! 🦉✨"
  );
  const [activeItem, setActiveItem] = useState<'joke' | 'fact' | 'riddle'>('joke');
  const [jokeIdx, setJokeIdx] = useState(0);
  const [factIdx, setFactIdx] = useState(0);
  const [riddleIdx, setRiddleIdx] = useState(0);
  const [showRiddleAnswer, setShowRiddleAnswer] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);

  const petLevel = Math.floor(petXp / 100) + 1;
  const petNextLevelXp = petLevel * 100;
  const petCurrentLevelProgress = ((petXp % 100) / 100) * 100;

  const addPetXp = (amount: number) => {
    setPetXp(prev => prev + amount);
    setPetMood('hyped');
    setTimeout(() => setPetMood('happy'), 3000);
  };

  const handleNextJoke = () => {
    const nextIdx = (jokeIdx + 1) % STUDY_JOKES.length;
    setJokeIdx(nextIdx);
    setActiveItem('joke');
    setPetMood('laughing');
    setCompanionBubble(`${STUDY_JOKES[nextIdx].setup} 👉 ${STUDY_JOKES[nextIdx].punchline}`);
  };

  const handleNextFact = () => {
    const nextIdx = (factIdx + 1) % FUN_FACTS.length;
    setFactIdx(nextIdx);
    setActiveItem('fact');
    setPetMood('studying');
    setCompanionBubble(`🧠 Brain Fact: ${FUN_FACTS[nextIdx].fact}`);
  };

  const handleNextRiddle = () => {
    const nextIdx = (riddleIdx + 1) % RIDDLES.length;
    setRiddleIdx(nextIdx);
    setShowRiddleAnswer(false);
    setActiveItem('riddle');
    setPetMood('happy');
    setCompanionBubble(`🧩 Riddle: ${RIDDLES[nextIdx].question}`);
  };

  const handleAskAiJoke = async () => {
    if (!(await ensureGeminiKeyAvailable())) {
      setCompanionBubble("Please add your Gemini API key in Settings to generate infinite AI jokes & fun facts! 🤖");
      return;
    }
    setAiGenerating(true);
    try {
      const prompt = "Give me one hilarious, short study/programming joke or witty one-liner in simple English or Hinglish with emojis.";
      const res = await askStudyBuddy(prompt, []);
      setCompanionBubble(res);
      setPetMood('laughing');
      addPetXp(15);
    } catch {
      setCompanionBubble("The internet hiccuped! Here's a classic: Why did the loop get dizzy? It went for 1000 iterations! 😂");
    } finally {
      setAiGenerating(false);
    }
  };

  // --- ZEN & BREATHING STATE ---
  const [zenPhase, setZenPhase] = useState<'Inhale' | 'Hold' | 'Exhale'>('Inhale');
  const [zenCounter, setZenCounter] = useState(4);
  const [zenRunning, setZenRunning] = useState(false);

  useEffect(() => {
    if (!zenRunning) return;
    const timer = setInterval(() => {
      setZenCounter(prev => {
        if (prev <= 1) {
          if (zenPhase === 'Inhale') {
            setZenPhase('Hold');
            return 7;
          } else if (zenPhase === 'Hold') {
            setZenPhase('Exhale');
            return 8;
          } else {
            setZenPhase('Inhale');
            return 4;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [zenRunning, zenPhase]);

  return (
    <div className="space-y-8 animate-fade-in pb-16">
      {/* ── Top Hero Banner ── */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-2xl"
        style={{
          background: 'linear-gradient(135deg, #181824 0%, #2e1065 50%, #1e1b4b 100%)',
          boxShadow: '0 12px 40px rgba(79, 70, 229, 0.25)',
        }}
      >
        <div className="absolute -top-12 -right-12 w-64 h-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute -bottom-10 right-20 w-48 h-48 rounded-full bg-purple-500/10 blur-2xl" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-indigo-300 animate-pulse" />
              <span>Anti-Boredom & Recharge Lounge</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
              Study Chill & Arcade Zone 🎧✨
            </h1>
            <p className="text-indigo-200 text-sm leading-relaxed">
              Padhte padhte bor mat ho! Lo-Fi chill beats suno, ambient rain & cafe soundscapes mix karo, 2-minute ke quick brain games khelo, aur Nova the Owl se jokes & facts suno!
            </p>
          </div>

          {/* Quick Audio Pill in Banner */}
          <div className="bg-white/10 backdrop-blur-md border border-white/15 p-4 rounded-2xl flex items-center gap-4 shrink-0 shadow-lg">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${isLofiPlaying ? 'bg-indigo-500 text-white animate-pulse' : 'bg-white/10 text-white/70'}`}>
              <Headphones className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-white/60 font-semibold">Lo-Fi Beats Radio</p>
              <p className="text-sm font-black text-white">{isLofiPlaying ? '🎵 Playing Warm Chords' : 'Paused'}</p>
            </div>
            <button
              onClick={handleToggleLofi}
              className={`p-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                isLofiPlaying
                  ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-lg shadow-rose-500/30'
                  : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/30'
              }`}
            >
              {isLofiPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
            </button>
          </div>
        </div>

        {/* Section Navigation Pills */}
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-6 border-t border-white/10">
          {[
            { id: 'audio', label: '🎧 Lo-Fi & Soundscapes', icon: Headphones },
            { id: 'games', label: '🎮 2-Min Brain Arcade', icon: Gamepad2 },
            { id: 'companion', label: '🦉 Nova Study Companion', icon: Smile },
            { id: 'zen', label: '🧘 1-Min Zen & Eye Relief', icon: Eye },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSection(tab.id as typeof activeSection)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-indigo-950 shadow-md scale-105'
                    : 'bg-white/10 text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── SECTION 1: LO-FI & SOUNDSCAPES ── */}
      {activeSection === 'audio' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          {/* Left 2 Cols: Main Lo-Fi Vinyl Player */}
          <div className="lg:col-span-2 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                  Lo-Fi Chill Synth & Vinyl Player 🎶
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Relaxing warm Rhodes chords + subtle vinyl dust, designed scientifically to induce alpha wave focus.
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${isLofiPlaying ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                {isLofiPlaying ? '● Active in Background' : '○ Offline'}
              </span>
            </div>

            {/* Turntable Vinyl Graphic */}
            <div className="relative rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white overflow-hidden shadow-inner flex flex-col sm:flex-row items-center justify-around gap-6">
              {/* Vinyl Disc with rotation */}
              <div className="relative w-40 h-40 sm:w-48 sm:h-48 shrink-0 flex items-center justify-center">
                <div
                  className={`w-full h-full rounded-full border-4 border-slate-700 bg-gradient-to-tr from-slate-950 via-slate-800 to-slate-950 shadow-2xl flex items-center justify-center relative ${
                    isLofiPlaying ? 'animate-spin' : ''
                  }`}
                  style={{ animationDuration: '8s' }}
                >
                  {/* Vinyl Grooves */}
                  <div className="absolute inset-4 rounded-full border border-slate-700/60" />
                  <div className="absolute inset-8 rounded-full border border-slate-700/50" />
                  <div className="absolute inset-12 rounded-full border border-slate-700/40" />
                  {/* Center Label */}
                  <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-[10px] font-black text-white text-center shadow-md">
                    LO-FI<br />CHILL
                  </div>
                </div>
                {/* Center hole */}
                <div className="absolute w-3 h-3 rounded-full bg-slate-900 border border-white/20" />
              </div>

              {/* Player Controls */}
              <div className="space-y-4 text-center sm:text-left flex-1 max-w-sm">
                <div>
                  <span className="text-[10px] font-bold tracking-wider uppercase text-indigo-400">Station</span>
                  <h3 className="text-xl font-black text-white">Midnight Coffee & Code</h3>
                  <p className="text-xs text-indigo-200/80 mt-1">Dm9 → G13 → Cmaj9 → Am9 Chill Progression</p>
                </div>

                {/* Simulated Audio Spectrum Waves */}
                <div className="flex items-center gap-1.5 h-8 justify-center sm:justify-start">
                  {[40, 75, 50, 90, 60, 30, 80, 55, 95, 70, 45, 65, 85, 40].map((h, i) => (
                    <div
                      key={i}
                      className={`w-1.5 rounded-full bg-indigo-400/80 transition-all ${isLofiPlaying ? 'animate-pulse' : 'opacity-30'}`}
                      style={{
                        height: isLofiPlaying ? `${Math.max(15, (h * (i % 2 === 0 ? 0.9 : 0.6)))}%` : '15%',
                        animationDelay: `${i * 120}ms`,
                      }}
                    />
                  ))}
                </div>

                {/* Master Volume Slider */}
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between text-xs text-indigo-200">
                    <span className="flex items-center gap-1 font-bold">
                      <Volume2 className="w-3.5 h-3.5" /> Lo-Fi Volume
                    </span>
                    <span>{Math.round(lofiVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={lofiVolume}
                    onChange={e => handleLofiVolChange(parseFloat(e.target.value))}
                    className="w-full accent-indigo-500 cursor-pointer h-1.5 bg-white/20 rounded-lg"
                  />
                </div>

                {/* Big Toggle Button */}
                <button
                  onClick={handleToggleLofi}
                  className={`w-full py-3 px-6 rounded-2xl font-extrabold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg ${
                    isLofiPlaying
                      ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/30'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30'
                  }`}
                >
                  {isLofiPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-white" />
                      <span>Pause Lo-Fi Beats</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-white" />
                      <span>Start Lo-Fi Study Radio</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Focus Presets */}
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">⚡ Quick Mood Presets</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  onClick={() => applyPreset('deep-focus')}
                  className="p-3 rounded-2xl bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200 text-left transition-all cursor-pointer group"
                >
                  <p className="text-xs font-black text-indigo-900 group-hover:text-indigo-700">🌧️ Deep Focus</p>
                  <p className="text-[11px] text-indigo-600 mt-0.5">Lo-Fi + Rain + 14Hz Alpha</p>
                </button>
                <button
                  onClick={() => applyPreset('night-cafe')}
                  className="p-3 rounded-2xl bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200 text-left transition-all cursor-pointer group"
                >
                  <p className="text-xs font-black text-amber-900 group-hover:text-amber-700">☕ Cozy Cafe</p>
                  <p className="text-[11px] text-amber-600 mt-0.5">Lo-Fi + Warm Cafe Murmur</p>
                </button>
                <button
                  onClick={() => applyPreset('cozy-fireplace')}
                  className="p-3 rounded-2xl bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200 text-left transition-all cursor-pointer group"
                >
                  <p className="text-xs font-black text-rose-900 group-hover:text-rose-700">🔥 Campfire Night</p>
                  <p className="text-[11px] text-rose-600 mt-0.5">Lo-Fi + Crackling Wood</p>
                </button>
              </div>
            </div>
          </div>

          {/* Right Col: Ambient Soundboard Mixer */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                  Ambient Soundboard
                </h3>
                <p className="text-[11px] text-slate-500">Layer sounds on top of your study session</p>
              </div>
              <button
                onClick={() => soundEngine.stopAll()}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 px-2.5 py-1 rounded-xl cursor-pointer"
              >
                Mute All
              </button>
            </div>

            <div className="space-y-3">
              {[
                { key: 'rain', label: 'Rainy Window', icon: '🌧️', desc: 'Pink noise droplets' },
                { key: 'cafe', label: 'Coffee Shop', icon: '☕', desc: 'Espresso hum & vibes' },
                { key: 'fire', label: 'Campfire', icon: '🔥', desc: 'Wood crackle' },
                { key: 'binaural', label: '14Hz Alpha Wave', icon: '🧠', desc: 'Binaural focus frequency' },
                { key: 'waves', label: 'Ocean Tide', icon: '🌊', desc: 'Rhythmic breath waves' },
              ].map(sound => {
                const isActive = activeAmbients[sound.key];
                const vol = ambientVolumes[sound.key] ?? 0.3;
                return (
                  <div
                    key={sound.key}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      isActive
                        ? 'bg-indigo-50/70 border-indigo-200 shadow-xs'
                        : 'bg-slate-50 border-slate-200/70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{sound.icon}</span>
                        <div>
                          <p className="text-xs font-extrabold text-slate-800">{sound.label}</p>
                          <p className="text-[10px] text-slate-400">{sound.desc}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleToggleAmbient(sound.key as any)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {isActive ? 'Active' : 'Turn On'}
                      </button>
                    </div>

                    {isActive && (
                      <div className="mt-3 pt-2 border-t border-indigo-100 flex items-center gap-2">
                        <Volume2 className="w-3 h-3 text-indigo-500 shrink-0" />
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={vol}
                          onChange={e => handleAmbientVolChange(sound.key, parseFloat(e.target.value))}
                          className="w-full accent-indigo-600 h-1 bg-indigo-200 rounded cursor-pointer"
                        />
                        <span className="text-[10px] font-bold text-indigo-700 w-8 text-right">
                          {Math.round(vol * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 2: 2-MINUTE BRAIN RECHARGE ARCADE ── */}
      {activeSection === 'games' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in">
          {/* Game 1: Speed Memory Match */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg">⚡</span>
                  <h3 className="text-lg font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                    Speed Memory Rush
                  </h3>
                </div>
                <p className="text-xs text-slate-500">Match 6 concept pairs to re-ignite working memory!</p>
              </div>
              <div className="flex items-center gap-3 text-xs font-extrabold">
                <span className="text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-xl">Moves: {gameMoves}</span>
                <span className="text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-xl">Score: {gameScore}</span>
              </div>
            </div>

            {gameWon ? (
              <div className="p-8 text-center bg-gradient-to-br from-indigo-50 to-emerald-50 rounded-2xl border border-indigo-200 space-y-3">
                <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto text-3xl shadow-lg">
                  🎉
                </div>
                <h4 className="text-xl font-black text-slate-800">Brain Refreshed! Awesome Job!</h4>
                <p className="text-xs text-slate-600">
                  Completed in {gameMoves} moves! +100 Brain XP added to your Focus Companion.
                </p>
                <button
                  onClick={initMemoryGame}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                >
                  Play Again 🔄
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {cards.map((card, idx) => (
                  <button
                    key={card.uid}
                    onClick={() => handleCardClick(idx)}
                    className={`h-20 rounded-2xl font-bold transition-all transform flex flex-col items-center justify-center cursor-pointer shadow-xs ${
                      card.isFlipped || card.isMatched
                        ? 'bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white rotate-0 scale-100'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-400 hover:scale-105'
                    }`}
                  >
                    {card.isFlipped || card.isMatched ? (
                      <>
                        <span className="text-2xl">{card.symbol}</span>
                        <span className="text-[10px] text-white/90 font-bold mt-1 truncate max-w-[70px]">
                          {card.name.split('/')[0]}
                        </span>
                      </>
                    ) : (
                      <span className="text-xl font-black text-slate-300">?</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-slate-400">Takes less than 60 seconds • Great for focus reset</span>
              <button
                onClick={initMemoryGame}
                className="text-xs font-bold text-slate-500 hover:text-indigo-600 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restart Game
              </button>
            </div>
          </div>

          {/* Game 2: Tech & Study Word Scramble */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg">🔠</span>
                  <h3 className="text-lg font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                    Keyword Scramble Blitz
                  </h3>
                </div>
                <p className="text-xs text-slate-500">Unscramble key concept terms against boredom!</p>
              </div>
              <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-xl">
                Score: {scrambleScore}
              </span>
            </div>

            {/* Scramble Card */}
            <div className="p-6 rounded-2xl bg-gradient-to-tr from-slate-900 via-indigo-950 to-slate-900 text-white text-center space-y-3 shadow-md">
              <span className="text-[10px] font-black tracking-widest text-indigo-400 uppercase bg-indigo-500/20 px-2.5 py-0.5 rounded-full border border-indigo-400/30">
                {currentScramble.category} Keyword
              </span>
              <div className="tracking-[0.3em] text-3xl sm:text-4xl font-black text-yellow-300 font-mono">
                {scrambledWord}
              </div>
              <p className="text-xs text-indigo-200/90 italic">
                Hint: &ldquo;{currentScramble.hint}&rdquo;
              </p>
            </div>

            {/* Input Form */}
            <form onSubmit={handleCheckScramble} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Type unscrambled word..."
                  value={userScrambleInput}
                  onChange={e => setUserScrambleInput(e.target.value)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                >
                  Submit
                </button>
              </div>

              {scrambleMessage === 'correct' && (
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200 text-center animate-pop-in">
                  🎉 Correct! +50 XP Added!
                </div>
              )}
              {scrambleMessage === 'wrong' && (
                <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200 text-center animate-pop-in">
                  ❌ Not quite right! Give it another shot!
                </div>
              )}
            </form>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setUserScrambleInput(currentScramble.word)}
                className="text-xs font-bold text-amber-600 hover:underline cursor-pointer"
              >
                Reveal Answer 💡
              </button>
              <button
                onClick={() => {
                  setScrambleIdx(i => i + 1);
                  setUserScrambleInput('');
                  setScrambleMessage('idle');
                }}
                className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                Skip to Next Word →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 3: NOVA THE FOCUS COMPANION & HUMOR HUB ── */}
      {activeSection === 'companion' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          {/* Left Col: Interactive Companion Mascot */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6 text-center">
            <div>
              <span className="text-[10px] font-black tracking-wider uppercase text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                Level {petLevel} Companion
              </span>
              <h3 className="text-xl font-black text-slate-800 mt-1" style={{ fontFamily: 'var(--font-outfit)' }}>
                Nova The Cyber Owl 🦉
              </h3>
            </div>

            {/* Mascot Avatar with lively animation */}
            <div className="relative w-36 h-36 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-indigo-500/20 to-purple-500/20 animate-ping opacity-30" style={{ animationDuration: '3s' }} />
              <div className="w-32 h-32 rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-800 shadow-xl flex items-center justify-center text-6xl relative transform hover:scale-105 transition-transform cursor-pointer">
                {petMood === 'happy' && '🦉'}
                {petMood === 'hyped' && '✨'}
                {petMood === 'laughing' && '😂'}
                {petMood === 'studying' && '🤓'}
              </div>
            </div>

            {/* XP Progress Bar */}
            <div className="space-y-1.5 text-left">
              <div className="flex justify-between text-xs font-bold text-slate-600">
                <span>XP Level {petLevel}</span>
                <span>{petXp} / {petNextLevelXp} XP</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full transition-all duration-500"
                  style={{ width: `${petCurrentLevelProgress}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400 text-center">Earn XP by playing quick arcade games & studying!</p>
            </div>

            {/* Quick Actions for Nova */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => addPetXp(10)}
                className="p-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-all cursor-pointer"
              >
                ☕ Feed Coffee (+10 XP)
              </button>
              <button
                onClick={() => addPetXp(15)}
                className="p-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold transition-all cursor-pointer"
              >
                ✨ Cheer Nova (+15 XP)
              </button>
            </div>
          </div>

          {/* Right 2 Cols: Speech Bubble & Humor Content */}
          <div className="lg:col-span-2 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                  Nova&apos;s Boredom Buster Lounge 💬
                </h3>
                <p className="text-xs text-slate-500">Instant jokes, science mind-bogglers, and clever riddles.</p>
              </div>
            </div>

            {/* Big Comic Dialogue Bubble */}
            <div className="relative p-6 sm:p-7 rounded-3xl bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 border border-indigo-200/80 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-xl">🦉</span>
                <span className="text-xs font-extrabold text-indigo-800">Nova says:</span>
              </div>
              <p className="text-base sm:text-lg font-black text-slate-800 leading-relaxed">
                &ldquo;{companionBubble}&rdquo;
              </p>

              {/* Riddle Answer Reveal if active */}
              {activeItem === 'riddle' && (
                <div className="pt-2">
                  {!showRiddleAnswer ? (
                    <button
                      onClick={() => setShowRiddleAnswer(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-xs hover:bg-indigo-700 cursor-pointer"
                    >
                      Reveal Answer 💡
                    </button>
                  ) : (
                    <div className="p-3 bg-white rounded-xl border border-indigo-200 text-xs font-bold text-emerald-700 animate-pop-in">
                      Answer: {RIDDLES[riddleIdx].answer}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                onClick={handleNextJoke}
                className="p-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-extrabold text-xs transition-all flex flex-col items-center justify-center gap-1 cursor-pointer shadow-xs"
              >
                <span className="text-xl">😂</span>
                <span>Tell Joke</span>
              </button>

              <button
                onClick={handleNextFact}
                className="p-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-extrabold text-xs transition-all flex flex-col items-center justify-center gap-1 cursor-pointer shadow-xs"
              >
                <span className="text-xl">🧠</span>
                <span>Brain Fact</span>
              </button>

              <button
                onClick={handleNextRiddle}
                className="p-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-extrabold text-xs transition-all flex flex-col items-center justify-center gap-1 cursor-pointer shadow-xs"
              >
                <span className="text-xl">🧩</span>
                <span>New Riddle</span>
              </button>

              <button
                onClick={handleAskAiJoke}
                disabled={aiGenerating}
                className="p-3 rounded-2xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 font-extrabold text-xs transition-all flex flex-col items-center justify-center gap-1 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span className="text-xl">{aiGenerating ? '⏳' : '🤖'}</span>
                <span>{aiGenerating ? 'Thinking...' : 'AI Joke'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 4: 1-MINUTE ZEN & EYE RELIEF ── */}
      {activeSection === 'zen' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in">
          {/* Guided 4-7-8 Breathing Circle */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6 text-center">
            <div>
              <h3 className="text-lg font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                4-7-8 Breathing Reset 🧘
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Calms the nervous system and re-oxygenates your brain in just 60 seconds.
              </p>
            </div>

            {/* Visual Pulsating Breath Orb */}
            <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
              <div
                className={`w-full h-full rounded-full bg-gradient-to-tr from-cyan-400 via-indigo-500 to-purple-500 shadow-2xl flex flex-col items-center justify-center text-white transition-all duration-1000 ${
                  zenRunning
                    ? zenPhase === 'Inhale'
                      ? 'scale-110 opacity-95'
                      : zenPhase === 'Hold'
                      ? 'scale-110 opacity-90'
                      : 'scale-75 opacity-70'
                    : 'scale-90 opacity-70'
                }`}
              >
                <span className="text-xs uppercase tracking-widest font-extrabold">{zenPhase}</span>
                <span className="text-4xl font-black mt-1">{zenCounter}s</span>
              </div>
            </div>

            <button
              onClick={() => setZenRunning(r => !r)}
              className={`px-6 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer ${
                zenRunning
                  ? 'bg-rose-500 hover:bg-rose-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              {zenRunning ? 'Pause Breathing' : 'Start 1-Min Relaxation'}
            </button>
          </div>

          {/* 20-20-20 Rule Eye Reset Guide */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-indigo-600" />
              <h3 className="text-lg font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                20-20-20 Eye Strain Reset 👀
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Screen dekhte dekhte aankhein thak jati hain. Har 20 minute me 20 feet dur kisi cheez ko 20 seconds tak dekho!
            </p>

            <div className="space-y-3">
              {[
                { step: '1', title: 'Look Away from Screen', desc: 'Find a window, wall clock, or far object at least 20 feet away.' },
                { step: '2', title: 'Blink Slowly 5 Times', desc: 'Lubricates the eyes and relaxes dry cornea.' },
                { step: '3', title: 'Gentle Eye Rolls', desc: 'Look gently up, right, down, left in a smooth circle.' },
                { step: '4', title: 'Warm Palm Soothing', desc: 'Rub palms together until warm and gently place over closed eyes.' },
              ].map(item => (
                <div key={item.step} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <div>
                    <p className="text-xs font-black text-slate-800">{item.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
