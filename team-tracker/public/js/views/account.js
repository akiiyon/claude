import { api } from '../api.js';
import { buildFields, h, mount, readForm, toast } from '../ui.js';

export async function renderAccount(main, app) {
  const me = app.me;
  const fields = [
    { name: 'current', label: 'Current password', type: 'password', required: true, autocomplete: 'current-password' },
    { name: 'next', label: 'New password', type: 'password', required: true, minlength: 8, autocomplete: 'new-password', hint: 'At least 8 characters.' },
  ];
  const error = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const submit = h('button', { type: 'submit', class: 'btn' }, 'Change password');
  const form = h('form', { class: 'stack-sm', hidden: true }, h('div', { class: 'form-grid' }, buildFields(fields)), error, h('div', {}, submit));
  const toggle = h('button', { type: 'button', class: 'btn', onclick: () => { form.hidden = false; toggle.hidden = true; form.querySelector('input').focus(); } }, 'Change password');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    try {
      await api.post('/account/password', readForm(form, fields));
      form.reset();
      form.hidden = true;
      toggle.hidden = false;
      toast('Password changed. Other devices have been signed out.');
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    }
    submit.disabled = false;
  });

  mount(main,
    h('div', { class: 'head' },
      h('div', {}, h('h1', {}, me.name), h('p', { class: 'sub' }, [me.title, me.email].filter(Boolean).join(' · ')))),
    h('div', { class: 'panel panel-pad' },
      h('div', { class: 'toolbar' },
        h('a', { class: 'btn', href: `#/people/${me.id}` }, 'My page'),
        app.isAdmin() ? h('a', { class: 'btn', href: '#/people' }, 'Manage people') : null,
        toggle),
      form),
    h('p', { class: 'small faint' }, 'To change your name, email or job title, ask an admin.'));
}
