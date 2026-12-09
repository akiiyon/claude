import { api } from '../api.js';
import { formDialog, h, initials, mount } from '../ui.js';

export async function renderPeople(main, app) {
  if (!app.isAdmin()) {
    mount(main, h('p', { class: 'empty panel' }, 'Only an admin can manage the team.'));
    return;
  }
  const people = await api.get('/users?all=1');
  const refresh = async () => {
    await app.loadUsers();
    await renderPeople(main, app);
  };

  const fields = (isNew) => [
    { name: 'name', label: 'Name', required: true, max: 80 },
    { name: 'email', label: 'Email (used to sign in)', type: 'email', required: true, max: 120 },
    { name: 'title', label: 'Job title', max: 80 },
    { name: 'role', label: 'Role', type: 'select', options: [['member', 'Member'], ['admin', 'Admin (can manage people)']] },
    {
      name: 'password', label: isNew ? 'Temporary password' : 'New password', type: 'password',
      required: isNew, minlength: 8, autocomplete: 'new-password',
      hint: isNew ? 'At least 8 characters. They can change it from My account.' : 'Leave blank to keep the current password.',
    },
    ...(isNew ? [] : [{ name: 'active', label: 'Active (can sign in and appears in lists)', type: 'checkbox', full: true }]),
  ];

  const edit = (u) => formDialog({
    title: u ? u.name : 'Add a team member',
    fields: fields(!u),
    values: u ? { ...u, active: Boolean(u.active) } : { role: 'member' },
    submitLabel: u ? 'Save' : 'Add person',
    onSubmit: (v) => {
      const body = { ...v };
      if (u && !body.password) delete body.password;
      return u ? api.patch(`/users/${u.id}`, body) : api.post('/users', body);
    },
  }).then((ok) => ok && refresh());

  const row = (u) => h('li', {}, h('div', { class: 'row' },
    h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(u.name)),
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title' }, u.name, u.id === app.me.id ? h('span', { class: 'faint' }, ' (you)') : null),
      h('div', { class: 'row-sub' }, [u.email, u.role === 'admin' ? 'Admin' : null, u.active ? null : 'Inactive'].filter(Boolean).join(' · '))),
    h('div', { class: 'row-side' },
      h('button', { type: 'button', class: 'btn', onclick: () => edit(u) }, 'Edit'))));

  mount(main,
    h('a', { class: 'back', href: '#/account' }, '‹ My account'),
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, 'Manage people'), h('p', { class: 'sub' }, 'Inactive people keep their history but cannot sign in.')),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => edit(null) }, 'Add a team member')),
    h('ul', { class: 'rows panel' }, people.map(row)));
}
