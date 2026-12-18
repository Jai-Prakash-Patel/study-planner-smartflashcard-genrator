'use client';

import React from 'react';
import { X, ExternalLink, Sparkles, Cpu, Award, Users } from 'lucide-react';

interface DeveloperModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LinkedInIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.25V10.9H6.46M7.86 6.88a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9Z"/>
  </svg>
);

export default function DeveloperModal({ isOpen, onClose }: DeveloperModalProps) {
  if (!isOpen) return null;

  const techStack = [
    'Next.js 16 App Router',
    'React 19 Server/Client Components',
    'TypeScript',
    'Google Gemini AI API',
    'SM-2 Spaced Repetition Algorithm',
    'Tailwind CSS Design System',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0f19]/85 backdrop-blur-md animate-pop-in">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#111827] border border-white/10 rounded-3xl shadow-2xl text-slate-100 relative">
        
        {/* Ambient Top Glow */}
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10 bg-gradient-to-r from-indigo-950/40 via-purple-950/40 to-slate-900 sticky top-0 z-20 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-white" style={{ fontFamily: 'var(--font-outfit)' }}>
                Team & Creator Spotlight
              </h3>
              <p className="text-[11px] text-slate-400 font-semibold">The minds behind AetherStudy</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 relative z-10">
          
          {/* Team Members List */}
          <div className="space-y-4">
            
            {/* Developer Card Header */}
            <div className="relative overflow-hidden flex flex-col sm:flex-row items-center gap-4 bg-gradient-to-r from-indigo-950/40 via-[#1f2937]/60 to-[#111827] border border-indigo-500/30 p-4.5 rounded-2xl transition-all hover:border-indigo-400/60 hover:shadow-[0_0_20px_rgba(99,102,241,0.25)]">
              <img
                src="/developer_avatar.png"
                alt="Jai Prakash Patel"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/developer_avatar.jpg';
                }}
                className="w-20 h-20 rounded-2xl object-cover border-2 border-indigo-400/80 shadow-[0_0_24px_rgba(99,102,241,0.5)] shrink-0 transition-transform duration-300 hover:scale-105"
              />
              <div className="text-center sm:text-left space-y-1">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 px-3 py-1 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.3)]">
                  <Award className="w-3 h-3 text-emerald-400" /> Lead Developer & Creator
                </span>
                <h2 className="text-lg font-black text-white tracking-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
                  Jai Prakash Patel
                </h2>
                <p className="text-xs text-indigo-300 font-semibold">
                  Full-Stack AI Software Engineer & Architect
                </p>
              </div>
            </div>

          </div>

          {/* About & Mission */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-extrabold text-indigo-300 uppercase tracking-widest flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> Vision & Engineering
            </h4>
            <p className="text-xs leading-relaxed text-slate-300 font-medium bg-[#0b0f19]/70 border border-white/10 p-4 rounded-2xl shadow-inner">
              Architected and engineered <strong className="text-indigo-200">AetherStudy</strong> to revolutionize personal study routines by combining Google Gemini AI with high-frequency active recall and the SM-2 Spaced Repetition algorithm.
            </p>
          </div>

          {/* Tech Stack Tags */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-extrabold text-indigo-300 uppercase tracking-widest flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-emerald-400" /> Engineering Stack
            </h4>
            <div className="flex flex-wrap gap-2">
              {techStack.map((tech, idx) => (
                <span key={idx} className="text-[11px] font-bold text-slate-200 bg-gradient-to-r from-indigo-950/60 to-purple-950/60 border border-indigo-500/30 px-3 py-1.5 rounded-xl shadow-sm hover:border-indigo-400/50 transition-all">
                  {tech}
                </span>
              ))}
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between p-5 bg-[#0b0f19]/90 border-t border-white/10 relative z-10">
          <a
            href="https://www.linkedin.com/in/jai-prakash-patel-a7ba76339?utm_source=share_via&utm_content=profile&utm_medium=member_android"
            target="_blank"
            rel="noopener noreferrer"
            className="glow-button inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 hover:scale-105 transition-all"
          >
            <LinkedInIcon className="w-4 h-4 text-white" />
            <span>Connect on LinkedIn</span>
            <ExternalLink className="w-3.5 h-3.5 text-indigo-200" />
          </a>

          <button
            onClick={onClose}
            className="px-4 py-2.5 border border-white/10 text-xs font-bold text-slate-300 rounded-xl hover:bg-white/5 transition-all"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
