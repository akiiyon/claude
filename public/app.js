(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  const state = {
    conversationId: null, conversations: [], busy: false, abort: null, voice: false, scope: null,
    docs: [], progress: null, token: store.get('arya.token', ''), messages: [],
  };

  // ---------------------------------------------------------------- utilities
  async function api(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (state.token) headers['x-app-token'] = state.token;
    if (opts.json !== undefined) { headers['content-type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
    const res = await fetch(path, { ...opts, headers });
    if (res.status === 401) {
      const t = await ask({ title: 'Access token required', message: 'This Arya server is protected. Enter the access token from your administrator.', input: '', ok: 'Unlock' });
      if (t) { state.token = t.trim(); store.set('arya.token', state.token); return api(path, opts); }
      throw new Error('Unauthorized');
    }
    if (opts.raw) return res;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  }

  function toast(msg, kind = '') {
    const t = el('div', `toast ${kind}`, msg);
    $('#toasts').append(t);
    setTimeout(() => t.remove(), kind === 'reward' ? 4200 : 3000);
  }

  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = $('#confetti');
    const colors = ['#f5b700', '#14b8a6', '#0f766e', '#f97316', '#6366f1', '#ec4899'];
    for (let i = 0; i < 70; i++) {
      const c = el('i');
      c.style.left = `${Math.random() * 100}%`;
      c.style.background = colors[i % colors.length];
      c.style.animationDelay = `${Math.random() * 0.35}s`;
      c.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.append(c);
      setTimeout(() => c.remove(), 2400);
    }
  }

  // Promise-based modal: confirm (no input) or prompt (input: '' or default text).
  function ask({ title, message = '', input = null, ok = 'OK', danger = false }) {
    const dlg = $('#dialog');
    $('#dlgTitle').textContent = title;
    $('#dlgMsg').textContent = message;
    const field = $('#dlgInput');
    field.hidden = input === null;
    field.value = input || '';
    $('#dlgOk').textContent = ok;
    $('#dlgOk').className = `btn ${danger ? 'danger' : 'primary'}`;
    return new Promise((resolve) => {
      dlg.onclose = () => resolve(dlg.returnValue === 'ok' ? (input === null ? true : field.value) : null);
      dlg.returnValue = '';
      dlg.showModal();
      (input === null ? $('#dlgOk') : field).focus();
    });
  }

  const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  // ---------------------------------------------------------------- theme
  const applyTheme = (t) => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; };
  applyTheme(store.get('arya.theme', null));
  $('#themeToggle').onclick = () => {
    const dark = document.documentElement.dataset.theme
      ? document.documentElement.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    applyTheme(next); store.set('arya.theme', next);
  };

  // ---------------------------------------------------------------- avatar
  const tpl = $('#avatarTpl');
  const avatarNode = () => tpl.content.firstElementChild.cloneNode(true);
  $$('[data-avatar]').forEach((slot) => slot.append(avatarNode()));

  function mood(m, text) {
    document.body.classList.toggle('thinking', m === 'thinking');
    document.body.classList.toggle('speaking', m === 'speaking');
    $('#status').textContent = text || 'Ready to consult';
  }
  function celebrate() {
    document.body.classList.add('celebrate');
    setTimeout(() => document.body.classList.remove('celebrate'), 1600);
  }
  function setXpRing(pct) { $$('.avatar .xp-ring').forEach((r) => (r.style.strokeDasharray = `${pct} 100`)); }

  // ---------------------------------------------------------------- voice (browser TTS)
  $('#voiceToggle').onclick = (e) => {
    if (!('speechSynthesis' in window)) return toast('Read-aloud is not supported in this browser');
    state.voice = !state.voice;
    e.currentTarget.setAttribute('aria-pressed', state.voice);
    e.currentTarget.textContent = state.voice ? '🔊' : '🔈';
    if (!state.voice) speechSynthesis.cancel();
  };
  function speak(md) {
    if (!state.voice || !('speechSynthesis' in window)) return;
    const plain = md.replace(/\[S\d+\]/g, '').replace(/[#*_`|>]/g, ' ').replace(/\n+/g, '. ').slice(0, 2000);
    const u = new SpeechSynthesisUtterance(plain);
    u.rate = 1.03;
    u.onstart = () => mood('speaking', 'Speaking…');
    u.onend = () => mood('idle');
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  // ---------------------------------------------------------------- welcome & domains
  const SUGGESTIONS = {
    gates: [
      'Checklist to review a fixed wheel intake gate design per IS 4622',
      'How do I size the hoist capacity for a fixed wheel gate, including downpull?',
      'How is the skin plate thickness of a vertical lift gate checked, with combined stresses?',
    ],
    penstocks: [
      'How do I fix the shell thickness of a surface penstock per IS 11639 Part 1?',
      'How should an embedded steel liner be checked for external pressure buckling?',
      'What water hammer cases should govern a penstock design?',
    ],
    bifurcations: [
      'Compare sickle-plate and U-beam reinforcement for a penstock bifurcation',
      'What checks does a third-party reviewer expect for a PSP manifold bifurcation?',
      'How do I design a conical reducer and its junction stiffening?',
    ],
    trashracks: [
      'How should trash racks be checked for vibration in a pumped storage intake?',
      'What design differential head should I adopt for trash rack clogging?',
      'Recommend the bar spacing and approach velocity for a TRCM-cleaned intake rack',
    ],
    hoists: [
      'Rope drum hoist vs hydraulic hoist for an emergency intake gate — which and why?',
      'Key design checks for a gantry crane serving draft tube gates',
      'How do I size a hydraulic cylinder for a radial gate, including rod buckling?',
    ],
    psp: [
      'What changes in HM design for a PSP compared with a conventional HEP?',
      'How do pump-trip transients affect penstock and gate design in a PSP?',
      'How should fatigue be assessed for frequently cycled PSP gates and bifurcations?',
    ],
  };
  let activeDomain = 'penstocks';

  function greet() {
    const h = new Date().getHours();
    $('#greeting').textContent = `${h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}. What are we designing today?`;
  }

  function renderSuggestions() {
    const box = $('#suggestions'); box.innerHTML = '';
    (SUGGESTIONS[activeDomain] || []).forEach((q, i) => {
      const b = el('button', 'suggest', q); b.type = 'button'; b.style.animationDelay = `${i * 60}ms`;
      b.onclick = () => ask_(q);
      box.append(b);
    });
  }

  function renderDomains(domains) {
    const box = $('#domains'); box.innerHTML = '';
    for (const d of domains) {
      const card = el('button', `domain tier-${d.tier}${d.id === activeDomain ? ' active' : ''}`); card.type = 'button';
      const top = el('div', 'domain-top'); top.append(el('span', 'domain-icon', d.icon), el('span', null, d.name));
      const bar = el('div', 'bar'); const fill = el('i'); bar.append(fill);
      const tier = el('div', 'domain-tier'); tier.append(el('span', null, d.label), el('span', null, `${d.chunks} passages`));
      card.append(top, bar, tier);
      card.onclick = () => { activeDomain = d.id; $$('.domain').forEach((x) => x.classList.toggle('active', x === card)); renderSuggestions(); };
      box.append(card);
      requestAnimationFrame(() => { fill.style.width = `${d.pct}%`; });
    }
  }

  function renderQuests(quests) {
    const done = quests.filter((q) => q.done).length;
    $('#questCard').hidden = done === quests.length;
    $('#questCount').textContent = `${done}/${quests.length} complete`;
    const ol = $('#questList'); ol.innerHTML = '';
    for (const q of quests) {
      const li = el('li', q.done ? 'done' : '');
      li.append(el('span', 'tick', q.done ? '✓' : ''), el('span', null, q.title), el('span', 'xp', `+${q.xp} XP`));
      ol.append(li);
    }
  }

  // ---------------------------------------------------------------- progress / gamification
  async function refreshProgress({ celebrateChanges = true } = {}) {
    let p;
    try { p = await api('/api/progress'); } catch { return; }
    state.progress = p;
    const { arya, engineer } = p;
    const span = arya.nextLevelXp - arya.levelXp;
    const pct = Math.max(2, Math.round(((arya.xp - arya.levelXp) / span) * 100));

    $('#rankLevel').textContent = `Lv ${arya.level}`;
    $('#rankTitle').textContent = arya.rank;
    $('#rankBar').style.width = `${pct}%`;
    $('#rankXp').textContent = `${arya.xp.toLocaleString()} / ${arya.nextLevelXp.toLocaleString()} XP`;
    $('#whoRank').textContent = `Lv ${arya.level} · ${arya.rank}`;
    $('#streakChip').hidden = engineer.streak < 1;
    $('#streakChip').textContent = `🔥 ${engineer.streak}-day streak`;
    setXpRing(pct);
    renderDomains(arya.domains);
    renderQuests(engineer.quests);
    renderProgressDrawer(p, pct);

    // Celebrate what changed since the last snapshot this browser saw.
    const prev = store.get('arya.snapshot', null);
    const snap = { xp: arya.xp, level: arya.level, badges: engineer.badges.filter((b) => b.earned).map((b) => b.id), quests: engineer.quests.filter((q) => q.done).map((q) => q.id) };
    store.set('arya.snapshot', snap);
    if (!prev || !celebrateChanges) return;

    if (snap.xp > prev.xp) floatXp(snap.xp - prev.xp);
    let party = false;
    if (snap.level > prev.level) { toast(`⬆ Arya was promoted to ${arya.rank} (Level ${arya.level})!`, 'reward'); party = true; }
    for (const b of engineer.badges) if (b.earned && !prev.badges.includes(b.id)) { toast(`${b.icon} Badge unlocked: ${b.name}`, 'reward'); party = true; }
    for (const q of engineer.quests) if (q.done && !prev.quests.includes(q.id)) toast(`✓ Quest complete: ${q.title} (+${q.xp} XP)`);
    if (party) { confetti(); celebrate(); }
  }

  function floatXp(n) {
    const f = $('#xpFloat');
    f.textContent = `+${n} XP`;
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }

  function renderProgressDrawer({ arya, engineer }, pct) {
    $('#pLevel').textContent = `Level ${arya.level}`;
    $('#pRank').textContent = arya.rank;
    $('#pBar').style.width = `${pct}%`;
    $('#pXp').textContent = `${arya.xp.toLocaleString()} XP · ${(arya.nextLevelXp - arya.xp).toLocaleString()} XP to next rank`;

    const list = $('#pDomains'); list.innerHTML = '';
    for (const d of arya.domains) {
      const row = el('div', `mastery tier-${d.tier}`);
      const top = el('div', 'mastery-top'); top.append(el('span', null, d.icon), el('span', null, d.name), el('span', `tag${d.tier >= 3 ? ' gold' : ''}`, d.label));
      const bar = el('div', 'bar'); const fill = el('i'); fill.style.width = `${d.pct}%`; bar.append(fill);
      row.append(top, bar, el('div', 'mastery-meta', `${d.chunks} passages · ${d.questions} questions · ${d.learned} learned`));
      list.append(row);
    }

    const stats = $('#pStats'); stats.innerHTML = '';
    for (const [v, k] of [[engineer.questions, 'questions'], [engineer.uploads, 'uploads'], [engineer.rated, 'ratings'], [engineer.streak, 'day streak']]) {
      const s = el('div', 'stat'); s.append(el('b', null, String(v)), el('span', null, k)); stats.append(s);
    }
    const grid = $('#pBadges'); grid.innerHTML = '';
    for (const b of engineer.badges) {
      const card = el('div', `badge ${b.earned ? 'earned' : 'locked'}`);
      const top = el('div', 'badge-top'); top.append(el('span', 'badge-icon', b.icon), el('span', null, b.name));
      const bar = el('div', 'bar'); const fill = el('i'); fill.style.width = `${Math.round((b.value / b.goal) * 100)}%`; bar.append(fill);
      card.append(top, el('div', 'badge-desc', b.earned ? `Earned · ${b.desc}` : `${b.desc} (${b.value}/${b.goal})`), bar);
      grid.append(card);
    }
  }

  // ---------------------------------------------------------------- health / setup banner
  async function checkHealth() {
    try {
      const h = await api('/api/health');
      const banner = $('#setupBanner');
      if (!h.keyConfigured) {
        banner.hidden = false;
        banner.innerHTML = '';
        banner.append(
          document.createTextNode('⚠ No AI key configured. Add '), el('code', null, h.keyEnv || 'an API key'),
          document.createTextNode(' to the .env file and restart Arya'),
          document.createTextNode(h.keyHelp ? ` — free key: ${h.keyHelp}` : '.'),
        );
      }
    } catch { /* offline: requests will show their own errors */ }
  }

  // ---------------------------------------------------------------- messages
  const messagesEl = $('#messages'), chatEl = $('#chat');
  const nearBottom = () => chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 140;
  const scrollDown = (force) => { if (force || nearBottom()) chatEl.scrollTop = chatEl.scrollHeight; };

  function showWelcome(show) { $('#welcome').hidden = !show; }

  function addUser(text) {
    showWelcome(false);
    const m = el('div', 'msg user'); m.append(el('div', 'bubble', text)); messagesEl.append(m); scrollDown(true);
  }

  function addAssistant() {
    showWelcome(false);
    const m = el('div', 'msg assistant');
    const av = el('div', 'mini-avatar'); av.append(avatarNode());
    const bubble = el('div', 'bubble');
    const body = el('div', 'md'); body.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
    bubble.append(body); m.append(av, bubble); messagesEl.append(m); scrollDown(true);
    return { m, bubble, body, raw: '' };
  }

  function sourceLabel(s) {
    return [s.code || s.title, s.clause ? `Cl. ${s.clause}` : s.section, s.page ? `p.${s.page}` : null].filter(Boolean).join(' · ');
  }

  function renderSources(view, sources) {
    view.bubble.querySelector('.sources')?.remove();
    if (!sources?.length) return;
    const box = el('div', 'sources');
    box.append(el('div', 'sources-title', `Sources consulted (${sources.length})`));
    const chips = el('div', 'src-chips');
    const preview = el('div', 'src-preview'); preview.hidden = true;
    for (const s of sources) {
      const chip = el('button', `src kind-${s.kind || 'chunk'}`); chip.type = 'button'; chip.dataset.n = s.n;
      chip.append(el('b', null, `S${s.n} `), document.createTextNode(sourceLabel(s)));
      chip.title = s.title;
      chip.onclick = () => {
        const same = !preview.hidden && preview.dataset.n === String(s.n);
        $$('.src', chips).forEach((c) => c.classList.remove('on'));
        preview.hidden = same; preview.dataset.n = s.n;
        if (same) return;
        chip.classList.add('on');
        preview.innerHTML = '';
        preview.append(el('b', null, `${s.title}${s.project ? ` — ${s.project}` : ''}`), document.createTextNode(`\n\n${s.preview || ''}${(s.preview || '').length >= 400 ? '…' : ''}`));
      };
      chips.append(chip);
    }
    box.append(chips, preview);
    view.bubble.append(box);
    view.body.onclick = (e) => {
      const c = e.target.closest('.cite'); if (!c) return;
      const chip = chips.querySelector(`[data-n="${c.dataset.cite.slice(1)}"]`);
      if (chip) { chip.click(); chip.classList.add('flash'); setTimeout(() => chip.classList.remove('flash'), 900); }
    };
  }

  function renderActions(view, messageId, rating, usage) {
    const bar = el('div', 'msg-actions');
    const up = el('button', rating === 'up' ? 'on' : '', '👍 Helpful'); up.title = 'Good answer — Arya keeps it as validated knowledge';
    const down = el('button', rating === 'down' ? 'on' : '', '👎 Correct it'); down.title = 'Wrong or weak — teach Arya the correction';
    const copy = el('button', '', '⧉ Copy');
    up.onclick = () => feedback(messageId, 'up', null, up, down);
    down.onclick = async () => {
      const c = await ask({ title: 'Teach Arya the correction', message: 'What was wrong or missing? Arya will remember this for future answers.', input: '', ok: 'Save correction' });
      if (c !== null) feedback(messageId, 'down', c.trim() || null, down, up);
    };
    copy.onclick = () => navigator.clipboard?.writeText(view.raw || '').then(() => toast('Copied to clipboard'), () => toast('Copy failed'));
    bar.append(up, down, copy);
    if (usage && (usage.input || usage.output)) {
      bar.append(el('span', 'usage', `${usage.input ?? '?'} in · ${usage.output ?? '?'} out${usage.cacheRead ? ` · ${usage.cacheRead} cached` : ''} tokens`));
    }
    view.bubble.append(bar);
  }

  async function feedback(messageId, rating, comment, on, off) {
    try {
      await api('/api/feedback', { method: 'POST', json: { conversationId: state.conversationId, messageId, rating, comment } });
      on.classList.add('on'); off.classList.remove('on');
      toast(rating === 'up' ? 'Saved as validated knowledge' : 'Correction noted — thanks');
      refreshProgress();
    } catch (e) { toast(e.message); }
  }

  // ---------------------------------------------------------------- asking
  function setBusy(b) {
    state.busy = b;
    $('#send').hidden = b; $('#stop').hidden = !b;
  }

  async function ask_(question) {
    question = question.trim();
    if (state.busy || !question) return;
    setBusy(true);
    addUser(question);
    const view = addAssistant();
    mood('thinking', 'Reviewing codes and your documents…');
    let frame = 0, messageId = null, usage = null, stopped = false;
    const ac = new AbortController(); state.abort = ac;
    const paint = () => { frame = 0; view.body.innerHTML = renderMarkdown(view.raw); scrollDown(); };

    try {
      const res = await api('/api/chat', {
        method: 'POST', raw: true, signal: ac.signal,
        json: { question, conversationId: state.conversationId, docIds: state.scope ? [state.scope.id] : undefined },
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, idx); buf = buf.slice(idx + 2);
          const ev = block.match(/^event: (.*)$/m)?.[1];
          const data = JSON.parse(block.match(/^data: (.*)$/m)?.[1] || 'null');
          if (ev === 'conversation') {
            if (state.conversationId !== data.id) { state.conversationId = data.id; loadConversations(); }
          } else if (ev === 'sources') {
            renderSources(view, data);
            mood('thinking', data.length ? `Analysing ${data.length} source excerpts…` : 'Thinking from general practice…');
          } else if (ev === 'delta') {
            if (!view.raw) mood('speaking', 'Answering…');
            view.raw += data;
            if (!frame) frame = requestAnimationFrame(paint);
          } else if (ev === 'done') { messageId = data.messageId; usage = data.usage; }
          else if (ev === 'error') throw new Error(data.message);
        }
      }
    } catch (e) {
      if (e.name === 'AbortError') stopped = true;
      else {
        view.body.innerHTML = '';
        view.body.append(el('p', 'err', `⚠ ${e.message}`));
        mood('idle', 'Something went wrong — see the message');
        setBusy(false); state.abort = null;
        return;
      }
    }
    paint();
    if (stopped) view.body.append(el('p', 'stopped', 'Stopped — this partial answer was not saved.'));
    const src = view.bubble.querySelector('.sources'); if (src) view.bubble.append(src);
    if (messageId) renderActions(view, messageId, null, usage);
    mood('idle');
    setBusy(false); state.abort = null;
    if (!stopped) { speak(view.raw); refreshProgress(); refreshStats(); }
    $('#input').focus();
  }

  $('#stop').onclick = () => state.abort?.abort();

  const input = $('#input');
  const autosize = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 220)}px`; };
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); } });
  $('#composer').onsubmit = (e) => { e.preventDefault(); const q = input.value; if (!q.trim() || state.busy) return; input.value = ''; autosize(); ask_(q); };

  // ---------------------------------------------------------------- conversations
  async function loadConversations() {
    try { state.conversations = await api('/api/conversations'); } catch (e) { toast(e.message); return; }
    renderConversations();
  }

  function renderConversations() {
    const q = $('#convSearch').value.trim().toLowerCase();
    const nav = $('#convList'); nav.innerHTML = '';
    const list = state.conversations.filter((c) => !q || c.title.toLowerCase().includes(q));
    if (!list.length) { nav.append(el('div', 'empty-list', q ? 'No matches.' : 'No consultations yet — ask your first question.')); return; }
    const today = new Date().toDateString();
    const weekAgo = Date.now() - 7 * 864e5;
    let group = null;
    for (const c of list) {
      const t = new Date(c.updatedAt || c.createdAt);
      const g = t.toDateString() === today ? 'Today' : t.getTime() > weekAgo ? 'Previous 7 days' : 'Older';
      if (g !== group) { nav.append(el('div', 'conv-group', g)); group = g; }
      const row = el('div', `conv${c.id === state.conversationId ? ' active' : ''}`);
      row.tabIndex = 0; row.title = `${c.title} · ${fmtDate(c.updatedAt || c.createdAt)}`;
      row.append(el('span', null, c.title));
      const ren = el('button', null, '✎'); ren.title = 'Rename'; ren.setAttribute('aria-label', 'Rename');
      const del = el('button', null, '✕'); del.title = 'Delete'; del.setAttribute('aria-label', 'Delete');
      ren.onclick = async (e) => {
        e.stopPropagation();
        const t2 = await ask({ title: 'Rename consultation', input: c.title, ok: 'Rename' });
        if (t2?.trim()) { await api(`/api/conversations/${c.id}`, { method: 'PATCH', json: { title: t2 } }); loadConversations(); }
      };
      del.onclick = async (e) => {
        e.stopPropagation();
        if (!(await ask({ title: 'Delete consultation?', message: `“${c.title}” will be permanently deleted. Learned knowledge is kept.`, ok: 'Delete', danger: true }))) return;
        await api(`/api/conversations/${c.id}`, { method: 'DELETE' });
        if (c.id === state.conversationId) newChat();
        loadConversations(); refreshProgress({ celebrateChanges: false });
      };
      row.append(ren, del);
      row.onclick = () => openConversation(c.id);
      row.onkeydown = (e) => { if (e.key === 'Enter') openConversation(c.id); };
      nav.append(row);
    }
  }
  $('#convSearch').oninput = renderConversations;

  async function openConversation(id) {
    if (state.busy) return toast('Wait for the current answer to finish (or press Stop)');
    let c;
    try { c = await api(`/api/conversations/${id}`); } catch (e) { return toast(e.message); }
    state.conversationId = id; state.messages = c.messages; messagesEl.innerHTML = '';
    showWelcome(false);
    for (const m of c.messages) {
      if (m.role === 'user') addUser(m.content);
      else {
        const v = addAssistant(); v.raw = m.content; v.body.innerHTML = renderMarkdown(m.content);
        renderSources(v, m.sources || []);
        renderActions(v, m.id, m.rating);
      }
    }
    renderConversations(); closeSidebar();
    scrollDown(true);
  }

  function newChat() {
    if (state.busy) state.abort?.abort();
    state.conversationId = null; state.messages = []; messagesEl.innerHTML = '';
    showWelcome(true); renderConversations(); closeSidebar(); input.focus();
  }
  $('#newChat').onclick = newChat;

  // Export the open consultation (with sources) as Markdown.
  $('#exportChat').onclick = async () => {
    if (!state.conversationId) return toast('Open a consultation to export it');
    const c = await api(`/api/conversations/${state.conversationId}`);
    const lines = [`# ${c.title}`, '', `_Exported from Arya · ${new Date().toLocaleString()}_`, ''];
    for (const m of c.messages) {
      if (m.role === 'user') lines.push(`## Q: ${m.content}`, '');
      else {
        lines.push(m.content, '');
        if (m.sources?.length) { lines.push('**Sources consulted**', ...m.sources.map((s) => `- [S${s.n}] ${sourceLabel(s)} — ${s.title}`), ''); }
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const a = el('a'); a.href = URL.createObjectURL(blob);
    a.download = `${c.title.replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'consultation'}.md`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // ---------------------------------------------------------------- sidebar (mobile)
  const closeSidebar = () => { $('#sidebar').classList.remove('open'); $('#scrim').hidden = true; };
  $('#toggleSidebar').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').hidden = false; };
  $('#scrim').onclick = closeSidebar;

  // ---------------------------------------------------------------- drawers
  function openDrawer(id, tab) {
    closeDrawers();
    $(`#${id}`).hidden = false; $('#drawerBackdrop').hidden = false;
    if (tab) showTab(id, tab);
    else showTab(id, $(`#${id} .tab.active`).dataset.tab);
    closeSidebar();
  }
  function closeDrawers() { $$('.drawer').forEach((d) => (d.hidden = true)); $('#drawerBackdrop').hidden = true; }
  function showTab(drawerId, tab) {
    const d = $(`#${drawerId}`);
    $$('.tab', d).forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    $$('.tab-panel', d).forEach((p) => (p.hidden = p.dataset.panel !== tab));
    if (tab === 'docs') loadDocs();
    if (tab === 'learned') loadMemories();
  }
  $$('.drawer').forEach((d) => {
    $$('.tab', d).forEach((t) => (t.onclick = () => showTab(d.id, t.dataset.tab)));
    $('[data-close]', d).onclick = closeDrawers;
  });
  $('#drawerBackdrop').onclick = closeDrawers;
  $('#openKb').onclick = () => openDrawer('kb');
  $('#openProgress').onclick = () => openDrawer('progress');

  // ---------------------------------------------------------------- knowledge: documents
  const TYPE_LABEL = { code: 'Code', design: 'Design doc', note: 'Note' };
  async function loadDocs() {
    try { state.docs = await api('/api/documents'); } catch (e) { return toast(e.message); }
    renderDocs();
  }
  function renderDocs() {
    const f = $('#docFilter').value.toLowerCase();
    const list = $('#docList'); list.innerHTML = '';
    for (const d of state.docs.filter((d) => !f || [d.title, d.code, d.project, d.component].join(' ').toLowerCase().includes(f))) {
      const item = el('div', 'item'); const body = el('div', 'item-body');
      body.append(el('div', 'item-title', d.title));
      const meta = el('div', 'item-meta');
      meta.append(el('span', `tag${d.source === 'seed' ? ' gold' : ''}`, d.source === 'seed' ? 'Starter summary' : TYPE_LABEL[d.type] || d.type));
      meta.append(document.createTextNode([d.code, d.project, d.component, `${d.chunkCount} passages`, d.pages ? `${d.pages} pages` : null, fmtDate(d.createdAt)].filter(Boolean).join(' · ')));
      body.append(meta);
      const actions = el('div', 'item-actions');
      const scope = el('button', null, 'Ask about'); scope.title = 'Answer only from this document';
      scope.onclick = () => { state.scope = d; $('#scope').hidden = false; $('#scopeName').textContent = d.title; closeDrawers(); input.focus(); };
      const del = el('button', null, 'Delete');
      del.onclick = async () => {
        if (!(await ask({ title: 'Delete document?', message: `“${d.title}” and its ${d.chunkCount} passages will be removed from the knowledge base.`, ok: 'Delete', danger: true }))) return;
        await api(`/api/documents/${d.id}`, { method: 'DELETE' });
        if (state.scope?.id === d.id) $('#clearScope').click();
        loadDocs(); refreshStats(); refreshProgress({ celebrateChanges: false });
      };
      actions.append(scope, del);
      item.append(body, actions); list.append(item);
    }
    if (!list.children.length) list.append(el('p', 'muted', f ? 'No documents match.' : 'No documents yet — add your IS codes and design documents.'));
  }
  $('#docFilter').oninput = renderDocs;
  $('#clearScope').onclick = () => { state.scope = null; $('#scope').hidden = true; };

  // Upload
  const drop = $('#drop'), files = $('#files');
  const showNames = () => { $('#fileNames').textContent = [...files.files].map((f) => `📄 ${f.name}`).join('   '); };
  files.onchange = showNames;
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { files.files = e.dataTransfer.files; showNames(); });

  $('#uploadForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!files.files.length) return toast('Choose at least one file');
    const btn = $('#uploadBtn'); btn.disabled = true; btn.textContent = 'Reading & indexing…';
    const out = $('#uploadResult'); out.innerHTML = '';
    try {
      const results = await api('/api/documents', { method: 'POST', body: new FormData(e.target) });
      for (const r of results) {
        out.append(r.ok
          ? el('div', 'ok', `✓ ${r.doc.title} — ${r.doc.chunkCount} passages${r.doc.code ? ` · detected ${r.doc.code}` : ''}`)
          : el('div', 'bad', `✗ ${r.filename}: ${r.error}`));
      }
      e.target.reset(); $('#fileNames').textContent = '';
      refreshStats(); refreshProgress();
    } catch (err) { out.append(el('div', 'bad', err.message)); }
    btn.disabled = false; btn.textContent = 'Upload & index';
  };

  // ---------------------------------------------------------------- knowledge: learned
  const KIND = { project_context: 'Project', preference: 'Preference', correction: 'Correction', fact: 'Fact', validated_answer: 'Validated answer' };
  async function loadMemories() {
    let mems;
    try { mems = await api('/api/memories'); } catch (e) { return toast(e.message); }
    const list = $('#memList'); list.innerHTML = '';
    for (const m of mems) {
      const item = el('div', 'item'); const body = el('div', 'item-body');
      const meta = el('div', 'item-meta');
      meta.append(el('span', `tag${m.kind === 'validated_answer' ? ' gold' : ''}`, KIND[m.kind] || m.kind), document.createTextNode(`${m.origin || ''} · ${fmtDate(m.createdAt)}`));
      body.append(meta, el('div', 'item-text', m.text));
      const del = el('button', null, 'Forget');
      del.onclick = async () => { await api(`/api/memories/${m.id}`, { method: 'DELETE' }); loadMemories(); refreshStats(); refreshProgress({ celebrateChanges: false }); };
      const actions = el('div', 'item-actions'); actions.append(del);
      item.append(body, actions); list.append(item);
    }
    if (!mems.length) list.append(el('p', 'muted', 'Nothing learned yet — Arya grows as you consult.'));
  }
  $('#teachForm').onsubmit = async (e) => {
    e.preventDefault();
    const t = $('#teachText'); if (!t.value.trim()) return;
    try {
      await api('/api/memories', { method: 'POST', json: { text: t.value, kind: 'fact' } });
      t.value = ''; loadMemories(); refreshStats(); refreshProgress(); toast('Arya learned something new');
    } catch (err) { toast(err.message); }
  };

  async function refreshStats() {
    try { const s = await api('/api/stats'); $('#kbCount').textContent = s.documents; } catch { /* ignore */ }
  }

  // ---------------------------------------------------------------- keyboard
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (e.key === 'Escape') { closeDrawers(); closeSidebar(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); newChat(); }
    else if (e.key === '/' && !typing && !$('#dialog').open) { e.preventDefault(); input.focus(); }
  });

  // ---------------------------------------------------------------- boot
  greet();
  renderSuggestions();
  checkHealth();
  loadConversations();
  refreshStats();
  refreshProgress({ celebrateChanges: true });
})();
