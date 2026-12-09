import { api } from '../api.js';
import { PRIORITIES, PROJECT_STATUSES, STAGES, asOptions, userOptions } from '../constants.js';
import { due, formDialog, h, mount, progress, status } from '../ui.js';

// Filters survive moving between pages during a visit.
const filters = { q: '', completed: false };

export function projectFields(users) {
  return [
    { name: 'code', label: 'Project code', required: true, max: 30, placeholder: 'e.g. PSP01' },
    { name: 'name', label: 'Project name', required: true, max: 150 },
    { name: 'lead_id', label: 'Project lead', type: 'select', options: userOptions(users, 'No lead') },
    { name: 'deadline', label: 'Deadline', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', options: asOptions(PROJECT_STATUSES) },
    { name: 'stage', label: 'Stage', type: 'select', options: asOptions(STAGES, 'Not set') },
    { name: 'client', label: 'Client', max: 150 },
    { name: 'priority', label: 'Priority', type: 'select', options: asOptions(PRIORITIES) },
    { name: 'start_date', label: 'Start date', type: 'date' },
    { name: 'description', label: 'Description', type: 'textarea', max: 2000, full: true },
  ];
}

export function projectPayload(v) {
  return { ...v, lead_id: v.lead_id || null, stage: v.stage || null };
}

export async function renderProjects(main, app) {
  const params = new URLSearchParams();
  if (!filters.completed) params.set('status', 'active');
  if (filters.q) params.set('q', filters.q);
  const rows = await api.get(`/projects?${params}`);
  const today = app.today;
  const refresh = () => renderProjects(main, app);

  const newProject = () => formDialog({
    title: 'New project',
    fields: projectFields(app.users),
    values: { status: 'Not started', priority: 'Medium', lead_id: app.me.id },
    submitLabel: 'Create project',
    onSubmit: (v) => api.post('/projects', projectPayload(v)),
  }).then((r) => r && app.go(`#/projects/${r.id}`));

  const search = h('input', { type: 'search', placeholder: 'Search projects', value: filters.q, 'aria-label': 'Search projects' });
  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      filters.q = search.value.trim();
      await refresh();
      const again = main.querySelector('input[type="search"]');
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    }, 250);
  });
  const completed = h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: filters.completed, onchange: (e) => { filters.completed = e.target.checked; refresh(); } }), 'Show completed');

  const row = (p) => h('li', {}, h('a', { class: 'row', href: `#/projects/${p.id}` },
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title' }, p.name),
      h('div', { class: 'row-sub' }, h('span', { class: 'tag' }, p.code), p.lead_name ? ` · ${p.lead_name}` : '')),
    h('div', { class: 'row-side' },
      status(p.status),
      due(p.deadline, today, p.status === 'Completed'),
      p.parts_total ? progress(p.parts_done, p.parts_total) : null,
      h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'))));

  const late = rows.filter((p) => p.status !== 'Completed' && p.deadline && p.deadline < today).length;
  const sub = `${rows.length} ${filters.completed ? '' : 'active '}${rows.length === 1 ? 'project' : 'projects'}${late ? ` · ${late} past deadline` : ''}`;

  mount(main,
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'Projects'), h('p', { class: 'sub' }, sub)),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: newProject }, 'New project')),
    h('div', { class: 'toolbar' }, search, completed),
    rows.length
      ? h('ul', { class: 'rows panel' }, rows.map(row))
      : h('p', { class: 'empty panel' }, filters.q ? 'No projects match your search.' : 'No projects yet. Create the first one.'));
}
