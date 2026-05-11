import { useState } from 'react';
import { BrainCircuit, Eraser, LockKeyhole, ShieldCheck } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ChatPanel } from '../../components/chat/ChatPanel';

export default function Chatbot() {
  const [chatKey, setChatKey] = useState(0);

  return (
    <PageWrapper
      title="AI Assistant"
      subtitle="Secure dashboard copilot powered by server-side OpenRouter calls."
      action={<Button variant="secondary" icon={Eraser} onClick={() => setChatKey((current) => current + 1)}>Clear session</Button>}
    >
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Card className="min-h-[680px] overflow-hidden p-0">
          <ChatPanel key={chatKey} className="min-h-[680px]" />
        </Card>

        <aside className="grid content-start gap-4">
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-[var(--radius-sm)] border border-[var(--positive-border)] bg-[var(--positive-muted)] text-[var(--positive)]">
                <ShieldCheck size={18} />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold">Security posture</h2>
                <p className="text-sm text-[var(--text-secondary)]">Key stays on the server.</p>
              </div>
            </div>
            <div className="grid gap-3 text-sm text-[var(--text-secondary)]">
              <div className="flex gap-2">
                <LockKeyhole size={16} className="mt-0.5 shrink-0 text-[var(--accent-soft)]" />
                <span>No API key is sent to the browser.</span>
              </div>
              <div className="flex gap-2">
                <BrainCircuit size={16} className="mt-0.5 shrink-0 text-[var(--accent-soft)]" />
                <span>The assistant receives compact dashboard context, not raw database dumps.</span>
              </div>
              <div className="flex gap-2">
                <Eraser size={16} className="mt-0.5 shrink-0 text-[var(--accent-soft)]" />
                <span>Messages are not saved to SQLite.</span>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="section-kicker">Context included</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {['Projects', 'Clients', 'Todos', 'Finance', 'Notes', 'Goals', 'Learning', 'Skills', 'Ideas'].map((item) => (
                <Badge key={item}>{item}</Badge>
              ))}
            </div>
          </Card>
        </aside>
      </div>
    </PageWrapper>
  );
}
