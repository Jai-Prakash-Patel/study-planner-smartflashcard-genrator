'use client';

import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard, Calendar, BookOpen, Layers, Timer, CalendarDays,
  FileText, BarChart2, Target, Settings, ChevronLeft, ChevronRight,
  GraduationCap, User, LogOut, Key, Code, Sparkles, SquarePlay, Users, Award,
  Gamepad2, Headphones, Play, Pause
} from 'lucide-react';
import { SignInButton, SignUpButton, Show, UserButton, useUser } from '@clerk/nextjs';
import { getClerkUserDisplayName } from '@/lib/storage';
import { soundEngine } from '@/lib/audioEngine';

type ActiveTab = string;

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  openDevModal?: () => void;
  openApiKeyModal?: () => void;
  serverKeyActive?: boolean;
}

const NAV_ITEMS = [
  { id: 'dashboard',    label: 'Dashboard',       icon: LayoutDashboard, section: 'main' },
  { id: 'planner',      label: 'Study Planner',    icon: Calendar,        section: 'main' },
  { id: 'flashcards',   label: 'Flashcards',       icon: BookOpen,        section: 'main' },
  { id: 'mock-exam',    label: 'AI Mock Exam',     icon: Award,           section: 'main' },
  { id: 'youtube',      label: 'YouTube to Quiz',  icon: SquarePlay,      section: 'main' },
  { id: 'group-study',  label: 'Group Study',      icon: Users,           section: 'main' },
  { id: 'subjects',     label: 'Subjects',         icon: Layers,          section: 'main' },
  { id: 'focus-timer',  label: 'Focus Timer',      icon: Timer,           section: 'main' },
  { id: 'calendar',     label: 'Calendar',         icon: CalendarDays,    section: 'main' },
  { id: 'notes',        label: 'Notes',            icon: FileText,        section: 'main' },
  { id: 'progress',     label: 'Progress',         icon: BarChart2,       section: 'other' },
  { id: 'goals',        label: 'Goals',            icon: Target,          section: 'other' },
  { id: 'chill-zone',   label: 'Study Music',      icon: Headphones,      section: 'other' },
  { id: 'settings',     label: 'Settings',         icon: Settings,        section: 'other' },
  { id: 'developer',    label: 'Developer Profile', icon: Award,          section: 'other' },
];

export default function Sidebar({ activeTab, setActiveTab, collapsed, setCollapsed, openDevModal, openApiKeyModal, serverKeyActive }: SidebarProps) {
  const { user } = useUser();
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);

  useEffect(() => {
    setIsMusicPlaying(soundEngine.isLoFiActive?.() ?? false);
    const unsub = soundEngine.subscribe?.(() => {
      setIsMusicPlaying(soundEngine.isLoFiActive());
    });
    return unsub;
  }, []);

  const mainItems = NAV_ITEMS.filter(i => i.section === 'main');
  const otherItems = NAV_ITEMS.filter(i => i.section === 'other');

  return (
    <>
      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full z-30 flex flex-col transition-all duration-300 ease-in-out sidebar-aetherstudy ${
          collapsed ? '-translate-x-full md:-translate-x-full' : 'translate-x-0'
        }`}
        style={{
          width: '256px',
          background: 'linear-gradient(180deg, #1e2a78 0%, #162055 50%, #0f1640 100%)',
          boxShadow: '4px 0 24px rgba(30, 42, 120, 0.3)',
        }}
      >
        {/* Logo */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-400 to-blue-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-white font-black text-lg tracking-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
                AetherStudy
              </span>
            </div>
          </div>
          <button
            onClick={() => setCollapsed(true)}
            className="md:hidden p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {/* Main nav */}
          {mainItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id ||
              (item.id === 'flashcards' && activeTab === 'subjects') ||
              (item.id === 'planner' && (activeTab === 'calendar' || activeTab === 'goals'));

            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`sidebar-nav-item w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-all duration-200 ${
                  isActive
                    ? 'sidebar-nav-active'
                    : 'text-white/60 hover:text-white hover:bg-white/8'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 shrink-0 ${isActive ? 'text-white' : 'text-white/50'}`} style={{ width: '18px', height: '18px' }} />
                <span>{item.label}</span>
                {item.id === 'flashcards' && (
                  <span className="ml-auto text-[10px] bg-indigo-500/30 text-indigo-200 px-1.5 py-0.5 rounded-full font-bold">New</span>
                )}
                {item.id === 'mock-exam' && (
                  <span className="ml-auto text-[10px] bg-amber-500/40 text-amber-200 px-1.5 py-0.5 rounded-full font-bold">Quiz</span>
                )}
                {item.id === 'youtube' && (
                  <span className="ml-auto text-[10px] bg-red-500/40 text-red-200 px-1.5 py-0.5 rounded-full font-bold">AI</span>
                )}
                {item.id === 'group-study' && (
                  <span className="ml-auto text-[10px] bg-emerald-500/40 text-emerald-200 px-1.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Live</span>
                  </span>
                )}
              </button>
            );
          })}

          {/* Separator */}
          <div className="my-3 border-t border-white/8" />
          <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-white/25 mb-2">Other</p>

          {otherItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isMusicItem = item.id === 'chill-zone';
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`sidebar-nav-item w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition-all duration-200 group ${
                  isActive
                    ? 'sidebar-nav-active'
                    : 'text-white/60 hover:text-white hover:bg-white/8'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`shrink-0 ${
                      isActive
                        ? 'text-white'
                        : isMusicItem && isMusicPlaying
                        ? 'text-indigo-400 animate-pulse'
                        : 'text-white/50'
                    }`}
                    style={{ width: '18px', height: '18px' }}
                  />
                  <span className="truncate">{item.label}</span>
                </div>

                {isMusicItem && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      soundEngine.toggleLoFi?.(0.4);
                      setIsMusicPlaying(soundEngine.isLoFiActive?.() ?? false);
                    }}
                    className={`p-1.5 rounded-lg transition-all shrink-0 cursor-pointer ${
                      isMusicPlaying
                        ? 'bg-rose-500/80 hover:bg-rose-500 text-white shadow-sm'
                        : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'
                    }`}
                    title={isMusicPlaying ? 'Pause Study Music' : 'Play Study Music'}
                  >
                    {isMusicPlaying ? (
                      <Pause className="w-3 h-3 fill-white" />
                    ) : (
                      <Play className="w-3 h-3 fill-white ml-0.5" />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Creator Spotlight Card */}
        <div className="px-3 pt-1 pb-1">
          <button
            onClick={() => setActiveTab('developer')}
            className={`w-full flex items-center justify-between p-2 rounded-xl border text-left transition-all group cursor-pointer ${
              activeTab === 'developer'
                ? 'bg-indigo-600/30 border-indigo-400 text-white shadow-md'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/80 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/developer_avatar.png"
                alt="Jai Prakash Patel"
                onError={(e) => { (e.target as HTMLImageElement).src = '/developer_avatar.jpg'; }}
                className="w-7 h-7 rounded-lg object-cover border border-indigo-400 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-white truncate group-hover:text-indigo-200">Jai Prakash Patel</p>
                <p className="text-[9px] text-emerald-400 font-semibold truncate flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Creator &amp; Architect
                </p>
              </div>
            </div>
            <Sparkles className="w-3.5 h-3.5 text-indigo-300 shrink-0 group-hover:scale-110 transition-transform" />
          </button>
        </div>

        {/* Bottom: Clerk Auth / User profile */}
        <div className="px-3 pb-3 space-y-2 border-t border-white/10 pt-3">
          <Show when="signed-out">
            <div className="flex flex-col gap-2">
              <SignInButton mode="modal">
                <button className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer">
                  <span>Sign In</span>
                </button>
              </SignInButton>
              <SignUpButton mode="modal">
                <button className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white/90 text-xs font-bold border border-white/15 transition-all flex items-center justify-center gap-1.5 cursor-pointer">
                  <span>Sign Up</span>
                </button>
              </SignUpButton>
            </div>
          </Show>

          <Show when="signed-in">
            <div className="flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-white/8 transition-colors">
              <UserButton
                appearance={{
                  elements: {
                    userButtonAvatarBox: 'w-8 h-8 rounded-full shadow-md',
                  },
                }}
              />
              <div className="flex-1 min-w-0" onClick={openDevModal} role="button">
                <p className="text-white text-xs font-bold truncate">{getClerkUserDisplayName(user) || 'My Account'}</p>
                <p className="text-white/40 text-[10px] truncate">{user?.primaryEmailAddress?.emailAddress || 'Manage Profile'}</p>
              </div>
              {!serverKeyActive && (
                <button
                  onClick={(e) => { e.stopPropagation(); if (openApiKeyModal) openApiKeyModal(); }}
                  className="p-1 rounded-lg text-white/30 hover:text-white/60 transition-colors"
                  title="API Key Settings"
                >
                  <Key className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </Show>
        </div>
      </aside>

      {/* Toggle button when collapsed (desktop) */}
      {collapsed && (
        <button
          onClick={() => setCollapsed(false)}
          className="fixed top-4 left-4 z-30 p-2.5 rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 hover:bg-indigo-500 transition-colors"
        >
          <GraduationCap className="w-5 h-5" />
        </button>
      )}
    </>
  );
}
