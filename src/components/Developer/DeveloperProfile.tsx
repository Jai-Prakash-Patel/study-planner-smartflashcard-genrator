'use client';

import React from 'react';
import {
  Sparkles, Cpu, Award, Users, ExternalLink, ArrowLeft,
  Code2, Brain, Headphones, ShieldCheck, CheckCircle2,
  Terminal, Globe
} from 'lucide-react';

interface DeveloperProfileProps {
  setActiveTab?: (tab: string) => void;
  isEmbedded?: boolean;
}

const LinkedInIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.25V10.9H6.46M7.86 6.88a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9Z"/>
  </svg>
);

export default function DeveloperProfile({ setActiveTab, isEmbedded = false }: DeveloperProfileProps) {
  const techStack = [
    'Next.js 16 App Router',
    'React 19 Server/Client Components',
    'TypeScript',
    'Google Gemini AI API',
    'SM-2 Spaced Repetition Algorithm',
    'Tailwind CSS Design System',
  ];

  const architecturalHighlights = [
    {
      icon: Brain,
      title: 'Google Gemini AI Integration',
      description: 'Engineered multi-modal prompts and structured JSON parsing to generate flashcard decks, study schedules, and exam quizzes in seconds.',
      badge: 'AI Engine',
      color: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    },
    {
      icon: Terminal,
      title: 'SuperMemo SM-2 Interval Engine',
      description: 'Implemented the proven cognitive repetition algorithm calculating easiness factors and optimal review intervals for long-term retention.',
      badge: 'Algorithm',
      color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    },
    {
      icon: Headphones,
      title: 'Real-Time Web Audio Synthesizer',
      description: 'Crafted native browser audio oscillators producing pure binaural frequencies (Alpha, Beta, Theta) and generative ambient rain.',
      badge: 'Web Audio API',
      color: 'bg-amber-50 text-amber-600 border-amber-100',
    },
    {
      icon: ShieldCheck,
      title: 'Zero-Leak Client-Side Architecture',
      description: 'Protected user privacy with browser-encrypted local storage and optional enterprise Clerk authentication.',
      badge: 'Security',
      color: 'bg-blue-50 text-blue-600 border-blue-100',
    },
  ];

  return (
    <div className={`space-y-6 ${isEmbedded ? 'w-full' : 'max-w-4xl mx-auto pb-16'}`}>
      
      {/* ── Standalone Hero Banner (only when viewed as dedicated page) ── */}
      {!isEmbedded && (
        <div
          className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
          style={{
            background: 'linear-gradient(135deg, #1e2a78 0%, #162055 50%, #0f1640 100%)',
            boxShadow: '0 8px 32px rgba(30, 42, 120, 0.25)',
          }}
        >
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold mb-3 backdrop-blur-sm">
              <Users className="w-4 h-4 text-indigo-300" />
              <span>Team &amp; Creator Spotlight</span>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
              Developer Profile
            </h1>
            <p className="text-slate-200 text-sm md:text-base mt-2 leading-relaxed">
              The engineering vision, technology stack, and architecture behind AetherStudy.
            </p>
          </div>
        </div>
      )}

      {/* ── Main Profile Card (Website Theme: sm-card) ── */}
      <div className="sm-card p-6 md:p-8 space-y-6">

        {/* Section Header */}
        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="sm-card-title text-base sm:text-lg">Team &amp; Creator Spotlight</h2>
              <p className="text-xs text-slate-400">The minds behind AetherStudy</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Verified Creator
          </span>
        </div>

        {/* Lead Developer Spotlight Box */}
        <div className="relative overflow-hidden rounded-2xl p-5 sm:p-6 bg-gradient-to-r from-indigo-50/70 via-slate-50 to-purple-50/70 border border-indigo-100 flex flex-col sm:flex-row items-center gap-5 sm:gap-6 shadow-xs">
          <div className="relative shrink-0">
            <img
              src="/developer_avatar.png"
              alt="Jai Prakash Patel"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/developer_avatar.jpg';
              }}
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-2 border-indigo-300 shadow-md shadow-indigo-100 transition-transform duration-300 hover:scale-105"
            />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow-sm">
              <CheckCircle2 className="w-4 h-4 text-white" />
            </span>
          </div>

          <div className="text-center sm:text-left space-y-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-3 py-1 rounded-full shadow-2xs">
              <Award className="w-3.5 h-3.5 text-emerald-700" /> LEAD DEVELOPER &amp; CREATOR
            </span>

            <h3 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
              Jai Prakash Patel
            </h3>

            <p className="text-xs sm:text-sm font-bold text-indigo-600">
              Full-Stack AI Software Engineer &amp; Architect
            </p>

            <p className="text-xs text-slate-500 leading-relaxed font-normal">
              Specialized in combining generative AI models with cognitive active-recall learning systems for high-retention study.
            </p>
          </div>
        </div>

        {/* Vision & Engineering */}
        <div className="space-y-2">
          <h4 className="text-xs font-extrabold text-indigo-700 uppercase tracking-widest flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" /> Vision &amp; Engineering
          </h4>
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/90 border border-slate-200 text-xs sm:text-sm leading-relaxed text-slate-700 font-medium">
            Architected and engineered <strong className="text-indigo-700 font-bold">AetherStudy</strong> to revolutionize personal study routines by combining Google Gemini AI with high-frequency active recall and the SM-2 Spaced Repetition algorithm.
          </div>
        </div>

        {/* Engineering Stack */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-extrabold text-indigo-700 uppercase tracking-widest flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-600" /> Engineering Stack
          </h4>
          <div className="flex flex-wrap gap-2 sm:gap-2.5">
            {techStack.map((tech, idx) => (
              <span
                key={idx}
                className="text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 px-3.5 py-2 rounded-xl shadow-2xs transition-all cursor-default"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>

        {/* Action Button & Contact Bar */}
        <div className="pt-4 border-t flex flex-wrap items-center justify-between gap-4">
          <a
            href="https://www.linkedin.com/in/jai-prakash-patel-a7ba76339?utm_source=share_via&utm_content=profile&utm_medium=member_android"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 active:scale-95 text-white text-xs font-bold shadow-md shadow-indigo-200 hover:scale-105 transition-all cursor-pointer"
          >
            <LinkedInIcon className="w-4 h-4 text-white" />
            <span>Connect on LinkedIn</span>
            <ExternalLink className="w-3.5 h-3.5 text-indigo-200" />
          </a>

          <div className="text-xs text-slate-400 font-medium flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Available for innovative AI &amp; Web architecture</span>
          </div>
        </div>

      </div>

      {/* ── Architecture Highlights Grid ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Code2 className="w-5 h-5 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
            Core Technical Architecture &amp; Implementation
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {architecturalHighlights.map((arch, i) => {
            const Icon = arch.icon;
            return (
              <div
                key={i}
                className="sm-card p-5 rounded-2xl border border-slate-200 hover:border-indigo-300 transition-all space-y-2 bg-white"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${arch.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                      {arch.title}
                    </h4>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                    {arch.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed font-normal pt-1">
                  {arch.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
