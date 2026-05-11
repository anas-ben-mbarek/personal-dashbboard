import {
  Banknote,
  BarChart3,
  BotMessageSquare,
  BookOpen,
  Brain,
  CheckSquare,
  CircleDollarSign,
  Clock,
  ContactRound,
  FileText,
  Goal,
  GraduationCap,
  Home,
  Lightbulb,
  Menu,
  NotebookText,
  PiggyBank,
  ReceiptText,
  Sparkles,
  WalletCards,
  X
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';

const groups = [
  {
    label: 'Core',
    links: [
      { to: '/', label: 'Dashboard', icon: Home },
      { to: '/chatbot', label: 'AI Assistant', icon: BotMessageSquare }
    ]
  },
  {
    label: 'Finance',
    links: [
      { to: '/finance', label: 'Overview', icon: CircleDollarSign },
      { to: '/finance/transactions', label: 'Transactions', icon: ReceiptText },
      { to: '/finance/accounts', label: 'Accounts', icon: WalletCards },
      { to: '/finance/savings', label: 'Savings', icon: PiggyBank },
      { to: '/finance/reports', label: 'Reports', icon: BarChart3 }
    ]
  },
  {
    label: 'Systems',
    links: [
      { to: '/pomodoro', label: 'Pomodoro', icon: Clock },
      { to: '/projects', label: 'Projects', icon: Banknote },
      { to: '/clients', label: 'Clients', icon: ContactRound },
      { to: '/todos', label: 'Todos', icon: CheckSquare },
      { to: '/learning', label: 'Learning', icon: GraduationCap },
      { to: '/skills', label: 'Skills', icon: Brain },
      { to: '/notes', label: 'Notes', icon: NotebookText },
      { to: '/ideas', label: 'Ideas', icon: Lightbulb },
      { to: '/review', label: 'Review', icon: FileText },
      { to: '/goals', label: 'Goals', icon: Goal }
    ]
  }
];

export function Sidebar() {
  const [expanded, setExpanded] = useState(false);

  return (
    <aside className={`sidebar sticky top-0 h-screen border-r border-[var(--border)] px-5 py-8 backdrop-blur-xl ${expanded ? 'sidebar-expanded' : ''}`}>
      <div className="mb-10 flex h-12 items-center gap-3">
        <div className="brand-mark grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-secondary)]">
          <Sparkles size={21} />
        </div>
        <div className="sidebar-label">
          <div className="font-display text-sm font-semibold">Personal Dashboard</div>
          <div className="text-xs text-[var(--text-muted)]">Control center</div>
        </div>
        <button
          className="sidebar-toggle ml-auto grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
          onClick={() => setExpanded((current) => !current)}
          aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          {expanded ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      <nav className="grid gap-3">
        {groups.map((group) => (
          <div key={group.label} className="grid gap-1">
            <div className="sidebar-label px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              {group.label}
            </div>
            <div className="grid gap-1">
              {group.links.map((link) => {
                const Icon = link.icon;
                return (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.to === '/finance' || link.to === '/'}
                    onClick={() => setExpanded(false)}
                    className={({ isActive }) =>
                      `nav-link flex min-h-12 items-center gap-3 rounded-full text-sm font-bold transition ${
                        isActive
                          ? 'nav-link-active'
                          : ''
                      }`
                    }
                  >
                    <span className="nav-icon">
                      <Icon size={18} />
                    </span>
                    <span className="sidebar-label">{link.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
