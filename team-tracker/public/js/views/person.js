import { api } from '../api.js';
import { dateNav, due, fmtDay, h, initials, mount, status, weekdayShort } from '../ui.js';
import { doneSummary, sortTasks, taskSub } from './day.js';

const ICON = { done: ['✓', 'ok', 'Done'], carried: ['→', 'faint', 'Moved to the next day'], open: ['○', 'faint', 'Open'] };

export async function renderPerson(main, app, id, dateParam) {
  const today = app.today;
  const date = dateParam || today;
  const [person, day] = await Promise.all([api.get(`/people/${id}`), api.get(`/tasks?user=${id}&date=${date}`)]);
  const u = person.user;
  const isMe = u.id === app.me.id;
  const base = `#/people/${id}`;

  const taskRow = (t) => h('li', {}, h('div', { class: `row task is-${t.status}` },
    h('span', { class: `state ${ICON[t.status][1]}`, title: ICON[t.status][2], 'aria-label': ICON[t.status][2] }, ICON[t.status][0]),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, t.title), taskSub(t))));

  const partRow = (a) => h('li', {}, h('a', { class: 'row', href: `#/projects/${a.project_id}` },
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title' }, a.part),
      h('div', { class: 'row-sub' }, h('span', { class: 'tag' }, a.project_code), ' · ', a.project_name)),
    h('div', { class: 'row-side' }, status(a.status), due(a.due_date, today), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'))));

  mount(main,
    h('a', { class: 'back', href: `#/team${date === today ? '' : `/${date}`}` }, '‹ Team'),
    h('div', { class: 'head' },
      h('div', { class: 'who' },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(u.name)),
        h('div', {}, h('h1', {}, u.name), h('p', { class: 'sub' }, u.title || (u.active ? 'Team member' : 'No longer active')))),
      isMe ? h('a', { class: 'btn', href: '#/' }, 'Edit my day') : null),

    h('section', { class: 'stack-sm' },
      h('div', { class: 'section-title' },
        h('h2', {}, date === today ? 'Today' : fmtDay(date), h('span', { class: 'count' }, doneSummary(day.counts))),
        dateNav(base, date, today)),
      day.tasks.length
        ? h('ul', { class: 'rows panel' }, sortTasks(day.tasks).map(taskRow))
        : h('p', { class: 'empty panel' }, date > today ? 'Nothing planned yet.' : 'No tasks on this day.')),

    h('section', { class: 'stack-sm' },
      h('h2', {}, 'Working on', h('span', { class: 'count' }, String(person.parts.length))),
      person.parts.length
        ? h('ul', { class: 'rows panel' }, person.parts.map(partRow))
        : h('p', { class: 'empty panel' }, 'No open project parts.')),

    h('details', { class: 'more' },
      h('summary', {}, 'Last 7 working days'),
      h('div', { class: 'week' }, person.week.map((d) => h('a', { href: `${base}/${d.date}`, title: fmtDay(d.date) },
        weekdayShort(d.date),
        h('b', { class: d.total && d.done === d.total - d.carried ? 'ok' : '' }, d.total ? `${d.done}/${d.total - d.carried}` : '–'))))));
}
