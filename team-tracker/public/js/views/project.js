import { api } from '../api.js';
import { ASSIGNMENT_STATUSES, REVISION_STATUSES, asOptions, userOptions } from '../constants.js';
import { due, fmtDate, fmtDateTime, fmtShort, formDialog, h, mount, status, toast } from '../ui.js';
import { projectFields, projectPayload } from './projects.js';

// The open tab per project, kept while moving around during a visit.
const openTab = new Map();

export async function renderProject(main, app, id) {
  const p = await api.get(`/projects/${id}`);
  const today = app.today;
  const users = app.users;
  const refresh = () => renderProject(main, app, id);
  const act = async (fn, message) => {
    try {
      await fn();
      if (message) toast(message);
      await refresh();
    } catch (err) {
      toast(err.message, true);
    }
  };
  const done = p.assignments.filter((a) => a.status === 'Done').length;
  const canDelete = app.isAdmin() || p.lead_id === app.me.id;
  const tab = openTab.get(id) || 'parts';

  const inlineStatus = (value, options, label, onChange) => h('select', { class: 'inline', 'aria-label': label, onchange: (e) => onChange(e.target.value) },
    options.map((s) => h('option', { value: s, selected: s === value }, s)));

  // ---------------------------------------------------------------- parts
  const partFields = [
    { name: 'user_id', label: 'Person', type: 'select', required: true, options: userOptions(users) },
    { name: 'part', label: 'Part of the work', required: true, max: 200, placeholder: 'e.g. Intake gate design' },
    { name: 'due_date', label: 'Due date', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', options: asOptions(ASSIGNMENT_STATUSES) },
    { name: 'notes', label: 'Notes', type: 'textarea', max: 1000, full: true },
  ];
  const editPart = (a) => formDialog({
    title: a ? 'Part' : 'Assign a part',
    fields: partFields,
    values: a || { user_id: app.me.id, status: 'Not started' },
    onSubmit: (v) => (a ? api.patch(`/assignments/${a.id}`, v) : api.post(`/projects/${id}/assignments`, v)),
    remove: a ? { label: 'Remove part', confirm: 'Click again to remove', onClick: () => api.del(`/assignments/${a.id}`) } : null,
  }).then((r) => r && refresh());

  const partRow = (a) => h('li', {}, h('div', { class: 'row' },
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title' }, a.part),
      h('div', { class: 'row-sub' }, h('a', { href: `#/people/${a.user_id}` }, a.user_name), a.notes ? ` · ${a.notes}` : '')),
    h('div', { class: 'row-side' },
      due(a.due_date, today, a.status === 'Done'),
      inlineStatus(a.status, ASSIGNMENT_STATUSES, `Status of ${a.part}`, (s) => act(() => api.patch(`/assignments/${a.id}`, { status: s }))),
      h('button', { type: 'button', class: 'icon-btn', title: 'Edit or remove', 'aria-label': `Edit ${a.part}`, onclick: () => editPart(a) }, '⋯'))));

  // ---------------------------------------------------------------- revisions
  const revFields = [
    { name: 'rev', label: 'Revision', required: true, max: 20, placeholder: 'e.g. R0' },
    { name: 'status', label: 'Status', type: 'select', options: asOptions(REVISION_STATUSES) },
    { name: 'description', label: 'What was submitted or changed', max: 300, full: true },
    { name: 'submitted_on', label: 'Submitted on', type: 'date' },
    { name: 'returned_on', label: 'Returned on', type: 'date' },
    { name: 'submitted_by', label: 'Submitted by', type: 'select', options: userOptions(users, 'Not set') },
    { name: 'remarks', label: 'Remarks or client comments', type: 'textarea', max: 1000, full: true },
  ];
  const nextRev = () => {
    const last = p.revisions[0]?.rev;
    const m = last && last.match(/^(.*?)(\d+)$/);
    return m ? `${m[1]}${Number(m[2]) + 1}` : last ? '' : 'R0';
  };
  const editRev = (v) => formDialog({
    title: v ? `Revision ${v.rev}` : 'Add revision',
    fields: revFields,
    values: v || { rev: nextRev(), status: 'In preparation' },
    onSubmit: (vals) => {
      const body = { ...vals, submitted_by: vals.submitted_by || null };
      return v ? api.patch(`/revisions/${v.id}`, body) : api.post(`/projects/${id}/revisions`, body);
    },
    remove: v ? { label: 'Delete revision', confirm: 'Click again to delete', onClick: () => api.del(`/revisions/${v.id}`) } : null,
  }).then((r) => r && refresh());

  const revRow = (v) => {
    const dates = [v.submitted_on && `submitted ${fmtShort(v.submitted_on)}`, v.returned_on && `returned ${fmtShort(v.returned_on)}`].filter(Boolean).join(', ');
    return h('li', {}, h('div', { class: 'row' },
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title' }, h('span', { class: 'mono' }, v.rev), v.description ? ` · ${v.description}` : ''),
        dates || v.remarks ? h('div', { class: 'row-sub' }, [dates, v.remarks].filter(Boolean).join(' · ')) : null),
      h('div', { class: 'row-side' },
        inlineStatus(v.status, REVISION_STATUSES, `Status of ${v.rev}`, (s) => act(() => api.patch(`/revisions/${v.id}`, { status: s }))),
        h('button', { type: 'button', class: 'icon-btn', title: 'Edit or delete', 'aria-label': `Edit revision ${v.rev}`, onclick: () => editRev(v) }, '⋯'))));
  };

  // ---------------------------------------------------------------- tab panels
  const panels = {
    parts: () => h('div', { class: 'stack-sm' },
      p.assignments.length ? h('ul', { class: 'rows panel' }, p.assignments.map(partRow)) : h('p', { class: 'empty panel' }, 'Nobody is assigned yet.'),
      h('div', {}, h('button', { type: 'button', class: 'btn', onclick: () => editPart(null) }, '+ Assign a part'))),
    revisions: () => h('div', { class: 'stack-sm' },
      p.revisions.length ? h('ul', { class: 'rows panel' }, p.revisions.map(revRow)) : h('p', { class: 'empty panel' }, 'No revisions yet.'),
      h('div', {}, h('button', { type: 'button', class: 'btn', onclick: () => editRev(null) }, '+ Add revision'))),
    details: () => h('div', { class: 'panel panel-pad' },
      h('dl', { class: 'facts' },
        fact('Client', p.client), fact('Stage', p.stage), fact('Priority', p.priority),
        fact('Start date', fmtDate(p.start_date)), fact('Deadline', fmtDate(p.deadline)), fact('Created by', p.created_by_name)),
      p.description ? h('p', { class: 'description' }, p.description) : null,
      h('div', { class: 'toolbar' },
        h('button', { type: 'button', class: 'btn', onclick: editProject }, 'Edit details'),
        canDelete ? h('button', { type: 'button', class: 'btn-link danger', onclick: deleteProject }, 'Delete project') : null)),
    history: () => (p.activity.length
      ? h('ul', { class: 'history panel panel-pad' }, p.activity.map((a) => h('li', {},
        h('time', { datetime: a.created_at }, fmtDateTime(a.created_at)),
        h('span', {}, h('strong', {}, a.user_name || 'Someone'), ' ', a.action))))
      : h('p', { class: 'empty panel' }, 'No changes yet.')),
  };

  function fact(label, value) {
    return h('div', {}, h('dt', {}, label), h('dd', {}, value || h('span', { class: 'faint' }, '—')));
  }

  function editProject() {
    formDialog({
      title: `Edit ${p.code}`,
      fields: projectFields(users),
      values: p,
      onSubmit: (v) => api.patch(`/projects/${id}`, projectPayload(v)),
    }).then((ok) => ok && refresh());
  }

  async function deleteProject() {
    const ok = await formDialog({
      title: `Delete ${p.code}?`,
      intro: 'This removes the project with its parts, revisions and history. Daily tasks linked to it stay, without the link.',
      fields: [], submitLabel: 'Delete project', danger: true, onSubmit: () => api.del(`/projects/${id}`),
    });
    if (ok) { toast(`${p.code} deleted`); app.go('#/projects'); }
  }

  const tabs = [
    ['parts', 'People & parts', p.assignments.length],
    ['revisions', 'Revisions', p.revisions.length],
    ['details', 'Details'],
    ['history', 'History'],
  ];
  const tabBar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Project sections' }, tabs.map(([key, label, n]) => h('button', {
    type: 'button', class: 'tab', role: 'tab', 'aria-selected': key === tab ? 'true' : 'false',
    onclick: () => { openTab.set(id, key); refresh(); },
  }, label, n !== undefined ? h('span', { class: 'count' }, String(n)) : null)));

  const latest = p.revisions[0];
  const summary = [
    p.lead_name ? `Lead: ${p.lead_name}` : null,
    p.assignments.length ? `${done} of ${p.assignments.length} parts done` : null,
    latest ? `Latest: ${latest.rev} (${latest.status.toLowerCase()})` : null,
  ].filter(Boolean).join(' · ');

  mount(main,
    h('a', { class: 'back', href: '#/projects' }, '‹ Projects'),
    h('div', { class: 'head' },
      h('div', {},
        h('h1', {}, p.name),
        h('p', { class: 'sub' }, h('span', { class: 'tag' }, p.code), ' · ', status(p.status), p.deadline ? [' · ', due(p.deadline, today, p.status === 'Completed')] : null)),
      h('button', { type: 'button', class: 'btn', onclick: editProject }, 'Edit')),
    summary ? h('p', { class: 'muted small' }, summary) : null,
    tabBar,
    panels[tab]());
}
