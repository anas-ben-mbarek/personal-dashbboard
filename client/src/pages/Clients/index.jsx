import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Archive, BriefcaseBusiness, ExternalLink, Mail, Phone, Plus, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { api } from '../../lib/api';
import { currency } from '../../lib/formatters';
import { normalizeExternalUrl, safeExternalUrl } from '../../lib/safeUrl';

const statusOptions = ['Lead', 'Active', 'Paused'];

const initialForm = {
  name: '',
  company: '',
  email: '',
  phone: '',
  website: '',
  status: 'Active',
  notes: ''
};

function statusVariant(status) {
  if (status === 'Active') return 'positive';
  if (status === 'Paused') return 'warning';
  return 'accent';
}

function ClientModal({ open, client, onClose, onSubmit }) {
  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    if (!open) return;
    setForm(client ? {
      name: client.name || '',
      company: client.company || '',
      email: client.email || '',
      phone: client.phone || '',
      website: client.website || '',
      status: client.status === 'Archived' ? 'Paused' : client.status || 'Active',
      notes: client.notes || ''
    } : initialForm);
  }, [client, open]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Client name is required');
      return;
    }
    const website = normalizeExternalUrl(form.website);
    if (form.website.trim() && !website) {
      toast.error('Website must be a valid http or https URL');
      return;
    }

    try {
      await onSubmit({
        ...form,
        name: form.name.trim(),
        website
      });
      toast.success(client ? 'Client updated' : 'Client registered');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title={client ? 'Edit Client' : 'Register Client'} onClose={onClose} width="max-w-3xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Client name</label>
            <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} />
          </div>
          <div className="field">
            <label>Company</label>
            <input className="input" value={form.company} onChange={(event) => update('company', event.target.value)} />
          </div>
          <div className="field">
            <label>Email</label>
            <input className="input" type="email" value={form.email} onChange={(event) => update('email', event.target.value)} />
          </div>
          <div className="field">
            <label>Phone</label>
            <input className="input" value={form.phone} onChange={(event) => update('phone', event.target.value)} />
          </div>
          <div className="field">
            <label>Website</label>
            <input className="input" value={form.website} onChange={(event) => update('website', event.target.value)} />
          </div>
          <div className="field">
            <label>Status</label>
            <select className="input" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Notes</label>
          <textarea className="input min-h-28 py-3" value={form.notes} onChange={(event) => update('notes', event.target.value)} />
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">{client ? 'Save Client' : 'Register Client'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function ClientCard({ client, onEdit, onArchive }) {
  const projectRevenue = (client.projects || []).reduce((sum, project) => sum + Number(project.revenue || 0), 0);
  const website = safeExternalUrl(client.website);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="metric-icon h-10 w-10"><UserRound size={17} /></span>
            <div>
              <h2 className="font-display text-lg font-semibold">{client.name}</h2>
              {client.company ? <p className="text-sm text-[var(--text-secondary)]">{client.company}</p> : null}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge variant={statusVariant(client.status)}>{client.status}</Badge>
            <Badge>{client.active_project_count || 0} active projects</Badge>
            {projectRevenue ? <Badge variant="positive">{currency(projectRevenue)}</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => onEdit(client)}>Edit</Button>
          <Button variant="ghost" icon={Archive} aria-label={`Archive ${client.name}`} onClick={() => onArchive(client)} />
        </div>
      </div>

      <div className="mt-5 grid gap-2 text-sm text-[var(--text-secondary)]">
        {client.email ? (
          <a className="inline-flex items-center gap-2 hover:text-[var(--text-primary)]" href={`mailto:${client.email}`}>
            <Mail size={15} /> {client.email}
          </a>
        ) : null}
        {client.phone ? (
          <a className="inline-flex items-center gap-2 hover:text-[var(--text-primary)]" href={`tel:${client.phone}`}>
            <Phone size={15} /> {client.phone}
          </a>
        ) : null}
        {website ? (
          <a className="inline-flex items-center gap-2 hover:text-[var(--text-primary)]" href={website} target="_blank" rel="noreferrer">
            <ExternalLink size={15} /> Website
          </a>
        ) : null}
        {!client.email && !client.phone && !website ? <span>No contact details yet.</span> : null}
      </div>

      <div className="mt-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <BriefcaseBusiness size={16} className="text-[var(--accent-soft)]" />
          Linked projects
        </div>
        <div className="grid gap-2">
          {(client.projects || []).slice(0, 4).map((project) => (
            <Link key={project.id} to={`/projects/${project.id}`} className="premium-list-item flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{project.name}</div>
                <div className="mt-1 text-xs text-[var(--text-muted)]">{project.status} - {project.category}</div>
              </div>
              {project.revenue ? <span className="mono-number text-sm text-[var(--positive)]">{currency(project.revenue)}</span> : null}
            </Link>
          ))}
          {!client.projects?.length ? (
            <div className="empty-state p-3 text-sm">No projects linked yet. Choose this client from a project.</div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

export default function Clients() {
  const [clients, setClients] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);

  async function loadClients() {
    const rows = await api.clients.list();
    const hydrated = await Promise.all(rows.map((client) => api.clients.get(client.id)));
    setClients(hydrated);
  }

  useEffect(() => {
    loadClients().catch((error) => toast.error(error.message));
  }, []);

  const totals = useMemo(() => ({
    active: clients.filter((client) => client.status === 'Active').length,
    projects: clients.reduce((sum, client) => sum + Number(client.project_count || 0), 0),
    revenue: clients.reduce(
      (sum, client) => sum + (client.projects || []).reduce((projectSum, project) => projectSum + Number(project.revenue || 0), 0),
      0
    )
  }), [clients]);

  async function submitClient(body) {
    if (editingClient) await api.clients.update(editingClient.id, body);
    else await api.clients.create(body);
    await loadClients();
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    try {
      await api.clients.archive(archiveTarget.id);
      toast.success('Client archived');
      setArchiveTarget(null);
      await loadClients();
    } catch (error) {
      toast.error(error.message);
    }
  }

  function openCreate() {
    setEditingClient(null);
    setModalOpen(true);
  }

  function openEdit(client) {
    setEditingClient(client);
    setModalOpen(true);
  }

  return (
    <PageWrapper
      title="Clients"
      subtitle="Register clients and connect them to projects."
      action={<Button icon={Plus} onClick={openCreate}>Register Client</Button>}
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <div className="section-kicker">Active clients</div>
          <div className="mono-number mt-3 text-3xl font-semibold">{totals.active}</div>
        </Card>
        <Card className="p-5">
          <div className="section-kicker">Linked projects</div>
          <div className="mono-number mt-3 text-3xl font-semibold">{totals.projects}</div>
        </Card>
        <Card className="p-5">
          <div className="section-kicker">Client revenue</div>
          <div className="mono-number mt-3 text-3xl font-semibold">{currency(totals.revenue)}</div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {clients.map((client) => (
          <ClientCard key={client.id} client={client} onEdit={openEdit} onArchive={setArchiveTarget} />
        ))}
      </div>
      {!clients.length ? (
        <Card className="p-8 text-center text-sm text-[var(--text-secondary)]">
          No clients registered yet. Add your first client to link projects.
        </Card>
      ) : null}

      <ClientModal
        open={modalOpen}
        client={editingClient}
        onClose={() => setModalOpen(false)}
        onSubmit={submitClient}
      />
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Client"
        message="This client will be archived and unlinked from active projects. Projects will stay in place."
        confirmLabel="Archive"
        onConfirm={confirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </PageWrapper>
  );
}
