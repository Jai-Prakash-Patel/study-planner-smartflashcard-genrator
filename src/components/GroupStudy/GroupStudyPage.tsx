'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Users, Plus, LogIn, Sparkles, Timer, Play, Pause, RotateCcw,
  MessageSquare, Send, BookOpen, Trophy, Share2, Copy, Check,
  Volume2, VolumeX, Flame, Coffee, HelpCircle, ArrowLeft, Shield,
  Award, Clock, Hash, Search, Zap, ExternalLink, Target
} from 'lucide-react';
import {
  StudyRoom, RoomParticipant, RoomMessage,
  getStudyRooms, getStudyRoom, createStudyRoom, joinStudyRoom,
  leaveStudyRoom, addRoomMessage, updateRoomTimer, updateRoomQuiz,
  shareDeckToRoom, getDecks, saveDeck, Deck, getUserSettings,
  getClerkUserDisplayName
} from '@/lib/storage';
import { useUser } from '@clerk/nextjs';
import { renderMarkdown } from '@/lib/markdown';
import { askStudyBuddy } from '@/lib/gemini';

interface GroupStudyPageProps {
  setActiveTab: (tab: string) => void;
  setSelectedDeckId?: (id: string) => void;
}

export default function GroupStudyPage({ setActiveTab, setSelectedDeckId }: GroupStudyPageProps) {
  const [rooms, setRooms] = useState<StudyRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState('');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomSubject, setNewRoomSubject] = useState('Computer Science');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomDesc, setNewRoomDesc] = useState('');
  const [newRoomDuration, setNewRoomDuration] = useState(25);

  // Active room state
  const [activeRoom, setActiveRoom] = useState<StudyRoom | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [isCopied, setIsCopied] = useState(false);
  const [isAskingAI, setIsAskingAI] = useState(false);
  const [userStatus, setUserStatus] = useState<'focusing' | 'break' | 'reviewing'>('focusing');
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Deck sharing & quiz
  const [userDecks, setUserDecks] = useState<Deck[]>([]);
  const [isShareDeckModalOpen, setIsShareDeckModalOpen] = useState(false);
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [quizTimer, setQuizTimer] = useState(30);
  const [userAnswerInput, setUserAnswerInput] = useState('');
  const [quizScore, setQuizScore] = useState<Record<string, number>>({});

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const { user } = useUser();
  const userSettings = getUserSettings();
  const currentUserName = (user ? getClerkUserDisplayName(user) : '') || userSettings.studentName || 'Student';
  const currentUserId = 'my-user-id';

  // Load initial rooms & decks
  useEffect(() => {
    setRooms(getStudyRooms());
    setUserDecks(getDecks());
  }, []);

  // Update active room reference
  useEffect(() => {
    if (activeRoomId) {
      const room = getStudyRoom(activeRoomId);
      if (room) setActiveRoom(room);
    } else {
      setActiveRoom(null);
    }
  }, [activeRoomId, rooms]);

  // Scroll chat to bottom when messages change
  useEffect(() => {
    if (activeRoom) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeRoom?.messages]);

  // Room Pomodoro Timer tick
  useEffect(() => {
    if (!activeRoom || !activeRoom.timer.isRunning) return;

    const interval = setInterval(() => {
      setActiveRoom(prev => {
        if (!prev) return null;
        if (prev.timer.timeLeft <= 1) {
          const nextMode: 'pomodoro' | 'shortBreak' | 'longBreak' = prev.timer.mode === 'pomodoro' ? 'shortBreak' : 'pomodoro';
          const nextDuration = nextMode === 'pomodoro' ? 25 * 60 : 5 * 60;
          const updatedTimer = {
            ...prev.timer,
            mode: nextMode,
            timeLeft: nextDuration,
            totalDuration: nextDuration,
            isRunning: false,
          };
          updateRoomTimer(prev.id, updatedTimer);
          return { ...prev, timer: updatedTimer };
        }

        const newTime = prev.timer.timeLeft - 1;
        return {
          ...prev,
          timer: { ...prev.timer, timeLeft: newTime }
        };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [activeRoom?.timer.isRunning, activeRoom?.id]);

  // Handle Join by Code
  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    if (!joinCodeInput.trim()) return;

    const found = getStudyRoom(joinCodeInput.trim());
    if (found) {
      const participant: RoomParticipant = {
        id: currentUserId,
        name: currentUserName,
        avatar: '🎓',
        role: 'member',
        status: 'focusing',
        focusMinutes: 15,
        streak: 1,
        joinedAt: new Date().toISOString(),
      };
      joinStudyRoom(found.id, participant);
      setRooms(getStudyRooms());
      setActiveRoomId(found.id);
      setJoinCodeInput('');
    } else {
      setJoinError('Room code not found. Check the code and try again.');
    }
  };

  // Handle direct Join from card
  const handleJoinRoom = (roomId: string) => {
    const participant: RoomParticipant = {
      id: currentUserId,
      name: currentUserName,
      avatar: '🎓',
      role: 'member',
      status: 'focusing',
      focusMinutes: 20,
      streak: 1,
      joinedAt: new Date().toISOString(),
    };
    joinStudyRoom(roomId, participant);
    setRooms(getStudyRooms());
    setActiveRoomId(roomId);
  };

  // Handle Leave Room
  const handleLeaveRoom = () => {
    if (activeRoomId) {
      leaveStudyRoom(activeRoomId, currentUserId);
      setRooms(getStudyRooms());
      setActiveRoomId(null);
    }
  };

  // Handle Create Room
  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;

    const newRoom = createStudyRoom({
      name: newRoomName.trim(),
      subject: newRoomSubject,
      topic: newRoomTopic.trim() || 'General Practice',
      description: newRoomDesc.trim() || `Collaborative study sprint for ${newRoomSubject}.`,
      hostId: currentUserId,
      hostName: currentUserName,
      timer: {
        totalDuration: newRoomDuration,
        isRunning: false,
        mode: 'pomodoro',
        timeLeft: newRoomDuration * 60,
        lastUpdated: new Date().toISOString(),
      }
    });

    setRooms(getStudyRooms());
    setActiveRoomId(newRoom.id);
    setIsCreateModalOpen(false);
    setNewRoomName('');
    setNewRoomTopic('');
    setNewRoomDesc('');
  };

  // Handle Send Chat
  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeRoomId) return;

    const newMsg: RoomMessage = {
      id: `msg-${Date.now()}`,
      senderId: currentUserId,
      senderName: currentUserName,
      avatar: '🎓',
      text: chatInput.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: 'chat',
    };

    addRoomMessage(activeRoomId, newMsg);
    setRooms(getStudyRooms());
    setChatInput('');
  };

  // Ask Zen AI in Room
  const handleAskAI = async () => {
    if (!chatInput.trim() || !activeRoomId || isAskingAI) return;
    const query = chatInput.trim();
    setChatInput('');
    setIsAskingAI(true);

    // Add user question
    const userMsg: RoomMessage = {
      id: `msg-${Date.now()}`,
      senderId: currentUserId,
      senderName: currentUserName,
      avatar: '🎓',
      text: `🤖 @Zen: ${query}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: 'chat',
    };
    addRoomMessage(activeRoomId, userMsg);
    setRooms(getStudyRooms());

    try {
      const response = await askStudyBuddy(
        `Explain simply and concisely for a student study group: ${query}`,
        [],
        `Group Study Room: ${activeRoom?.name}, Subject: ${activeRoom?.subject}`
      );

      const aiMsg: RoomMessage = {
        id: `msg-${Date.now() + 1}`,
        senderId: 'zen-ai',
        senderName: 'Zen (AI Co-Study Buddy)',
        avatar: '🤖',
        text: response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        type: 'chat',
      };
      addRoomMessage(activeRoomId, aiMsg);
      setRooms(getStudyRooms());
    } catch {
      const errMsg: RoomMessage = {
        id: `msg-${Date.now() + 1}`,
        senderId: 'zen-ai',
        senderName: 'Zen (AI)',
        avatar: '🤖',
        text: 'Please check your Google Gemini API key in Settings to use group AI assistance.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        type: 'system',
      };
      addRoomMessage(activeRoomId, errMsg);
      setRooms(getStudyRooms());
    } finally {
      setIsAskingAI(false);
    }
  };

  // Copy Room Code
  const handleCopyCode = () => {
    if (!activeRoom) return;
    navigator.clipboard.writeText(activeRoom.code);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Timer controls
  const handleToggleTimer = () => {
    if (!activeRoom) return;
    const newStatus = !activeRoom.timer.isRunning;
    updateRoomTimer(activeRoom.id, { isRunning: newStatus });
    setRooms(getStudyRooms());
  };

  const handleResetTimer = () => {
    if (!activeRoom) return;
    updateRoomTimer(activeRoom.id, {
      isRunning: false,
      timeLeft: activeRoom.timer.totalDuration,
    });
    setRooms(getStudyRooms());
  };

  const handleSwitchMode = (mode: 'pomodoro' | 'shortBreak' | 'longBreak') => {
    if (!activeRoom) return;
    const duration = mode === 'pomodoro' ? 25 * 60 : mode === 'shortBreak' ? 5 * 60 : 15 * 60;
    updateRoomTimer(activeRoom.id, {
      mode,
      timeLeft: duration,
      totalDuration: duration,
      isRunning: false,
    });
    setRooms(getStudyRooms());
  };

  // Change user status
  const handleChangeStatus = (status: 'focusing' | 'break' | 'reviewing') => {
    setUserStatus(status);
    if (!activeRoom) return;
    const updated = activeRoom.participants.map(p =>
      p.id === currentUserId ? { ...p, status } : p
    );
    activeRoom.participants = updated;
    setRooms(getStudyRooms());
  };

  // Share a local deck to the room
  const handleShareDeck = (deck: Deck) => {
    if (!activeRoom) return;
    shareDeckToRoom(activeRoom.id, deck, currentUserName);
    setRooms(getStudyRooms());
    setIsShareDeckModalOpen(false);
  };

  // Import a shared deck to local storage
  const handleImportSharedDeck = (deck: Deck) => {
    saveDeck(deck);
    alert(`Deck "${deck.name}" imported to your Flashcards collection!`);
  };

  // Start a Quiz Battle
  const handleStartQuizBattle = (deck: Deck) => {
    if (!activeRoom || deck.cards.length === 0) return;
    const randomCard = deck.cards[Math.floor(Math.random() * deck.cards.length)];

    updateRoomQuiz(activeRoom.id, {
      id: `quiz-${Date.now()}`,
      deckName: deck.name,
      question: randomCard.question,
      answer: randomCard.answer,
      hint: randomCard.hint,
      answersSubmitted: {},
      status: 'active',
    });

    addRoomMessage(activeRoom.id, {
      id: `msg-${Date.now()}`,
      senderId: 'system',
      senderName: 'AetherStudy Battle',
      avatar: '⚔️',
      text: `⚔️ QUIZ BATTLE STARTED on deck "${deck.name}"! Answer the challenge card now!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: 'quiz',
    });

    setRooms(getStudyRooms());
    setIsQuizModalOpen(false);
  };

  // Submit Answer to active quiz
  const handleSubmitQuizAnswer = () => {
    if (!activeRoom || !activeRoom.activeQuiz || !userAnswerInput.trim()) return;

    const quiz = activeRoom.activeQuiz;
    const isCorrect = userAnswerInput.trim().toLowerCase().includes(quiz.answer.toLowerCase().slice(0, 10)) ||
      quiz.answer.toLowerCase().includes(userAnswerInput.trim().toLowerCase());

    const updated = {
      ...quiz,
      answersSubmitted: {
        ...quiz.answersSubmitted,
        [currentUserId]: {
          answer: userAnswerInput.trim(),
          isCorrect,
          timeSeconds: 30 - quizTimer,
        }
      }
    };

    updateRoomQuiz(activeRoom.id, updated);
    if (isCorrect) {
      setQuizScore(prev => ({ ...prev, [currentUserId]: (prev[currentUserId] || 0) + 100 }));
    }
    setUserAnswerInput('');
    setRooms(getStudyRooms());
  };

  // Filtered rooms
  const filteredRooms = rooms.filter(r => {
    const matchesSearch = r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject = selectedSubject === 'All' || r.subject === selectedSubject;
    return matchesSearch && matchesSubject;
  });

  const subjects = ['All', 'Computer Science', 'Artificial Intelligence', 'General Study', 'Physics', 'Mathematics'];

  // Format MM:SS
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // ==========================================
  // VIEW 1: LOBBY / ROOM DISCOVERY
  // ==========================================
  if (!activeRoom) {
    return (
      <div className="space-y-8 animate-in fade-in duration-300">
        {/* Hero Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-800 p-8 md:p-10 text-white shadow-xl shadow-indigo-900/10">
          <div className="absolute top-0 right-0 -mt-8 -mr-8 w-80 h-80 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md text-white text-xs font-bold border border-white/20">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>Live Study Hub • 15+ Students Studying Now</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
              Group Study Rooms
            </h1>
            <p className="text-indigo-100 text-sm md:text-base leading-relaxed">
              Study together with synchronized Pomodoro timers, instant doubt-solving with AI, shared flashcard decks, and friendly quiz battles.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="px-6 py-3 bg-white text-indigo-700 hover:bg-indigo-50 rounded-2xl font-bold text-sm shadow-md transition-all flex items-center gap-2 hover:scale-105 active:scale-95"
              >
                <Plus className="w-4 h-4" /> Create Study Room
              </button>
              <div className="flex items-center gap-2 bg-black/20 backdrop-blur-md p-1.5 rounded-2xl border border-white/20">
                <input
                  type="text"
                  placeholder="Enter Room Code (e.g. GATE-2027)"
                  value={joinCodeInput}
                  onChange={e => setJoinCodeInput(e.target.value.toUpperCase())}
                  className="bg-transparent px-3 py-1.5 text-xs text-white placeholder-indigo-200 focus:outline-none w-48 font-mono font-bold"
                />
                <button
                  onClick={handleJoinByCode}
                  className="px-4 py-1.5 bg-indigo-500 hover:bg-indigo-400 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1"
                >
                  <LogIn className="w-3.5 h-3.5" /> Join
                </button>
              </div>
            </div>
            {joinError && <p className="text-rose-300 text-xs font-semibold">{joinError}</p>}
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 w-full sm:w-auto">
            {subjects.map(s => (
              <button
                key={s}
                onClick={() => setSelectedSubject(s)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  selectedSubject === s
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search rooms, topics, codes..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {/* Live Study Rooms Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRooms.map(room => {
            const isFull = room.participants.length >= room.maxParticipants;
            return (
              <div
                key={room.id}
                className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm hover:shadow-xl hover:border-indigo-300 transition-all duration-300 flex flex-col justify-between group"
              >
                <div className="space-y-4">
                  {/* Top Badges */}
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-[11px] rounded-full">
                      {room.subject}
                    </span>
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold font-mono">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>{room.participants.length} Active</span>
                    </div>
                  </div>

                  {/* Room Title & Goal */}
                  <div>
                    <h3 className="font-extrabold text-lg text-slate-800 group-hover:text-indigo-600 transition-colors line-clamp-1" style={{ fontFamily: 'var(--font-outfit)' }}>
                      {room.name}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 mt-1 flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="line-clamp-1">{room.topic}</span>
                    </p>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 font-normal">
                    {room.description}
                  </p>

                  {/* Synced Timer Pill */}
                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Timer className="w-4 h-4 text-indigo-500 animate-spin" style={{ animationDuration: '6s' }} />
                      <span className="font-extrabold text-slate-700">
                        {room.timer.mode === 'pomodoro' ? 'Deep Work' : 'Break'}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-indigo-600 bg-indigo-100/70 px-2 py-0.5 rounded-lg text-[11px]">
                      {formatTime(room.timer.timeLeft)}
                    </span>
                  </div>

                  {/* Participants Avatars */}
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center -space-x-2">
                      {room.participants.slice(0, 4).map((p, idx) => (
                        <div
                          key={idx}
                          title={`${p.name} (${p.status})`}
                          className="w-8 h-8 rounded-full bg-white border-2 border-slate-100 shadow-xs flex items-center justify-center text-sm"
                        >
                          {p.avatar}
                        </div>
                      ))}
                      {room.participants.length > 4 && (
                        <div className="w-8 h-8 rounded-full bg-indigo-100 border-2 border-white flex items-center justify-center text-[10px] font-bold text-indigo-600 font-mono">
                          +{room.participants.length - 4}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                      Code: {room.code}
                    </span>
                  </div>
                </div>

                {/* Join Button */}
                <div className="pt-5 mt-4 border-t border-slate-100">
                  <button
                    onClick={() => handleJoinRoom(room.id)}
                    disabled={isFull}
                    className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm ${
                      isFull
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 hover:scale-[1.02] active:scale-[0.98]'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    {isFull ? 'Room Full' : 'Enter Study Room'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Create Room Modal */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl border border-slate-100 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-indigo-100 text-indigo-600">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-xl text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                      Create a Study Room
                    </h3>
                    <p className="text-xs text-slate-400">Invite peers to study collaboratively</p>
                  </div>
                </div>
                <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-xl font-bold">×</button>
              </div>

              <form onSubmit={handleCreateRoom} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Room Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. GATE 2027 CS Night Owls"
                    value={newRoomName}
                    onChange={e => setNewRoomName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Subject</label>
                    <select
                      value={newRoomSubject}
                      onChange={e => setNewRoomSubject(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="Computer Science">Computer Science</option>
                      <option value="Artificial Intelligence">Artificial Intelligence</option>
                      <option value="General Study">General Study</option>
                      <option value="Physics">Physics</option>
                      <option value="Mathematics">Mathematics</option>
                      <option value="Organic Chemistry">Organic Chemistry</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Focus Duration</label>
                    <select
                      value={newRoomDuration}
                      onChange={e => setNewRoomDuration(Number(e.target.value))}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                      <option value={25}>25 Min (Standard Pomodoro)</option>
                      <option value={50}>50 Min (Deep Work)</option>
                      <option value={15}>15 Min (Speed Review)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Topic Goal</label>
                  <input
                    type="text"
                    placeholder="e.g. Dynamic Programming & Graph Traversals"
                    value={newRoomTopic}
                    onChange={e => setNewRoomTopic(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Room Guidelines / Description</label>
                  <textarea
                    rows={3}
                    placeholder="Write a warm note or rules (e.g. silent study during sprints)..."
                    value={newRoomDesc}
                    onChange={e => setNewRoomDesc(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>

                <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-5 py-2.5 border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md shadow-indigo-200"
                  >
                    Create & Launch Room
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW 2: ACTIVE INSIDE STUDY ROOM
  // ==========================================
  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Room Top Navigation Bar */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={handleLeaveRoom}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 transition-colors"
            title="Leave Room"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                {activeRoom.name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                {activeRoom.subject}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5 flex items-center gap-2">
              <span>Goal: {activeRoom.topic}</span>
              <span>•</span>
              <span>Host: {activeRoom.hostName}</span>
            </p>
          </div>
        </div>

        {/* Invite Code & Leave */}
        <div className="flex items-center gap-2 self-end md:self-auto">
          <button
            onClick={handleCopyCode}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-bold font-mono transition-all"
            title="Click to copy room code"
          >
            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Code: {activeRoom.code}</span>
          </button>

          <button
            onClick={() => setIsShareDeckModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-xs"
          >
            <Share2 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Share Deck</span>
          </button>

          <button
            onClick={() => setIsQuizModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
          >
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <span>Quiz Battle</span>
          </button>

          <button
            onClick={handleLeaveRoom}
            className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 rounded-xl text-xs font-bold transition-all"
          >
            Leave
          </button>
        </div>
      </div>

      {/* Main Study Stage: Grid of Focus + Chat + Participants */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left Column: Shared Pomodoro Timer & Quiz Arena (2 Spans) */}
        <div className="lg:col-span-2 space-y-6">

          {/* Synced Pomodoro Stage */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 md:p-8 shadow-xs text-center space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {activeRoom.timer.mode === 'pomodoro' ? '🔥 Focus Sprint' : '☕ Break Time'}
                </span>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  onClick={() => handleSwitchMode('pomodoro')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    activeRoom.timer.mode === 'pomodoro' ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  25m Focus
                </button>
                <button
                  onClick={() => handleSwitchMode('shortBreak')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    activeRoom.timer.mode === 'shortBreak' ? 'bg-white text-emerald-600 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  5m Break
                </button>
              </div>
            </div>

            {/* Giant Synced Timer Display */}
            <div className="py-4">
              <div className="text-6xl md:text-7xl font-black font-mono tracking-tight text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                {formatTime(activeRoom.timer.timeLeft)}
              </div>
              <p className="text-xs font-semibold text-slate-400 mt-2">
                {activeRoom.timer.isRunning ? 'Group timer is actively running' : 'Timer is paused'}
              </p>
            </div>

            {/* Timer Controls */}
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={handleToggleTimer}
                className={`px-6 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 transition-all shadow-md ${
                  activeRoom.timer.isRunning
                    ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-200'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 hover:scale-105 active:scale-95'
                }`}
              >
                {activeRoom.timer.isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                <span>{activeRoom.timer.isRunning ? 'Pause Shared Timer' : 'Start Focus Sprint'}</span>
              </button>
              <button
                onClick={handleResetTimer}
                className="p-3 border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded-2xl transition-colors"
                title="Reset Timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Your Status Bar */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-500">Your Current Status:</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleChangeStatus('focusing')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                    userStatus === 'focusing' ? 'bg-indigo-100 text-indigo-700 border border-indigo-200' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  🔥 Focusing
                </button>
                <button
                  onClick={() => handleChangeStatus('reviewing')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                    userStatus === 'reviewing' ? 'bg-amber-100 text-amber-700 border border-amber-200' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  📚 Reviewing
                </button>
                <button
                  onClick={() => handleChangeStatus('break')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                    userStatus === 'break' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  ☕ On Break
                </button>
              </div>
            </div>
          </div>

          {/* Active Quiz Battle Arena (If Triggered) */}
          {activeRoom.activeQuiz && (
            <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-violet-950 text-white rounded-3xl p-6 md:p-8 shadow-xl border border-indigo-500/30 space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-white">Live Flashcard Quiz Challenge!</h3>
                    <p className="text-xs text-indigo-200 font-medium">Deck: {activeRoom.activeQuiz.deckName}</p>
                  </div>
                </div>
                <button
                  onClick={() => updateRoomQuiz(activeRoom.id, null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Dismiss
                </button>
              </div>

              {/* Question */}
              <div className="p-5 bg-white/5 border border-white/10 rounded-2xl space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">Question</span>
                <p className="text-base font-bold text-white">
                  {activeRoom.activeQuiz.question}
                </p>
                {activeRoom.activeQuiz.hint && (
                  <p className="text-xs text-indigo-300 italic pt-1">
                    Hint: {activeRoom.activeQuiz.hint}
                  </p>
                )}
              </div>

              {/* Answer submission */}
              {activeRoom.activeQuiz.status === 'active' ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Type your answer here..."
                      value={userAnswerInput}
                      onChange={e => setUserAnswerInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleSubmitQuizAnswer()}
                      className="flex-1 px-4 py-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-400"
                    />
                    <button
                      onClick={handleSubmitQuizAnswer}
                      className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-900 rounded-xl font-bold text-xs shadow-md transition-all"
                    >
                      Submit
                    </button>
                  </div>

                  {activeRoom.activeQuiz.answersSubmitted[currentUserId] && (
                    <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center justify-between">
                      <span>✓ Your answer has been registered!</span>
                      <button
                        onClick={() => {
                          if (activeRoom.activeQuiz) {
                            updateRoomQuiz(activeRoom.id, { ...activeRoom.activeQuiz, status: 'revealed' });
                          }
                        }}
                        className="text-[11px] underline font-bold"
                      >
                        Reveal Solution
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-white/10 border border-white/20 space-y-2">
                  <span className="text-[10px] font-black uppercase text-emerald-300">Correct Answer</span>
                  <p className="text-sm font-semibold text-white">
                    {activeRoom.activeQuiz.answer}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Shared Decks in Room */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                <h3 className="font-extrabold text-sm text-slate-800">Shared Study Decks</h3>
              </div>
              <button
                onClick={() => setIsShareDeckModalOpen(true)}
                className="text-xs font-bold text-indigo-600 hover:underline"
              >
                + Share another deck
              </button>
            </div>

            {activeRoom.sharedDecks.length === 0 ? (
              <div className="text-center py-6 text-slate-400 text-xs font-medium">
                No decks shared in this room yet. Share your flashcards with peers!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeRoom.sharedDecks.map(sd => (
                  <div key={sd.id} className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-xs text-slate-800 line-clamp-1">{sd.name}</h4>
                      <p className="text-[11px] text-slate-400 font-medium">
                        {sd.cardCount} cards • By {sd.sharedBy}
                      </p>
                    </div>
                    <button
                      onClick={() => handleImportSharedDeck(sd.deckData)}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-bold transition-all shadow-xs"
                    >
                      Import Deck
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Live Chat & Participants List */}
        <div className="space-y-6">

          {/* Active Participants Panel */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <h3 className="font-extrabold text-sm text-slate-800">
                  Room Members ({activeRoom.participants.length})
                </h3>
              </div>
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Live
              </span>
            </div>

            <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
              {activeRoom.participants.map(p => (
                <div key={p.id} className="flex items-center justify-between p-2 rounded-2xl hover:bg-slate-50 transition-colors">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-sm">
                      {p.avatar}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-800">{p.name}</span>
                        {p.role === 'host' && (
                          <span className="text-[9px] font-black text-amber-600 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                            Host
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {p.focusMinutes}m focused today
                      </span>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    p.status === 'focusing' ? 'bg-indigo-50 text-indigo-600 border border-indigo-100' :
                    p.status === 'reviewing' ? 'bg-amber-50 text-amber-600 border border-amber-100' :
                    'bg-emerald-50 text-emerald-600 border border-emerald-100'
                  }`}>
                    {p.status === 'focusing' ? '🔥 Focus' : p.status === 'reviewing' ? '📚 Cards' : '☕ Break'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Group Chat & Doubt Solver */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs flex flex-col h-[460px]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-600" />
                <h3 className="font-extrabold text-sm text-slate-800">Study Room Chat</h3>
              </div>
              <button
                onClick={handleAskAI}
                className="text-[11px] text-indigo-600 font-bold hover:underline flex items-center gap-1"
                title="Ask question with AI explanation"
              >
                <Sparkles className="w-3 h-3 text-indigo-500" /> Ask @Zen
              </button>
            </div>

            {/* Messages stream */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
              {activeRoom.messages.map(m => (
                <div key={m.id} className={`flex flex-col ${m.senderId === currentUserId ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-1.5 mb-0.5 text-[10px] text-slate-400">
                    <span>{m.senderName}</span>
                    <span>•</span>
                    <span>{m.timestamp}</span>
                  </div>
                  <div className={`p-3 rounded-2xl max-w-[90%] leading-relaxed ${
                    m.type === 'system'
                      ? 'bg-slate-100 text-slate-600 text-center mx-auto text-[11px] font-medium'
                      : m.type === 'quiz'
                      ? 'bg-amber-50 border border-amber-200 text-amber-900 font-bold'
                      : m.senderId === currentUserId
                      ? 'bg-indigo-600 text-white rounded-tr-none shadow-xs'
                      : m.senderId === 'zen-ai'
                      ? 'bg-violet-50 border border-violet-200 text-violet-900 rounded-tl-none font-medium'
                      : 'bg-slate-50 border border-slate-200 text-slate-800 rounded-tl-none'
                  }`}>
                    {renderMarkdown(m.text, { theme: 'light' })}
                  </div>
                </div>
              ))}
              <div ref={chatBottomRef} />
            </div>

            {/* Chat Input */}
            <form onSubmit={handleSendChat} className="pt-3 border-t border-slate-100 flex items-center gap-2">
              <input
                type="text"
                placeholder="Ask doubt, chat, or type '@Zen query'..."
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-400"
              />
              <button
                type="submit"
                className="p-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-colors"
                title="Send Message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Share Deck Modal */}
      {isShareDeckModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-800">Share a Flashcard Deck</h3>
              <button onClick={() => setIsShareDeckModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">×</button>
            </div>
            <p className="text-xs text-slate-500">Pick any deck from your library to share with everyone in the room:</p>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {userDecks.map(deck => (
                <div key={deck.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-xs text-slate-800">{deck.name}</h4>
                    <span className="text-[10px] text-slate-400">{deck.cards.length} cards</span>
                  </div>
                  <button
                    onClick={() => handleShareDeck(deck)}
                    className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700"
                  >
                    Share
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quiz Battle Selector Modal */}
      {isQuizModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <h3 className="font-extrabold text-base text-slate-800">Launch a Quiz Battle</h3>
              </div>
              <button onClick={() => setIsQuizModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">×</button>
            </div>
            <p className="text-xs text-slate-500">Choose a deck to challenge everyone currently in the room:</p>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {userDecks.map(deck => (
                <div key={deck.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-xs text-slate-800">{deck.name}</h4>
                    <span className="text-[10px] text-slate-400">{deck.cards.length} cards</span>
                  </div>
                  <button
                    onClick={() => handleStartQuizBattle(deck)}
                    className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-900 rounded-lg text-xs font-bold hover:from-amber-400 hover:to-amber-500"
                  >
                    Battle!
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
