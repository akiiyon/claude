import { api } from '../api.js';
import { dateNav, fmtDay, h, initials, mount, progress } from '../ui.js';

export async function renderTeam(main, app, dateParam) {
  const today = app.today;
  const date = dateParam || today;
  const team = await api.get(`/team?date=${date}`);
  const c = team.counts;

  // People who planned first, then by name.
  const members = [...team.members].sort((a, b) => (b.tasks.length > 0) - (a.tasks.length > 0) || a.name.localeCompare(b.name));
  const summary = c.people
    ? `${c.planned} of ${c.people} ${c.people === 1 ? 'person has' : 'people have'} planned · ${c.done} of ${c.total - c.carried} tasks done`
    : 'No team members yet';

  const row = (m) => {
    const mc = m.counts;
    const planned = mc.total - mc.carried;
    return h('li', {}, h('a', { class: 'row', href: `#/people/${m.id}${date === today ? '' : `/${date}`}` },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(m.name)),
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title' }, m.name, m.id === app.me.id ? h('span', { class: 'faint' }, ' (you)') : null),
        m.title ? h('div', { class: 'row-sub' }, m.title) : null),
      h('div', { class: 'row-side' },
        mc.total ? [h('span', {}, `${mc.done} of ${planned} done`), progress(mc.done, planned)] : h('span', { class: 'faint' }, 'Not planned'),
        h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'))));
  };

  mount(main,
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'Team'), h('p', { class: 'sub' }, `${date === today ? '' : `${fmtDay(date)} · `}${summary}`)),
      dateNav('#/team', date, today)),
    members.length ? h('ul', { class: 'rows panel' }, members.map(row)) : null,
    members.length ? h('p', { class: 'small faint' }, 'Open a person to see their tasks and the project parts they are working on.') : null);
}
