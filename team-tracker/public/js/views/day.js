import { api } from '../api.js';
import { addDays, dateNav, fmtDay, formDialog, h, mount, toast } from '../ui.js';

// ISO weekday: 1 = Monday ... 7 = Sunday
const weekday = (s) => new Date(`${s}T00:00:00Z`).getUTCDay() || 7;

export function nextWorkday(s, workDays) {
  let d = addDays(s, 1);
  for (let i = 0; i < 7 && !workDays.includes(weekday(d)); i++) d = addDays(d, 1);
  return d;
}

const ORDER = { open: 0, done: 1, carried: 2 };
export const sortTasks = (tasks) => [...tasks].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.id - b.id);

// One line under a task: its project and, if it keeps moving, how often.
export function taskSub(t) {
  const bits = [];
  if (t.project_code) bits.push(h('a', { class: 'tag', href: `#/projects/${t.project_id}`, title: t.project_name }, t.project_code));
  if (t.status === 'carried') bits.push('moved to the next day');
  else if (t.carry_count) bits.push(`moved ${t.carry_count === 1 ? 'once' : `${t.carry_count} times`}`);
  if (!bits.length) return null;
  return h('div', { class: 'row-sub' }, bits.flatMap((b, i) => (i ? [' · ', b] : [b])));
}

export function doneSummary(c) {
  const planned = c.total - c.carried;
  if (!c.total) return 'Nothing planned yet';
  return `${c.done} of ${planned} done${c.carried ? `, ${c.carried} moved on` : ''}`;
}

export async function renderDay(main, app, dateParam) {
  const today = app.today;
  const date = dateParam || today;
  const [day, unfinished, projects] = await Promise.all([
    api.get(`/tasks?date=${date}`),
    date === today ? api.get('/tasks/unfinished') : Promise.resolve([]),
    api.get('/projects?status=active'),
  ]);
  const projectOptions = [['', 'No project'], ...projects.map((p) => [p.id, `${p.code} · ${p.name}`])];
  const refresh = () => renderDay(main, app, dateParam);
  const act = async (fn, message) => {
    try {
      const r = await fn();
      if (message) toast(typeof message === 'function' ? message(r) : message);
      await refresh();
    } catch (err) {
      toast(err.message, true);
    }
  };
  const carryTo = date < today ? today : nextWorkday(date, app.session.workDays);
  const canAdd = date >= today;
  const c = day.counts;

  // ---------------------------------------------------------------- add a task
  let addForm = null;
  if (canAdd) {
    const title = h('input', { type: 'text', name: 'title', maxlength: 300, required: true, placeholder: date === today ? 'Add a task for today' : `Add a task for ${fmtDay(date)}`, 'aria-label': 'Task' });
    const project = h('select', { name: 'project_id', 'aria-label': 'Project' }, projectOptions.map(([v, l]) => h('option', { value: v }, l)));
    const projectBox = h('div', { class: 'add-extra', hidden: true }, project);
    const toggle = h('button', {
      type: 'button', class: 'btn-link small',
      onclick: () => { projectBox.hidden = !projectBox.hidden; toggle.hidden = true; project.focus(); },
    }, '+ Link to a project');
    addForm = h('form', { class: 'panel-pad' },
      h('div', { class: 'add-task' }, title, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Add')),
      projects.length ? h('div', {}, toggle, projectBox) : null);
    addForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!title.value.trim()) return;
      try {
        await api.post('/tasks', { title: title.value, project_id: project.value || null, date });
        await refresh();
        main.querySelector('input[name="title"]')?.focus();
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  // ---------------------------------------------------------------- one task
  const editTask = (t) => formDialog({
    title: 'Task',
    fields: [
      { name: 'title', label: 'Task', required: true, max: 300, full: true },
      { name: 'project_id', label: 'Project', type: 'select', options: projectOptions, full: true },
    ],
    values: { title: t.title, project_id: t.project_id ?? '' },
    onSubmit: (v) => api.patch(`/tasks/${t.id}`, { title: v.title, project_id: v.project_id || null }),
    remove: { label: 'Delete task', confirm: 'Click again to delete', onClick: () => api.del(`/tasks/${t.id}`) },
  }).then((r) => r && refresh());

  const row = (t) => {
    const carried = t.status === 'carried';
    return h('li', {}, h('div', { class: `row task is-${t.status}` },
      carried
        ? h('span', { class: 'state faint', title: 'Moved to the next day', 'aria-label': 'Moved to the next day' }, '→')
        : h('input', {
          type: 'checkbox', checked: t.status === 'done', 'aria-label': `Done: ${t.title}`,
          onchange: (e) => act(() => api.patch(`/tasks/${t.id}`, { status: e.target.checked ? 'done' : 'open' })),
        }),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, t.title), taskSub(t)),
      carried ? null : h('div', { class: 'row-side' },
        t.status === 'open' ? h('button', {
          type: 'button', class: 'icon-btn', title: `Move to ${fmtDay(carryTo)}`, 'aria-label': `Move "${t.title}" to ${fmtDay(carryTo)}`,
          onclick: () => act(() => api.post(`/tasks/${t.id}/carry`), (r) => `Moved to ${fmtDay(r.to)}`),
        }, '→') : null,
        h('button', { type: 'button', class: 'icon-btn', title: 'Edit or delete', 'aria-label': `Edit "${t.title}"`, onclick: () => editTask(t) }, '⋯'))));
  };

  // ---------------------------------------------------------------- end of day
  let foot = null;
  if (c.open && date <= today) {
    const label = date === today ? 'Close the day' : 'Move open tasks to today';
    foot = h('div', { class: 'day-foot' },
      h('span', { class: 'small faint' }, `${c.open} open ${c.open === 1 ? 'task moves' : 'tasks move'} to ${date === today ? fmtDay(carryTo) : 'today'}`),
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => act(() => api.post('/tasks/close-day', { date }), (r) => `Done for the day. ${r.carried} moved to ${fmtDay(r.to)}.`),
      }, label));
  }

  mount(main,
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'My day'), h('p', { class: 'sub' }, `${date === today ? '' : `${fmtDay(date)} · `}${doneSummary(c)}`)),
      dateNav('#/day', date, today)),

    unfinished.length ? h('div', { class: 'note' },
      h('span', {}, `${unfinished.length} ${unfinished.length === 1 ? 'task' : 'tasks'} left open on an earlier day.`),
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => act(() => api.post('/tasks/rollover'), (r) => `${r.carried} brought to today.`),
      }, 'Bring to today')) : null,

    h('div', { class: 'panel' },
      addForm,
      day.tasks.length
        ? h('ul', { class: `rows${addForm ? ' with-top' : ''}` }, sortTasks(day.tasks).map(row))
        : (addForm ? null : h('p', { class: 'empty' }, 'No tasks on this day.'))),

    foot);

  if (addForm && !unfinished.length) addForm.elements.title.focus({ preventScroll: true });
}
