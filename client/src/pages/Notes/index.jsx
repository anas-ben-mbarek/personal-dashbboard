import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import { Edit3, Eye, Folder, FolderPlus, Pin, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { api } from '../../lib/api';
import { displayDate } from '../../lib/formatters';
import { useNotes } from '../../hooks/useNotes';
import { useProjects } from '../../hooks/useProjects';

function snippet(text = '') {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (!compact) return 'No content';
  return compact.length > 60 ? `${compact.slice(0, 60)}...` : compact;
}

function MarkdownPreview({ children }) {
  return (
    <div className="min-h-[420px] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm leading-6 text-[var(--text-secondary)] [&_a]:text-[var(--accent)] [&_code]:rounded [&_code]:bg-[var(--bg-base)] [&_code]:px-1 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-[var(--text-primary)]">
      <ReactMarkdown>{children || 'No content yet.'}</ReactMarkdown>
    </div>
  );
}

function SidebarButton({ active, icon: Icon, children, count, onClick }) {
  return (
    <button
      className={`flex h-9 w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-3 text-sm font-semibold transition ${
        active
          ? 'border border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
      onClick={onClick}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Icon size={16} />
        <span className="truncate">{children}</span>
      </span>
      {count !== undefined ? <span className="mono-number text-xs">{count}</span> : null}
    </button>
  );
}

function NoteList({ title, notes, selectedId, onSelect, icon: Icon }) {
  if (!notes.length) return null;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2 px-1 text-xs font-bold uppercase text-[var(--text-muted)]">
        {Icon ? <Icon size={14} /> : null}
        {title}
      </div>
      {notes.map((note) => (
        <button
          key={note.id}
          className={`rounded-[var(--radius-sm)] border p-3 text-left transition ${
            Number(selectedId) === Number(note.id)
              ? 'border-[var(--accent-border)] bg-[var(--accent-muted)]'
              : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
          }`}
          onClick={() => onSelect(note)}
        >
          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">{note.title}</div>
          <div className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--text-secondary)]">{snippet(note.content)}</div>
          <div className="mt-2 text-[11px] text-[var(--text-muted)]">{displayDate(note.updated_at)}</div>
        </button>
      ))}
    </div>
  );
}

export default function Notes() {
  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [folderId, setFolderId] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [selectedNote, setSelectedNote] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState('edit');
  const [tagInput, setTagInput] = useState('');
  const [folderInput, setFolderInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const notes = useNotes({ folder: folderId, tag: tagFilter, search: debouncedSearch });
  const projects = useProjects({ sort: 'created' });
  const saveTimerRef = useRef(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(rawSearch), 200);
    return () => window.clearTimeout(timer);
  }, [rawSearch]);

  useEffect(() => {
    if (notes.error) toast.error(notes.error);
  }, [notes.error]);

  useEffect(() => {
    if (!notes.notes.length) {
      setSelectedNote(null);
      setDraft(null);
      setDirty(false);
      return;
    }
    const stillVisible = notes.notes.find((note) => Number(note.id) === Number(selectedNote?.id));
    if (!stillVisible) setSelectedNote(notes.notes[0]);
  }, [notes.notes, selectedNote?.id]);

  useEffect(() => {
    if (!selectedNote) return;
    api.notes
      .get(selectedNote.id)
      .then((note) => {
        setSelectedNote(note);
        setDraft({
          title: note.title || '',
          content: note.content || '',
          folder_id: note.folder_id || '',
          project_id: note.project_id || '',
          pinned: Boolean(note.pinned)
        });
        setDirty(false);
      })
      .catch((error) => toast.error(error.message));
  }, [selectedNote?.id]);

  useEffect(() => {
    if (!dirty || !draft || !selectedNote) return undefined;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const saved = await notes.updateNote(selectedNote.id, {
          title: draft.title,
          content: draft.content,
          folder_id: draft.folder_id || null,
          project_id: draft.project_id || null,
          pinned: draft.pinned ? 1 : 0
        });
        setSelectedNote(saved);
        setDirty(false);
        toast.success('Note saved');
        notes.reload().catch(() => {});
      } catch (error) {
        toast.error(error.message);
      }
    }, 500);

    return () => window.clearTimeout(saveTimerRef.current);
  }, [dirty, draft, selectedNote?.id]);

  const allTags = useMemo(() => {
    return [...new Set(notes.notes.flatMap((note) => note.tags || []).map((tag) => tag.tag))].sort((a, b) => a.localeCompare(b));
  }, [notes.notes]);

  const pinnedNotes = notes.notes.filter((note) => note.pinned);
  const regularNotes = notes.notes.filter((note) => !note.pinned);
  const inbox = notes.folders.find((folder) => folder.name === 'Inbox');

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setDirty(true);
  }

  async function createNote() {
    try {
      const note = await notes.createNote({
        title: 'Untitled Note',
        content: '',
        folder_id: folderId || inbox?.id || null
      });
      toast.success('Note created');
      await notes.reload();
      setSelectedNote(note);
      setMode('edit');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function createFolder(event) {
    event.preventDefault();
    const name = folderInput.trim();
    if (!name) {
      toast.error('Folder name is required');
      return;
    }
    try {
      await notes.createFolder({ name });
      setFolderInput('');
      await notes.reload();
      toast.success('Folder created');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function addTag(event) {
    event.preventDefault();
    if (!selectedNote || !tagInput.trim()) return;
    try {
      await notes.addTag(selectedNote.id, { tag: tagInput.trim() });
      setTagInput('');
      const refreshed = await api.notes.get(selectedNote.id);
      setSelectedNote(refreshed);
      await notes.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function removeTag(tagId) {
    try {
      await notes.removeTag(tagId);
      if (selectedNote) setSelectedNote(await api.notes.get(selectedNote.id));
      await notes.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await notes.deleteNote(deleteTarget.id);
      toast.success('Note deleted');
      setDeleteTarget(null);
      setSelectedNote(null);
      setDraft(null);
      await notes.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <PageWrapper
      title="Notes"
      subtitle="Markdown notes organized by folder, tag, project, and pinned priority."
      action={<Button icon={Plus} onClick={createNote}>New Note</Button>}
    >
      <Card className="overflow-hidden">
        <div className="grid min-h-[720px] lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="border-r border-[var(--border)] bg-[var(--bg-surface)] p-4">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3 top-3 text-[var(--text-muted)]" />
              <input
                className="input pl-10"
                value={rawSearch}
                onChange={(event) => setRawSearch(event.target.value)}
                placeholder="Search notes"
              />
            </div>

            <div className="mt-5 grid gap-2">
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Folders</div>
              <SidebarButton active={!folderId && !tagFilter} icon={Folder} count={notes.notes.length} onClick={() => { setFolderId(''); setTagFilter(''); }}>
                All Notes
              </SidebarButton>
              {notes.folders.map((folder) => (
                <SidebarButton
                  key={folder.id}
                  active={Number(folderId) === Number(folder.id)}
                  icon={Folder}
                  count={folder.note_count}
                  onClick={() => {
                    setFolderId(folder.id);
                    setTagFilter('');
                  }}
                >
                  {folder.name}
                </SidebarButton>
              ))}
              <form className="mt-2 flex gap-2" onSubmit={createFolder}>
                <input className="input" value={folderInput} onChange={(event) => setFolderInput(event.target.value)} placeholder="New folder" />
                <Button type="submit" variant="secondary" icon={FolderPlus} />
              </form>
            </div>

            <div className="mt-6 grid gap-2">
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Tags</div>
              {allTags.map((tag) => (
                <SidebarButton
                  key={tag}
                  active={tagFilter === tag}
                  icon={Tag}
                  onClick={() => {
                    setTagFilter(tag);
                    setFolderId('');
                  }}
                >
                  {tag}
                </SidebarButton>
              ))}
              {!allTags.length ? <div className="text-sm text-[var(--text-secondary)]">No tags yet.</div> : null}
            </div>

            <div className="mt-6 grid gap-4">
              <NoteList title="Pinned" icon={Pin} notes={pinnedNotes} selectedId={selectedNote?.id} onSelect={setSelectedNote} />
              <NoteList title="All notes" notes={regularNotes} selectedId={selectedNote?.id} onSelect={setSelectedNote} />
              {!notes.notes.length ? <div className="text-sm text-[var(--text-secondary)]">No notes match this view.</div> : null}
            </div>
          </div>

          <section className="min-w-0 p-5">
            {draft && selectedNote ? (
              <div className="grid gap-5">
                <input
                  className="w-full border-0 bg-transparent text-3xl font-semibold text-[var(--text-primary)] outline-none"
                  value={draft.title}
                  onChange={(event) => updateDraft('title', event.target.value)}
                />
                <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border)] py-3">
                  <div className="flex flex-wrap gap-2">
                    <Button variant={mode === 'edit' ? 'primary' : 'secondary'} icon={Edit3} onClick={() => setMode('edit')}>Edit</Button>
                    <Button variant={mode === 'preview' ? 'primary' : 'secondary'} icon={Eye} onClick={() => setMode('preview')}>Preview</Button>
                    <Button
                      variant={draft.pinned ? 'primary' : 'secondary'}
                      icon={Pin}
                      onClick={() => updateDraft('pinned', !draft.pinned)}
                    >
                      Pin
                    </Button>
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-muted)]">
                    {dirty ? 'Saving...' : `Saved ${displayDate(selectedNote.updated_at)}`}
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="field">
                    <label>Attach to Project</label>
                    <select className="input" value={draft.project_id || ''} onChange={(event) => updateDraft('project_id', event.target.value)}>
                      <option value="">No project</option>
                      {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Folder</label>
                    <select className="input" value={draft.folder_id || ''} onChange={(event) => updateDraft('folder_id', event.target.value)}>
                      {notes.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Tags</label>
                    <form className="flex gap-2" onSubmit={addTag}>
                      <input className="input" value={tagInput} onChange={(event) => setTagInput(event.target.value)} placeholder="Add tag" />
                      <Button type="submit" variant="secondary" icon={Plus} />
                    </form>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(selectedNote.tags || []).map((tag) => (
                    <span key={tag.id} className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-muted)] px-2 text-xs font-semibold text-[var(--accent)]">
                      {tag.tag}
                      <button className="grid h-5 w-5 place-items-center rounded hover:bg-[var(--bg-hover)]" onClick={() => removeTag(tag.id)} aria-label={`Remove ${tag.tag}`}>
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>

                {mode === 'edit' ? (
                  <textarea
                    className="input min-h-[420px] py-3 leading-6"
                    value={draft.content}
                    onChange={(event) => updateDraft('content', event.target.value)}
                  />
                ) : (
                  <MarkdownPreview>{draft.content}</MarkdownPreview>
                )}

                <div className="flex justify-end">
                  <Button variant="danger" icon={Trash2} onClick={() => setDeleteTarget(selectedNote)}>Delete Note</Button>
                </div>
              </div>
            ) : (
              <div className="grid h-full min-h-[480px] place-items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-8 text-center text-sm text-[var(--text-secondary)]">
                No note selected.
              </div>
            )}
          </section>
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Note"
        message="This note will be soft deleted and hidden from notes and project views."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageWrapper>
  );
}
