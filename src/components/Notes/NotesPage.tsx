'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText, Plus, Search, Trash2, Edit3, BookOpen, Download,
  Copy, Check, Sparkles, Tag, ArrowRight, Save, Clock
} from 'lucide-react';
import { Note, getNotes, addNote, updateNote, deleteNote, saveDeck, Deck, Flashcard, ensureGeminiKeyAvailable } from '@/lib/storage';
import { generateFlashcards } from '@/lib/gemini';

interface NotesPageProps {
  setActiveTab: (tab: string) => void;
  setSelectedDeckId?: (id: string) => void;
  openApiKeyModal?: () => void;
}

const SUBJECT_COLORS = [
  { name: 'Data Structures', color: '#ef4444' },
  { name: 'Machine Learning', color: '#3b82f6' },
  { name: 'Operating System', color: '#f59e0b' },
  { name: 'DBMS', color: '#10b981' },
  { name: 'Computer Networks', color: '#8b5cf6' },
  { name: 'General', color: '#6366f1' },
];

export default function NotesPage({ setActiveTab, setSelectedDeckId, openApiKeyModal }: NotesPageProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [searchVal, setSearchVal] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  // Editor state
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editSubject, setEditSubject] = useState('General');

  // AI Flashcards generation from note
  const [isGeneratingFlashcards, setIsGeneratingFlashcards] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const loadedNotes = getNotes();
    setNotes(loadedNotes);
    if (loadedNotes.length > 0 && !activeNoteId) {
      setActiveNoteId(loadedNotes[0].id);
    }
  }, []);

  const activeNote = useMemo(() => {
    return notes.find(n => n.id === activeNoteId) || (notes.length > 0 ? notes[0] : null);
  }, [notes, activeNoteId]);

  const filteredNotes = useMemo(() => {
    return notes.filter(n => {
      const matchesSearch = !searchVal.trim() ||
        n.title.toLowerCase().includes(searchVal.toLowerCase()) ||
        n.content.toLowerCase().includes(searchVal.toLowerCase());
      const matchesSubject = selectedSubject === 'all' || n.subject === selectedSubject;
      return matchesSearch && matchesSubject;
    });
  }, [notes, searchVal, selectedSubject]);

  const handleStartCreate = () => {
    setIsEditing(true);
    setActiveNoteId(null);
    setEditTitle('');
    setEditContent('');
    setEditSubject('General');
  };

  const handleStartEdit = (note: Note) => {
    setIsEditing(true);
    setActiveNoteId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
    setEditSubject(note.subject);
  };

  const handleSaveNote = () => {
    if (!editTitle.trim()) return;
    const colorObj = SUBJECT_COLORS.find(c => c.name === editSubject) || SUBJECT_COLORS[5];

    if (activeNoteId) {
      updateNote(activeNoteId, {
        title: editTitle.trim(),
        content: editContent.trim(),
        subject: editSubject,
        color: colorObj.color,
      });
    } else {
      const created = addNote({
        title: editTitle.trim(),
        content: editContent.trim(),
        subject: editSubject,
        color: colorObj.color,
      });
      setActiveNoteId(created.id);
    }

    setNotes(getNotes());
    setIsEditing(false);
  };

  const handleDeleteNote = (id: string) => {
    deleteNote(id);
    const updated = getNotes();
    setNotes(updated);
    if (activeNoteId === id) {
      setActiveNoteId(updated.length > 0 ? updated[0].id : null);
    }
  };

  const handleCopy = (content: string, id: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownload = (note: Note) => {
    const blob = new Blob([`# ${note.title}\nSubject: ${note.subject}\n\n${note.content}`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${note.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // 1-Click Convert Note to Flashcards with Gemini
  const handleConvertToFlashcards = async (note: Note) => {
    if (!(await ensureGeminiKeyAvailable())) {
      openApiKeyModal?.();
      return;
    }

    setIsGeneratingFlashcards(true);
    try {
      const rawCards = await generateFlashcards(note.subject, note.content, 6);
      const newCards: Flashcard[] = rawCards.map((c, i) => ({
        id: `note-card-${Date.now()}-${i}`,
        question: c.question,
        answer: c.answer,
        hint: c.hint,
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: new Date().toISOString(),
      }));

      const newDeck: Deck = {
        id: `deck-note-${Date.now()}`,
        name: note.title.slice(0, 45),
        description: `Generated from study note: "${note.title}"`,
        createdAt: new Date().toISOString(),
        cards: newCards,
      };

      saveDeck(newDeck);
      setSelectedDeckId?.(newDeck.id);
      setActiveTab('flashcards');
    } catch (e: any) {
      console.error('Note to flashcard error:', e);
      alert(e?.message || 'Failed to generate flashcards from note. Check your Gemini API key.');
    } finally {
      setIsGeneratingFlashcards(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto min-w-0 pb-12">
      {/* ── Hero Banner ── */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
        style={{
          background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 50%, #1e40af 100%)',
          boxShadow: '0 8px 32px rgba(2, 132, 199, 0.25)',
        }}
      >
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold mb-3 backdrop-blur-sm">
            <FileText className="w-4 h-4 text-sky-200" />
            <span>Smart Study Notes</span>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
            Notes &amp; Summaries
          </h1>
          <p className="text-sky-100 text-sm md:text-base mt-2 leading-relaxed">
            Organize core lecture summaries, code snippets, and transform any note into flashcards in one click with Gemini AI.
          </p>
        </div>
      </div>

      {/* ── Main Two-Column Notes Explorer ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
        {/* Left Column: Notes List & Filter */}
        <div className="sm-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="sm-card-title flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-600" />
              <span>All Notes ({notes.length})</span>
            </h3>
            <button
              onClick={handleStartCreate}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Note</span>
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search notes..."
              value={searchVal}
              onChange={e => setSearchVal(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-200"
            />
          </div>

          {/* Subject Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setSelectedSubject('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                selectedSubject === 'all'
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All
            </button>
            {SUBJECT_COLORS.map(c => (
              <button
                key={c.name}
                onClick={() => setSelectedSubject(c.name)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  selectedSubject === c.name
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Notes items list */}
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredNotes.map(n => {
              const active = n.id === activeNoteId && !isEditing;
              return (
                <div
                  key={n.id}
                  onClick={() => {
                    setActiveNoteId(n.id);
                    setIsEditing(false);
                  }}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-sky-50/80 border-sky-300 shadow-sm'
                      : 'bg-white border-slate-100 hover:bg-slate-50'
                  }`}
                  style={{ borderLeftWidth: '4px', borderLeftColor: n.color || '#6366f1' }}
                >
                  <p className="text-xs font-bold text-slate-800 truncate">{n.title}</p>
                  <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-snug">{n.content}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2 font-medium">
                    <span className="font-bold" style={{ color: n.color }}>{n.subject}</span>
                    <span>{new Date(n.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                  </div>
                </div>
              );
            })}

            {filteredNotes.length === 0 && (
              <div className="text-center py-8 text-slate-400">
                <p className="text-xs font-semibold">No notes found.</p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Note Viewer or Editor */}
        <div className="sm-card p-6 md:p-8 space-y-5">
          {isEditing ? (
            /* Note Editor */
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="sm-card-title flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-sky-600" />
                  <span>{activeNoteId ? 'Edit Note' : 'Create New Note'}</span>
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsEditing(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveNote}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Note</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Subject</label>
                <select
                  value={editSubject}
                  onChange={e => setEditSubject(e.target.value)}
                  className="w-full sm:w-60 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-200"
                >
                  {SUBJECT_COLORS.map(c => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Note Title</label>
                <input
                  type="text"
                  placeholder="e.g. Key Concept Summary"
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-200"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Content (Markdown supported)</label>
                <textarea
                  rows={14}
                  placeholder="Type your study notes, definitions, formulas, or lecture summaries here..."
                  value={editContent}
                  onChange={e => setEditContent(e.target.value)}
                  className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-sky-200"
                />
              </div>
            </div>
          ) : activeNote ? (
            /* Note Viewer */
            <div className="space-y-5 animate-fade-in">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b pb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                      style={{ background: (activeNote.color || '#0284c7') + '20', color: activeNote.color || '#0284c7' }}
                    >
                      {activeNote.subject}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      Updated {new Date(activeNote.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <h2 className="text-xl md:text-2xl font-black text-slate-800 leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
                    {activeNote.title}
                  </h2>
                </div>

                {/* Actions Toolbar */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleStartEdit(activeNote)}
                    className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Edit Note"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleCopy(activeNote.content, activeNote.id)}
                    className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Copy Content"
                  >
                    {copiedId === activeNote.id ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => handleDownload(activeNote)}
                    className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Download as .md"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteNote(activeNote.id)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    title="Delete Note"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Note Content Body */}
              <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-100 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap font-sans">
                {activeNote.content}
              </div>

              {/* AI Conversion Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-sky-600" />
                    <span>Turn This Note into Flashcards</span>
                  </p>
                  <p className="text-[11px] text-sky-700/80">
                    Gemini AI will synthesize questions, answers, and hints directly from this summary.
                  </p>
                </div>

                <button
                  onClick={() => handleConvertToFlashcards(activeNote)}
                  disabled={isGeneratingFlashcards}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-95 text-white font-bold text-xs shadow-md shadow-sky-300 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isGeneratingFlashcards ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Generating Deck...</span>
                    </>
                  ) : (
                    <>
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Convert to Deck →</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-16 text-slate-400 space-y-3">
              <FileText className="w-12 h-12 mx-auto opacity-30 text-sky-500" />
              <p className="text-sm font-bold text-slate-700">No note selected</p>
              <p className="text-xs">Select a note from the left sidebar or create a new one.</p>
              <button
                onClick={handleStartCreate}
                className="px-4 py-2 rounded-xl bg-sky-600 text-white font-bold text-xs shadow-sm hover:bg-sky-700 transition-all cursor-pointer"
              >
                + Create Note
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
