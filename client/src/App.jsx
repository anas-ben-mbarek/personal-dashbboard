import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Sidebar } from './components/layout/Sidebar';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const FinanceDashboard = lazy(() => import('./pages/Finance/FinanceDashboard'));
const Transactions = lazy(() => import('./pages/Finance/Transactions'));
const BankAccounts = lazy(() => import('./pages/Finance/BankAccounts'));
const SavingsGoals = lazy(() => import('./pages/Finance/SavingsGoals'));
const MonthlyReports = lazy(() => import('./pages/Finance/MonthlyReports'));
const Pomodoro = lazy(() => import('./pages/Pomodoro'));
const ProjectDashboard = lazy(() => import('./pages/Projects/ProjectDashboard'));
const AllProjects = lazy(() => import('./pages/Projects/AllProjects'));
const ProjectDetail = lazy(() => import('./pages/Projects/ProjectDetail'));
const Clients = lazy(() => import('./pages/Clients'));
const Chatbot = lazy(() => import('./pages/Chatbot'));
const Todos = lazy(() => import('./pages/Todos'));
const Learning = lazy(() => import('./pages/Learning'));
const Skills = lazy(() => import('./pages/Skills'));
const Notes = lazy(() => import('./pages/Notes'));
const Ideas = lazy(() => import('./pages/Ideas'));
const WeeklyReview = lazy(() => import('./pages/WeeklyReview'));
const GoalsDashboard = lazy(() => import('./pages/Goals/GoalsDashboard'));
const AllGoals = lazy(() => import('./pages/Goals/AllGoals'));
const NotFound = lazy(() => import('./pages/NotFound'));

export default function App() {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="content-shell">
        <Suspense
          fallback={
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)] p-6">
              <div className="skeleton h-20 rounded-[var(--radius-sm)]" />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/finance" element={<FinanceDashboard />} />
            <Route path="/finance/transactions" element={<Transactions />} />
            <Route path="/finance/accounts" element={<BankAccounts />} />
            <Route path="/finance/savings" element={<SavingsGoals />} />
            <Route path="/finance/reports" element={<MonthlyReports />} />
            <Route path="/pomodoro" element={<Pomodoro />} />
            <Route path="/projects" element={<ProjectDashboard />} />
            <Route path="/projects/all" element={<AllProjects />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/chatbot" element={<Chatbot />} />
            <Route path="/todos" element={<Todos />} />
            <Route path="/learning" element={<Learning />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/notes" element={<Notes />} />
            <Route path="/ideas" element={<Ideas />} />
            <Route path="/review" element={<WeeklyReview />} />
            <Route path="/goals" element={<GoalsDashboard />} />
            <Route path="/goals/all" element={<AllGoals />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </div>
    </div>
  );
}
