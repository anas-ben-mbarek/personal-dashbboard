import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Lightbulb,
  Send,
  Sparkles,
  Target,
  UserRound,
  XCircle
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { api } from '../../lib/api';

const WELCOME_MESSAGE = {
  role: 'assistant',
  content:
    'Ask me about your dashboard, clients, projects, todos, finances, notes, learning, ideas, or goals. I can prepare actions for your approval, and I do not store this conversation after refresh.'
};

function messageId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const ACTION_META = {
  'todo.create': { icon: ClipboardCheck, title: 'Todo' },
  'note.create': { icon: FileText, title: 'Note' },
  'idea.create': { icon: Lightbulb, title: 'Idea' },
  'project.create': { icon: FolderKanban, title: 'Project' },
  'settings.focus_statement.update': { icon: Target, title: 'Focus' }
};

function payloadRows(action) {
  const payload = action.payload || {};
  const rows = [];
  const add = (label, value) => {
    if (value === undefined || value === null || value === '') return;
    rows.push({ label, value: Array.isArray(value) ? value.join(', ') : String(value) });
  };

  add('Title', payload.title || payload.name);
  add('Value', payload.value);
  add('Priority', payload.priority);
  add('Category', payload.category);
  add('Status', payload.status);
  add('Date', payload.date || payload.deadline);
  add('Estimate', payload.time_estimate ? `${payload.time_estimate} min` : null);
  add('Client', payload.client_name);
  add('Tags', payload.tags);
  add('Details', payload.description || payload.content || payload.notes);

  return rows.slice(0, 6).map((row) => ({
    ...row,
    value: row.value.length > 160 ? `${row.value.slice(0, 160)}...` : row.value
  }));
}

async function runDashboardAction(action) {
  switch (action.type) {
    case 'todo.create': {
      const created = await api.todos.create(action.payload);
      return `Created todo: ${created.todo?.title || action.payload.title}`;
    }
    case 'note.create': {
      const created = await api.notes.create(action.payload);
      return `Created note: ${created.title}`;
    }
    case 'idea.create': {
      const created = await api.ideas.create(action.payload);
      return `Created idea: ${created.title}`;
    }
    case 'project.create': {
      const created = await api.projects.create(action.payload);
      return `Created project: ${created.name}`;
    }
    case 'settings.focus_statement.update': {
      const updated = await api.settings.updateFocusStatement(action.payload.value);
      return `Updated focus statement: ${updated.value}`;
    }
    default:
      throw new Error('Unsupported action');
  }
}

function ActionProposal({ action, compact, onRun, onDismiss }) {
  const meta = ACTION_META[action.type] || { icon: Sparkles, title: 'Action' };
  const Icon = meta.icon;
  const status = action.status || 'pending';
  const isRunning = status === 'running';
  const isDone = status === 'done';
  const isDismissed = status === 'dismissed';
  const rows = payloadRows(action);

  return (
    <div className={`mt-3 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-wash)] ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--bg-input)] text-[var(--accent-soft)]">
            <Icon size={17} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">{action.label}</h3>
              <Badge variant="accent">{meta.title}</Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Review before writing to the dashboard.</p>
          </div>
        </div>

        {isDone ? (
          <Badge variant="positive">Done</Badge>
        ) : isDismissed ? (
          <Badge>Dismissed</Badge>
        ) : status === 'error' ? (
          <Badge variant="negative">Failed</Badge>
        ) : null}
      </div>

      <div className="mt-3 grid gap-2 text-xs">
        {rows.map((row) => (
          <div key={row.label} className="grid gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-input)] p-2 sm:grid-cols-[92px_1fr]">
            <span className="font-bold text-[var(--text-muted)]">{row.label}</span>
            <span className="min-w-0 break-words text-[var(--text-secondary)]">{row.value}</span>
          </div>
        ))}
      </div>

      {action.error ? <p className="mt-3 text-xs text-[var(--negative)]">{action.error}</p> : null}
      {action.result ? <p className="mt-3 text-xs text-[var(--positive)]">{action.result}</p> : null}

      {!isDone && !isDismissed ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button icon={CheckCircle2} onClick={() => onRun(action)} disabled={isRunning}>
            {status === 'error' ? 'Retry' : 'Confirm'}
          </Button>
          <Button variant="secondary" icon={XCircle} onClick={() => onDismiss(action)} disabled={isRunning}>
            Dismiss
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function ChatMessage({ message, compact = false, onActionRun, onActionDismiss }) {
  const isUser = message.role === 'user';
  const Icon = isUser ? UserRound : Bot;

  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser ? (
        <div className={`${compact ? 'h-8 w-8' : 'h-10 w-10'} grid shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]`}>
          <Icon size={compact ? 16 : 18} />
        </div>
      ) : null}
      <div
        className={`${compact ? 'max-w-[18rem] p-3 text-xs leading-5' : 'max-w-3xl p-4 text-sm leading-6'} rounded-[var(--radius-md)] border shadow-[var(--shadow-card)] ${
          isUser
            ? 'border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--text-primary)]'
            : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
        }`}
      >
        {isUser ? (
          <div className="whitespace-pre-wrap">{message.content}</div>
        ) : (
          <>
            <div className="[&_a]:text-[var(--accent)] [&_code]:rounded [&_code]:bg-[var(--bg-base)] [&_code]:px-1 [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p:not(:last-child)]:mb-3 [&_strong]:text-[var(--text-primary)]">
              <ReactMarkdown>{message.content}</ReactMarkdown>
            </div>
            {message.actions?.length ? (
              <div>
                {message.actions.map((action) => (
                  <ActionProposal
                    key={action.id}
                    action={action}
                    compact={compact}
                    onRun={(nextAction) => onActionRun(message.id, nextAction)}
                    onDismiss={(nextAction) => onActionDismiss(message.id, nextAction)}
                  />
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
      {isUser ? (
        <div className={`${compact ? 'h-8 w-8' : 'h-10 w-10'} grid shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-input)] text-[var(--text-secondary)]`}>
          <Icon size={compact ? 16 : 18} />
        </div>
      ) : null}
    </div>
  );
}

export function ChatPanel({ compact = false, className = '', listClassName = '' }) {
  const [messages, setMessages] = useState([{ id: messageId(), localOnly: true, ...WELCOME_MESSAGE }]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [retryPayload, setRetryPayload] = useState(null);
  const [lastError, setLastError] = useState('');
  const listRef = useRef(null);

  const sendableMessages = useMemo(
    () => messages.filter((message) => !message.localOnly).map(({ role, content }) => ({ role, content })),
    [messages]
  );

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  async function sendMessages(nextMessages) {
    setLoading(true);
    setRetryPayload(null);
    setLastError('');
    try {
      const response = await api.chat.send(nextMessages.map(({ role, content }) => ({ role, content })));
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: 'assistant',
          content: response.message,
          actions: Array.isArray(response.actions) ? response.actions : []
        }
      ]);
    } catch (error) {
      setRetryPayload(nextMessages);
      setLastError(error.message);
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || loading) return;

    const userMessage = { id: messageId(), role: 'user', content };
    const nextMessages = [...sendableMessages, userMessage];
    setMessages((current) => [...current, userMessage]);
    setDraft('');
    await sendMessages(nextMessages);
  }

  function updateAction(messageIdValue, actionId, changes) {
    setMessages((current) =>
      current.map((message) => {
        if (message.id !== messageIdValue || !message.actions?.length) return message;
        return {
          ...message,
          actions: message.actions.map((action) =>
            action.id === actionId ? { ...action, ...changes } : action
          )
        };
      })
    );
  }

  async function confirmAction(messageIdValue, action) {
    updateAction(messageIdValue, action.id, { status: 'running', error: '', result: '' });
    try {
      const result = await runDashboardAction(action);
      updateAction(messageIdValue, action.id, { status: 'done', result });
      toast.success(result);
    } catch (error) {
      updateAction(messageIdValue, action.id, { status: 'error', error: error.message });
      toast.error(error.message);
    }
  }

  function dismissAction(messageIdValue, action) {
    updateAction(messageIdValue, action.id, { status: 'dismissed', error: '', result: '' });
  }

  return (
    <div className={`grid grid-rows-[1fr_auto] overflow-hidden ${className}`}>
      <div ref={listRef} className={`grid content-start gap-4 overflow-y-auto ${compact ? 'max-h-[420px] p-4' : 'max-h-[620px] p-5'} ${listClassName}`}>
        {messages.map((message) => (
          <ChatMessage
            key={message.id}
            message={message}
            compact={compact}
            onActionRun={confirmAction}
            onActionDismiss={dismissAction}
          />
        ))}
        {loading ? (
          <div className="flex gap-3">
            <div className={`${compact ? 'h-8 w-8' : 'h-10 w-10'} grid shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]`}>
              <Bot size={compact ? 16 : 18} />
            </div>
            <div className="w-full max-w-xl rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
              <div className="skeleton h-4 w-2/3 rounded-full" />
              <div className="skeleton mt-3 h-4 w-1/2 rounded-full" />
            </div>
          </div>
        ) : null}
      </div>

      <form className={`${compact ? 'p-3' : 'p-4'} border-t border-[var(--border)] bg-[var(--bg-surface)]`} onSubmit={submit}>
        {retryPayload ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--warning-border)] bg-[var(--warning-muted)] p-3 text-sm text-[var(--text-secondary)]">
            <span>{lastError || 'The last request failed. You can retry without retyping.'}</span>
            <Button variant="secondary" onClick={() => sendMessages(retryPayload)} disabled={loading}>
              Retry
            </Button>
          </div>
        ) : null}
        <div className={`grid gap-3 ${compact ? '' : 'md:grid-cols-[1fr_auto]'}`}>
          <textarea
            className={`input resize-none ${compact ? 'min-h-20 text-sm' : 'min-h-24'}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask about your dashboard..."
            maxLength={4000}
          />
          <Button type="submit" icon={Send} disabled={!draft.trim() || loading} className={compact ? 'w-full' : 'h-full min-h-24 px-6'}>
            Send
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <Badge variant="accent">No uploads</Badge>
          <span>Session-only chat.</span>
        </div>
      </form>
    </div>
  );
}
