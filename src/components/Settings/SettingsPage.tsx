'use client';

import React, { useState, useEffect } from 'react';
import {
  Settings, Key, User, Bell, Volume2, Download, Upload, Trash2,
  Check, AlertCircle, Save, ExternalLink, ShieldCheck, Sparkles, Moon, Sun
} from 'lucide-react';
import {
  getApiKey, saveApiKey, removeApiKey, checkServerGeminiConfigured,
  persistServerGeminiKey, canPersistServerGeminiKey,
  getUserSettings, saveUserSettings, UserSettings,
  exportAllData, importAllData, getClerkUserDisplayName
} from '@/lib/storage';
import { useUser } from '@clerk/nextjs';
import { validateApiKey } from '@/lib/gemini';
import DeveloperProfile from '@/components/Developer/DeveloperProfile';

interface SettingsPageProps {
  setActiveTab: (tab: string) => void;
}

export default function SettingsPage({ setActiveTab }: SettingsPageProps) {
  // API Key state
  const [apiKey, setApiKeyState] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [keyValidationStatus, setKeyValidationStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [keyErrorMsg, setKeyErrorMsg] = useState('');
  const [serverKeyActive, setServerKeyActive] = useState(false);

  // User Settings state
  const [settings, setSettings] = useState<UserSettings>(getUserSettings());
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Backup & Import state
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const { user } = useUser();

  useEffect(() => {
    setApiKeyState(getApiKey());
    checkServerGeminiConfigured().then(setServerKeyActive);
    const curr = getUserSettings();
    if (user) {
      const clerkName = getClerkUserDisplayName(user);
      if (clerkName && (!curr.studentName || curr.studentName === 'Jai Prakash' || curr.studentName === 'Student')) {
        curr.studentName = clerkName;
        saveUserSettings(curr);
      }
    }
    setSettings(curr);
  }, [user]);

  const handleValidateAndSaveKey = async () => {
    const key = apiKey.trim();
    if (!key) {
      removeApiKey();
      setKeyValidationStatus('idle');
      alert('API key removed.');
      return;
    }

    setIsValidating(true);
    setKeyValidationStatus('idle');
    setKeyErrorMsg('');

    try {
      const isValid = await validateApiKey(key);
      if (isValid) {
        saveApiKey(key);
        if (canPersistServerGeminiKey()) {
          const persisted = await persistServerGeminiKey(key);
          if (persisted) setServerKeyActive(true);
        }
        setKeyValidationStatus('valid');
      } else {
        setKeyValidationStatus('invalid');
        setKeyErrorMsg('Invalid API Key. Please verify in Google AI Studio.');
      }
    } catch (err: any) {
      setKeyValidationStatus('invalid');
      setKeyErrorMsg(err?.message || 'Failed to validate API key.');
    } finally {
      setIsValidating(false);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    saveUserSettings(settings);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleExportData = () => {
    const json = exportAllData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aetherstudy_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = importAllData(content);
      if (success) {
        setImportStatus('success');
        setSettings(getUserSettings());
        setTimeout(() => setImportStatus('idle'), 3000);
      } else {
        setImportStatus('error');
      }
    };
    reader.readAsText(file);
  };

  const handleClearAllData = () => {
    if (typeof window !== 'undefined') {
      const savedKey = getApiKey();
      localStorage.clear();
      if (savedKey) saveApiKey(savedKey);
      window.location.reload();
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto min-w-0 pb-16">
      {/* ── Hero Banner ── */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
        style={{
          background: 'linear-gradient(135deg, #334155 0%, #475569 50%, #1e293b 100%)',
          boxShadow: '0 8px 32px rgba(51, 65, 85, 0.25)',
        }}
      >
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold mb-3 backdrop-blur-sm">
            <Settings className="w-4 h-4 text-slate-300" />
            <span>Preferences &amp; System</span>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
            App Settings
          </h1>
          <p className="text-slate-200 text-sm md:text-base mt-2 leading-relaxed">
            Manage your Google Gemini API credentials, study goals, sound preferences, and data backups.
          </p>
        </div>
      </div>

      {/* ── 1. Gemini AI API Key Section ── */}
      <div className="sm-card p-6 md:p-8 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Key className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="sm-card-title">Google Gemini API Key</h3>
              <p className="text-xs text-slate-400">Required for Study Planner, Flashcards &amp; YouTube conversions</p>
            </div>
          </div>

          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800"
          >
            <span>Get Free API Key</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="space-y-3 pt-2">
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <div className="relative flex-1 w-full">
              <input
                type={showKey ? 'text' : 'password'}
                placeholder="AIzaSy..."
                value={apiKey}
                onChange={e => {
                  setApiKeyState(e.target.value);
                  setKeyValidationStatus('idle');
                }}
                className="w-full pl-4 pr-16 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-300 shadow-inner"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600"
              >
                {showKey ? 'Hide' : 'Show'}
              </button>
            </div>

            <button
              onClick={handleValidateAndSaveKey}
              disabled={isValidating}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isValidating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Validating...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save API Key</span>
                </>
              )}
            </button>
          </div>

          {keyValidationStatus === 'valid' && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>Gemini API Key verified and saved successfully!</span>
            </div>
          )}

          {keyValidationStatus === 'invalid' && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <span>{keyErrorMsg}</span>
            </div>
          )}

          {serverKeyActive && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Server-side <code className="font-mono">GEMINI_API_KEY</code> is active in <code className="font-mono">.env.local</code> — AI features work across all browsers/ports without re-entering a key.
              </span>
            </div>
          )}

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Your API key is saved in browser <code className="font-mono">localStorage</code> (and preserved on study data reset). To avoid entering it per browser/port completely, add <code className="font-mono">GEMINI_API_KEY=your_key</code> to <code className="font-mono">.env.local</code>.
          </p>
        </div>
      </div>

      {/* ── 2. Study Targets & Profile ── */}
      <form onSubmit={handleSaveSettings} className="sm-card p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <User className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="sm-card-title">Study Preferences</h3>
              <p className="text-xs text-slate-400">Configure your daily learning benchmarks</p>
            </div>
          </div>

          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
          >
            {savedSuccess ? <Check className="w-3.5 h-3.5 text-white" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savedSuccess ? 'Saved!' : 'Save Preferences'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Student Display Name</label>
            <input
              type="text"
              value={settings.studentName}
              onChange={e => setSettings({ ...settings, studentName: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Daily Study Hours Target</label>
            <input
              type="number"
              min="0.5"
              step="0.5"
              max="16"
              value={settings.dailyHoursTarget}
              onChange={e => setSettings({ ...settings, dailyHoursTarget: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Daily Flashcard Goal (Cards)</label>
            <input
              type="number"
              min="5"
              step="5"
              max="200"
              value={settings.dailyCardsTarget}
              onChange={e => setSettings({ ...settings, dailyCardsTarget: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Default Focus Duration</label>
            <select
              value={settings.defaultPomodoroMinutes}
              onChange={e => setSettings({ ...settings, defaultPomodoroMinutes: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <option value={20}>20 Minutes</option>
              <option value={25}>25 Minutes (Standard Pomodoro)</option>
              <option value={45}>45 Minutes</option>
              <option value={50}>50 Minutes (Deep Work)</option>
            </select>
          </div>
        </div>

        <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="sound-check"
              checked={settings.soundEnabled}
              onChange={e => setSettings({ ...settings, soundEnabled: e.target.checked })}
              className="w-4 h-4 text-indigo-600 rounded"
            />
            <label htmlFor="sound-check" className="text-xs font-bold text-slate-700 cursor-pointer">
              Enable session completion sound effects
            </label>
          </div>
        </div>
      </form>

      {/* ── 3. Data Backup, Export & Restore ── */}
      <div className="sm-card p-6 md:p-8 space-y-5">
        <div className="flex items-center gap-2.5 border-b pb-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Download className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="sm-card-title">Data Backup &amp; Storage</h3>
            <p className="text-xs text-slate-400">Export your flashcard decks, goals, notes, and progress</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button
            onClick={handleExportData}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <Download className="w-4 h-4 text-indigo-600" />
            <span>Export Data (JSON)</span>
          </button>

          <label className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs">
            <Upload className="w-4 h-4 text-emerald-600" />
            <span>Restore Backup</span>
            <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
          </label>

          <button
            onClick={() => setShowClearConfirm(true)}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer sm:ml-auto"
          >
            <Trash2 className="w-4 h-4" />
            <span>Reset Local Data</span>
          </button>
        </div>

        {importStatus === 'success' && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>All study decks, schedules, notes, and goals restored successfully!</span>
          </div>
        )}

        {importStatus === 'error' && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>Failed to import backup file. Ensure it is a valid JSON export.</span>
          </div>
        )}
      </div>

      {/* ── 4. Developer & Creator Profile ── */}
      <DeveloperProfile isEmbedded={true} setActiveTab={setActiveTab} />

      {/* ── 5. App Info ── */}
      <div className="sm-card p-6 text-center space-y-2">
        <p className="text-xs font-bold text-slate-700" style={{ fontFamily: 'var(--font-outfit)' }}>
          AetherStudy — Intelligent AI Study Suite
        </p>
        <p className="text-[11px] text-slate-400">
          Powered by Next.js 16, Google Gemini 2.0 Flash, SuperMemo SM-2 &amp; Web Audio API
        </p>
      </div>

      {/* Clear Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl space-y-4 animate-pop-in">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-bold text-slate-800 text-base">Reset All Study Data?</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                This will wipe all flashcard decks, study schedules, notes, and focus logs from this browser. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleClearAllData}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md transition-all cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
