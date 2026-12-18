'use client';

import React, { useState, useEffect } from 'react';
import Sidebar from '@/components/UI/Sidebar';
import Dashboard from '@/components/Dashboard/Dashboard';
import Planner from '@/components/Planner/Planner';
import Flashcards from '@/components/Flashcards/Flashcards';
import YouTubeConverter from '@/components/YouTubeConverter/YouTubeConverter';
import FocusTimerPage from '@/components/FocusTimer/FocusTimerPage';
import GoalsPage from '@/components/Goals/GoalsPage';
import ProgressPage from '@/components/Progress/ProgressPage';
import NotesPage from '@/components/Notes/NotesPage';
import SettingsPage from '@/components/Settings/SettingsPage';
import GroupStudyPage from '@/components/GroupStudy/GroupStudyPage';
import MockExamPage from '@/components/MockExam/MockExamPage';
import ChillZonePage from '@/components/ChillZone/ChillZonePage';
import ChatBuddy from '@/components/Chat/ChatBuddy';
import DeveloperProfile from '@/components/Developer/DeveloperProfile';
import DeveloperModal from '@/components/UI/DeveloperModal';
import ApiKeyModal from '@/components/UI/ApiKeyModal';
import { ArrowLeft } from 'lucide-react';
import { SignInButton, SignUpButton, Show, UserButton } from '@clerk/nextjs';
import { checkServerGeminiConfigured } from '@/lib/storage';

export type ActiveTab = 'dashboard' | 'planner' | 'flashcards' | 'mock-exam' | 'youtube' | 'group-study' | 'subjects' | 'focus-timer' | 'chill-zone' | 'calendar' | 'notes' | 'progress' | 'goals' | 'settings' | 'developer';

export default function Home() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isDevModalOpen, setIsDevModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [serverKeyActive, setServerKeyActive] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [generatePayload, setGeneratePayload] = useState<{ topic: string; notes: string } | null>(null);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);

  // Collapse sidebar on mobile by default & detect server-side Gemini API key
  useEffect(() => {
    checkServerGeminiConfigured().then(setServerKeyActive);
    const onServerKeyUpdated = () => setServerKeyActive(true);
    window.addEventListener('aetherstudy:server-key-updated', onServerKeyUpdated);
    const handleResize = () => {
      if (window.innerWidth < 768) setSidebarCollapsed(true);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('aetherstudy:server-key-updated', onServerKeyUpdated);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleSetActiveTab = (tab: string) => {
    if (tab === 'subjects') {
      setActiveTab('flashcards');
    } else if (tab === 'calendar') {
      setActiveTab('planner');
    } else {
      setActiveTab(tab as ActiveTab);
    }
  };

  const pageTitle: Record<string, string> = {
    dashboard: 'Dashboard',
    planner: 'AI Study Planner',
    flashcards: 'Flashcards',
    'mock-exam': 'AI Mock Exam & Practice Tests',
    youtube: 'YouTube to Quiz & Flashcards',
    'group-study': 'Group Study Rooms',
    'focus-timer': 'Focus Timer',
    'chill-zone': 'Chill & Arcade Lounge',
    goals: 'Study Goals & Milestones',
    progress: 'Study Progress & Analytics',
    notes: 'Notes',
    settings: 'Settings',
    developer: 'Developer Profile',
  };

  return (
    <div className="min-h-screen relative overflow-x-hidden" style={{ background: 'linear-gradient(135deg, #f0f4ff 0%, #e8f0fe 50%, #f0f4ff 100%)' }}>
      {/* Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSetActiveTab}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        openDevModal={() => setIsDevModalOpen(true)}
        openApiKeyModal={() => setIsApiKeyModalOpen(true)}
        serverKeyActive={serverKeyActive}
      />

      {/* Mobile overlay */}
      {!sidebarCollapsed && (
        <div
          className="fixed inset-0 bg-black/40 z-20 md:hidden"
          onClick={() => setSidebarCollapsed(true)}
        />
      )}

      {/* Main Content */}
      <div className={`min-h-screen flex flex-col min-w-0 transition-all duration-300 ${sidebarCollapsed ? 'ml-0' : 'md:ml-64'}`}>

        {/* Top bar for non-dashboard pages */}
        {activeTab !== 'dashboard' && (
          <header
            className="sticky top-0 z-10 px-4 sm:px-6 py-3 flex items-center gap-2.5 sm:gap-3 bg-white/85 border-b border-slate-200/80 shadow-xs"
            style={{ backdropFilter: 'blur(20px)' }}
          >
            {/* Mobile hamburger */}
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors md:hidden cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Prominent Back to Dashboard button on left */}
            <button
              onClick={() => handleSetActiveTab('dashboard')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-indigo-600 bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all shadow-xs cursor-pointer group"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span className="hidden sm:inline">Dashboard</span>
            </button>

            <span className="text-slate-300 text-xs hidden sm:inline">/</span>

            {/* Page title */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
              <span className="text-slate-700 text-sm font-bold truncate" style={{ fontFamily: 'var(--font-outfit)' }}>
                {pageTitle[activeTab] || activeTab}
              </span>
            </div>

            {/* Right actions */}
            <div className="ml-auto flex items-center gap-2">
              <Show when="signed-out">
                <div className="flex items-center gap-1.5 mr-1">
                  <SignInButton mode="modal">
                    <button className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all shadow-sm cursor-pointer">
                      Sign In
                    </button>
                  </SignInButton>
                  <SignUpButton mode="modal">
                    <button className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-sm shadow-indigo-200 cursor-pointer">
                      Sign Up
                    </button>
                  </SignUpButton>
                </div>
              </Show>

              <Show when="signed-in">
                <div className="flex items-center mr-1">
                  <UserButton
                    appearance={{
                      elements: {
                        userButtonAvatarBox: 'w-7 h-7 rounded-full',
                      },
                    }}
                  />
                </div>
              </Show>

              {!serverKeyActive && (
                <button
                  onClick={() => setIsApiKeyModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-indigo-600 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 transition-all"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                  </svg>
                  API Key
                </button>
              )}
              <button
                onClick={() => handleSetActiveTab('dashboard')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-all border border-slate-200"
              >
                ← Dashboard
              </button>
            </div>
          </header>
        )}

        <main className="flex-1 w-full max-w-full min-w-0 overflow-y-auto">
          {activeTab === 'dashboard' && (
            <Dashboard
              setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)}
              setSelectedDeckId={(id) => setSelectedDeckId(id)}
              openDevModal={() => setIsDevModalOpen(true)}
              sidebarCollapsed={sidebarCollapsed}
              toggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
            />
          )}

          {activeTab === 'planner' && (
            <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <Planner
                setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)}
                setGenerateFlashcardPayload={(p) => setGeneratePayload(p)}
              />
            </div>
          )}

          {activeTab === 'flashcards' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <Flashcards
                generatePayload={generatePayload}
                clearGeneratePayload={() => setGeneratePayload(null)}
                selectedDeckId={selectedDeckId}
                setSelectedDeckId={(id) => setSelectedDeckId(id)}
              />
            </div>
          )}

          {activeTab === 'mock-exam' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <MockExamPage
                setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)}
                setSelectedDeckId={(id) => setSelectedDeckId(id)}
                openApiKeyModal={() => setIsApiKeyModalOpen(true)}
              />
            </div>
          )}

          {activeTab === 'youtube' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <YouTubeConverter
                setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)}
                setSelectedDeckId={(id) => setSelectedDeckId(id)}
                openApiKeyModal={() => setIsApiKeyModalOpen(true)}
              />
            </div>
          )}

          {activeTab === 'group-study' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <GroupStudyPage
                setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)}
                setSelectedDeckId={(id) => setSelectedDeckId(id)}
              />
            </div>
          )}

          {activeTab === 'focus-timer' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <FocusTimerPage setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)} />
            </div>
          )}

          {activeTab === 'chill-zone' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <ChillZonePage setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)} />
            </div>
          )}

          {activeTab === 'goals' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <GoalsPage setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)} />
            </div>
          )}

          {activeTab === 'progress' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <ProgressPage
                setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)}
                setSelectedDeckId={(id) => setSelectedDeckId(id)}
              />
            </div>
          )}

          {activeTab === 'notes' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <NotesPage
                setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)}
                setSelectedDeckId={(id) => setSelectedDeckId(id)}
                openApiKeyModal={() => setIsApiKeyModalOpen(true)}
              />
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <SettingsPage setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)} />
            </div>
          )}

          {activeTab === 'developer' && (
            <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              <DeveloperProfile setActiveTab={(tab) => handleSetActiveTab(tab as ActiveTab)} />
            </div>
          )}
        </main>
      </div>

      {/* Floating AI Study Buddy */}
      <ChatBuddy />

      {/* Modals */}
      <DeveloperModal isOpen={isDevModalOpen} onClose={() => setIsDevModalOpen(false)} />
      <ApiKeyModal isOpen={isApiKeyModalOpen} onClose={() => setIsApiKeyModalOpen(false)} />
    </div>
  );
}
