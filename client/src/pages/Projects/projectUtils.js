export const statusOptions = ['Planning', 'In Progress', 'Blocked', 'On Hold', 'Done', 'Cancelled'];
export const priorityOptions = ['Low', 'Medium', 'High', 'Critical'];
export const categoryOptions = ['Freelance', 'Personal', 'Open Source', 'Learning Project'];

export function statusVariant(status) {
  if (status === 'Blocked') return 'warning';
  if (status === 'Done') return 'positive';
  if (status === 'Cancelled' || status === 'On Hold') return 'neutral';
  return 'accent';
}

export function priorityVariant(priority) {
  if (priority === 'Critical') return 'negative';
  if (priority === 'High') return 'warning';
  if (priority === 'Low') return 'neutral';
  return 'accent';
}

export function deadlineInfo(deadline, status) {
  if (!deadline) return { label: 'No deadline', variant: 'neutral' };
  if (['Done', 'Cancelled'].includes(status)) return { label: deadline, variant: 'neutral' };
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(`${deadline}T00:00:00`);
  const days = Math.round((target - start) / 86400000);
  if (days < 0) return { label: 'Overdue', variant: 'negative' };
  if (days === 0) return { label: 'Today', variant: 'warning' };
  if (days === 1) return { label: 'Tomorrow', variant: 'warning' };
  return { label: `${days} days left`, variant: 'accent' };
}

export function minutesLabel(minutes) {
  const total = Number(minutes || 0);
  if (total < 60) return `${total} min`;
  const hours = total / 60;
  return `${hours.toFixed(hours >= 10 ? 0 : 1)} hr`;
}

export function projectActive(project) {
  return project && !['Done', 'Cancelled'].includes(project.status);
}
