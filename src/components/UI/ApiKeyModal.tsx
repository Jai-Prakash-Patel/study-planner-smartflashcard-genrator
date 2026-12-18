'use client';

import React, { useState, useEffect } from 'react';
import { Key, Eye, EyeOff, X, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { getApiKey, saveApiKey, removeApiKey, checkServerGeminiConfigured, persistServerGeminiKey, canPersistServerGeminiKey } from '@/lib/storage';
import { validateApiKey } from '@/lib/gemini';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeySaved?: () => void;
}

export default function ApiKeyModal({ isOpen, onClose, onKeySaved }: ApiKeyModalProps) {
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [serverKeyActive, setServerKeyActive] = useState(false);

  useEffect(() => {
    if (isOpen) {
      checkServerGeminiConfigured().then(setServerKeyActive);
      const timer = setTimeout(() => {
        setKeyInput(getApiKey());
        setStatus('idle');
        setErrorMessage('');
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async () => {
    const trimmed = keyInput.trim();
    if (!trimmed) {
      removeApiKey();
      onKeySaved?.();
      onClose();
      return;
    }
    saveApiKey(trimmed);
    if (canPersistServerGeminiKey()) {
      const persisted = await persistServerGeminiKey(trimmed);
      if (persisted) setServerKeyActive(true);
    }
    onKeySaved?.();
    onClose();
  };

  const handleTestKey = async () => {
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setStatus('error');
      setErrorMessage('Please enter a key before testing.');
      return;
    }

    setStatus('testing');
    setErrorMessage('');

    try {
      // Validate key by running a tiny model check with retry and fallback
      const isValid = await validateApiKey(trimmed);
      
      if (isValid) {
        saveApiKey(trimmed);
        if (canPersistServerGeminiKey()) {
          const persisted = await persistServerGeminiKey(trimmed);
          if (persisted) setServerKeyActive(true);
        }
        onKeySaved?.();
        setStatus('success');
      } else {
        throw new Error('Received an empty response.');
      }
    } catch (err) {
      console.error('API Key test failed:', err);
      setStatus('error');
      setErrorMessage(
        (err as Error).message || 'API Key validation failed. Please check that the key is correct and active.'
      );
    }
  };

  const handleRemove = () => {
    removeApiKey();
    setKeyInput('');
    setStatus('idle');
    onKeySaved?.();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0f19]/80 backdrop-blur-md animate-pop-in">
      <div className="w-full max-w-md overflow-hidden bg-[#111827] border border-white/10 rounded-3xl shadow-2xl text-slate-100">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10 bg-gradient-to-r from-indigo-950/40 via-violet-950/40 to-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
              <Key className="w-5 h-5" />
            </div>
            <h3 className="font-extrabold text-lg text-white" style={{ fontFamily: 'var(--font-outfit)' }}>
              Gemini API Setup
            </h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          <p className="text-xs leading-relaxed text-slate-300 font-medium">
            This app generates flashcards and study plans using the Gemini API. 
            Your API key is saved in your browser&apos;s local storage so you don&apos;t have to re-enter it, or you can configure <code className="text-indigo-300 font-mono">GEMINI_API_KEY</code> once in <code className="text-indigo-300 font-mono">.env.local</code> for automatic server-side access.
          </p>

          {serverKeyActive && (
            <div className="flex items-start gap-2.5 p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-2xl text-xs text-emerald-200">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Server key active (.env.local)</span>
                <span className="text-[11px] text-emerald-300/80">
                  Gemini is already configured on the server — AI features work automatically without entering a key here. Enter a key below only if you want to override it.
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-[11px] font-extrabold text-indigo-300 uppercase tracking-widest">
              Gemini API Key
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full pl-4 pr-10 py-3 bg-[#0b0f19] border border-indigo-500/30 rounded-2xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/20 transition-all font-mono"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <a 
              href="https://aistudio.google.com/" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="inline-block text-xs font-bold text-indigo-400 hover:text-indigo-300 hover:underline"
            >
              Get a free API Key from Google AI Studio &rarr;
            </a>
          </div>

          {/* Test Status Indicators */}
          {status === 'testing' && (
            <div className="flex items-center gap-2.5 p-3.5 bg-indigo-950/40 border border-indigo-500/40 rounded-2xl text-xs text-indigo-200">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-400 shrink-0" />
              <span className="font-bold">Testing key with active Gemini models...</span>
            </div>
          )}

          {status === 'success' && (
            <div className="flex items-start gap-2.5 p-3.5 bg-emerald-950/40 border border-emerald-500/40 rounded-2xl text-xs text-emerald-200">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Key verified &amp; saved!</span>
                <span className="text-[11px] text-emerald-300/80">Your API key is saved automatically and ready to use.</span>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="flex items-start gap-2.5 p-3.5 bg-rose-950/40 border border-rose-500/40 rounded-2xl text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Validation Failed</span>
                <span className="text-[11px] text-rose-300/90">{errorMessage}</span>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between p-5 bg-[#0b0f19]/80 border-t border-white/10">
          <button
            onClick={handleRemove}
            disabled={!keyInput}
            className="px-4 py-2.5 border border-rose-500/40 text-rose-300 text-xs font-bold rounded-xl hover:bg-rose-950/40 disabled:opacity-40 transition-all"
          >
            Clear Key
          </button>
          
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleTestKey}
              disabled={status === 'testing' || !keyInput}
              className="px-4 py-2.5 border border-indigo-500/40 text-xs font-bold text-indigo-200 rounded-xl hover:bg-indigo-950/40 disabled:opacity-40 transition-all"
            >
              Test Key
            </button>
            <button
              onClick={handleSave}
              className="px-5 py-2.5 glow-button text-xs font-bold rounded-xl"
            >
              Save & Close
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
