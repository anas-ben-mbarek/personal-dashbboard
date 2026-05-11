import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

export default function NotFound() {
  return (
    <PageWrapper title="Page Not Found" subtitle="This route does not exist in the CRM.">
      <Card className="p-8">
        <div className="max-w-xl">
          <div className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">404</div>
          <h2 className="mt-3 text-2xl font-semibold">Nothing is registered here.</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
            Use the sidebar or return to the dashboard.
          </p>
          <Link className="mt-6 inline-flex" to="/">
            <Button icon={Home}>Dashboard</Button>
          </Link>
        </div>
      </Card>
    </PageWrapper>
  );
}
