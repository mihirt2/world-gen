'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { hasGeneratedConvexApi } from '@/lib/persistence/convexAvailability';

interface RemoteWorld {
  _id: string;
  name: string;
  status: 'draft' | 'active' | 'archived';
  createdAt: number;
  updatedAt: number;
  lastPlayedAt?: number;
}

export interface WorldSelectProps {
  open: boolean;
  onClose: () => void;
  onSelectWorld: (worldInstanceId: string) => void;
  sessionId: string;
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  active: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  archived: 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30',
};

function PersistenceNotConfigured() {
  return (
    <div className="flex flex-col items-center justify-center h-40 gap-2 text-white/50">
      <p className="text-sm">Persistence not configured.</p>
      <p className="text-xs">Set `NEXT_PUBLIC_CONVEX_URL` and generate the Convex client API to enable world save/resume.</p>
    </div>
  );
}

interface NewWorldFormProps {
  sessionId: string;
  onCreated: (id: string) => void;
  onCancel: () => void;
}

function NewWorldForm({ sessionId, onCreated, onCancel }: NewWorldFormProps) {
  const [name, setName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const createWorld = useMutation(api.worlds.createWorld);
  const placeholderTemplateId = 'placeholder' as Id<'worldTemplates'>;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || isCreating) return;

    setIsCreating(true);
    try {
      const id = await createWorld({
        templateId: placeholderTemplateId,
        sessionId,
        name: name.trim(),
        sceneSpecJson: '',
      });
      onCreated(id as string);
    } catch (err) {
      console.error('[WorldSelect] createWorld failed:', err);
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 p-4 bg-white/5 rounded-lg border border-white/10"
    >
      <p className="text-sm text-white/70 font-medium">New World</p>
      <input
        ref={inputRef}
        type="text"
        placeholder="World name..."
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full bg-white/10 border border-white/20 rounded-md px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-indigo-400"
      />
      <div className="flex gap-2 justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-sm text-white/50 hover:text-white/80 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!name.trim() || isCreating}
          className="px-4 py-1.5 text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-md transition-colors"
        >
          {isCreating ? 'Creating...' : 'Create'}
        </button>
      </div>
    </form>
  );
}

function WorldSelectShell({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-black/60 z-40"
            onClick={onClose}
          />

          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed inset-x-0 mx-auto top-[10vh] z-50 w-full max-w-lg bg-zinc-900/95 border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <h2 className="text-base font-semibold text-white">Worlds</h2>
              <button
                onClick={onClose}
                className="text-white/40 hover:text-white/80 text-lg leading-none transition-colors"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function ConfiguredWorldSelect({ open, onClose, onSelectWorld, sessionId }: WorldSelectProps) {
  const worlds = useQuery(api.worlds.listWorlds, { sessionId }) as RemoteWorld[] | undefined;
  const touchWorld = useMutation(api.worlds.touchWorld);
  const deleteWorld = useMutation(api.worlds.deleteWorld);
  const [showNewForm, setShowNewForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteId) { setConfirmDeleteId(null); return; }
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose, confirmDeleteId]);

  async function handleDelete(worldInstanceId: string) {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteWorld({ worldInstanceId: worldInstanceId as Id<'worldInstances'> });
    } catch (err) {
      console.warn('[WorldSelect] deleteWorld failed:', err);
    } finally {
      setIsDeleting(false);
      setConfirmDeleteId(null);
    }
  }

  async function handleResume(worldInstanceId: string) {
    try {
      await touchWorld({ worldInstanceId: worldInstanceId as Id<'worldInstances'> });
    } catch (err) {
      console.warn('[WorldSelect] touchWorld failed:', err);
    }
    onSelectWorld(worldInstanceId);
    onClose();
  }

  function handleCreated(id: string) {
    setShowNewForm(false);
    onSelectWorld(id);
    onClose();
  }

  return (
    <WorldSelectShell open={open} onClose={onClose}>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[65vh]">
        {worlds === undefined ? (
          <div className="flex items-center justify-center h-20 text-white/40 text-sm">
            Loading...
          </div>
        ) : worlds.length === 0 && !showNewForm ? (
          <div className="flex flex-col items-center justify-center h-24 text-white/40 text-sm gap-1">
            <p>No saved worlds yet.</p>
            <p className="text-xs">Create one below to get started.</p>
          </div>
        ) : (
          worlds.map((world) => (
            <div
              key={world._id}
              className="flex items-center justify-between gap-3 p-3 bg-white/5 hover:bg-white/8 rounded-lg border border-white/10 transition-colors"
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-sm font-medium text-white truncate">{world.name}</span>
                <span className="text-xs text-white/40">
                  {world.lastPlayedAt
                    ? `Last played ${formatRelativeTime(world.lastPlayedAt)}`
                    : `Created ${formatRelativeTime(world.createdAt)}`}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs px-2 py-0.5 rounded-full border capitalize ${STATUS_COLORS[world.status] ?? STATUS_COLORS.draft}`}
                >
                  {world.status}
                </span>
                {world.status !== 'archived' && (
                  <button
                    onClick={() => handleResume(world._id)}
                    className="px-3 py-1 text-xs bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors"
                  >
                    Resume
                  </button>
                )}
                {confirmDeleteId === world._id ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleDelete(world._id)}
                      disabled={isDeleting}
                      className="px-2 py-1 text-xs bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-md transition-colors"
                    >
                      {isDeleting ? '…' : 'Confirm'}
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 text-xs text-white/50 hover:text-white/80 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDeleteId(world._id)}
                    className="px-2 py-1 text-xs text-white/30 hover:text-red-400 transition-colors"
                    title="Delete world"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          ))
        )}

        {showNewForm && (
          <NewWorldForm
            sessionId={sessionId}
            onCreated={handleCreated}
            onCancel={() => setShowNewForm(false)}
          />
        )}
      </div>

      {!showNewForm && (
        <div className="px-4 py-3 border-t border-white/10">
          <button
            onClick={() => setShowNewForm(true)}
            className="w-full py-2 text-sm bg-white/8 hover:bg-white/12 text-white/70 hover:text-white rounded-lg border border-white/10 transition-colors"
          >
            + New World
          </button>
        </div>
      )}
    </WorldSelectShell>
  );
}

export function WorldSelect(props: WorldSelectProps) {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL || !hasGeneratedConvexApi) {
    return (
      <WorldSelectShell open={props.open} onClose={props.onClose}>
        <div className="p-4">
          <PersistenceNotConfigured />
        </div>
      </WorldSelectShell>
    );
  }

  return <ConfiguredWorldSelect {...props} />;
}
