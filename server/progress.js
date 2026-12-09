// Gamification: everything here is derived from existing data (documents, chunks,
// memories, conversations, feedback), so there is no extra state to keep in sync.
import { store } from './store.js';

export const DOMAINS = [
  { id: 'gates', name: 'Gates & Stoplogs', icon: '🚪', re: /\bgates?\b|skin plate|fixed wheel|stoplog|radial|slide gate|seals?\b|\b4622\b|\b4623\b|\b9349\b|\b5620\b|\b11855\b/i },
  { id: 'penstocks', name: 'Penstocks & Liners', icon: '🛢️', re: /penstock|liner|pressure shaft|water ?hammer|hoop|shell thickness|buckling|\b11639\b/i },
  { id: 'bifurcations', name: 'Bifurcations & Specials', icon: '🔱', re: /bifurcation|\bwye\b|manifold|sickle|crescent|reducer|\bbends?\b/i },
  { id: 'trashracks', name: 'Trash Racks', icon: '🧱', re: /trash ?racks?|\b11388\b|vortex|trcm|rack bars?/i },
  { id: 'hoists', name: 'Hoists & Cranes', icon: '🏗️', re: /hoists?|rope drum|hydraulic cylinder|gantry|crane|\b6938\b|\b10210\b/i },
  { id: 'psp', name: 'Pumped Storage', icon: '🔄', re: /pumped storage|\bpsp\b|pump[- ]turbine|pump trip|reversible|cycling|fatigue/i },
];

export const RANKS = [
  'Graduate Engineer', 'Assistant Engineer', 'Design Engineer', 'Senior Design Engineer',
  'Lead Engineer', 'Principal Consultant', 'Chief Consultant', 'Distinguished Expert',
];

// XP needed to reach level L (1-based): 0, 150, 600, 1350, ... (150·(L-1)²)
export const xpForLevel = (level) => 150 * (level - 1) ** 2;
export function levelFor(xp) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return level;
}

const MASTERY = [[0, 'Unexplored'], [10, 'Novice'], [40, 'Practitioner'], [100, 'Expert'], [220, 'Authority']];
function mastery(score) {
  let i = 0;
  while (i + 1 < MASTERY.length && score >= MASTERY[i + 1][0]) i++;
  const [lo, label] = MASTERY[i];
  const hi = MASTERY[i + 1]?.[0];
  return { label, tier: i, pct: hi ? Math.round(((score - lo) / (hi - lo)) * 100) : 100 };
}

const day = (iso) => iso.slice(0, 10);
function streak(days) {
  const set = new Set(days);
  const d = new Date();
  if (!set.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1); // today not yet counted
  let n = 0;
  while (set.has(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}

export function progress() {
  const docs = store.all('documents');
  const chunks = store.all('chunks');
  const memories = store.all('memories').filter((m) => m.status === 'active');
  const convs = store.all('conversations');
  const feedback = store.all('feedback');

  const questions = convs.flatMap((c) => c.messages.filter((m) => m.role === 'user'));
  const validated = memories.filter((m) => m.kind === 'validated_answer').length;
  const uploads = docs.filter((d) => d.source === 'upload');
  const taught = memories.filter((m) => m.origin === 'manual').length;

  // --- Arya's expertise (grows with knowledge) ---
  const xp = uploads.length * 60 + chunks.length * 2 + memories.length * 15 + validated * 30 + questions.length * 10;
  const level = levelFor(xp);
  const docById = new Map(docs.map((d) => [d.id, d]));

  const domains = DOMAINS.map((d) => {
    const dChunks = chunks.filter((c) => d.re.test(`${docById.get(c.docId)?.title || ''} ${c.text}`)).length;
    const dQuestions = questions.filter((q) => d.re.test(q.content)).length;
    const dMem = memories.filter((m) => d.re.test(m.text)).length;
    const score = dChunks + dQuestions * 3 + dMem * 4;
    return { id: d.id, name: d.name, icon: d.icon, chunks: dChunks, questions: dQuestions, learned: dMem, score, ...mastery(score) };
  });

  // --- The engineer's achievements ---
  const days = [...new Set(questions.map((q) => day(q.at || q.createdAt || new Date().toISOString())))];
  const currentStreak = streak(days);
  const domainsAsked = domains.filter((d) => d.questions > 0).length;
  const codeUploads = uploads.filter((d) => d.type === 'code').length;
  const designUploads = uploads.filter((d) => d.type === 'design').length;
  const rated = feedback.length;
  const pspQs = domains.find((d) => d.id === 'psp').questions;

  const badge = (id, name, icon, desc, value, goal) => ({ id, name, icon, desc, value: Math.min(value, goal), goal, earned: value >= goal });
  const badges = [
    badge('first', 'First Consultation', '💬', 'Ask Arya your first question', questions.length, 1),
    badge('curious', 'Inquisitive Mind', '🧠', 'Ask 25 questions', questions.length, 25),
    badge('codes', 'Code Curator', '📚', 'Upload 3 IS / international codes', codeUploads, 3),
    badge('library', 'Project Librarian', '🗂️', 'Upload 5 design documents', designUploads, 5),
    badge('mentor', 'Mentor', '🎓', 'Teach Arya 5 facts', taught, 5),
    badge('checker', 'Quality Checker', '✅', 'Rate 10 answers', rated, 10),
    badge('streak3', 'On a Roll', '🔥', 'Consult 3 days in a row', currentStreak, 3),
    badge('streak7', 'Steady Hand', '⚡', 'Consult 7 days in a row', currentStreak, 7),
    badge('allround', 'All-Rounder', '🧭', 'Ask about 4 different HM areas', domainsAsked, 4),
    badge('psp', 'PSP Specialist', '🔄', 'Ask 5 pumped-storage questions', pspQs, 5),
  ];

  const quests = [
    { id: 'ask', title: 'Ask your first design question', xp: 10, done: questions.length > 0 },
    { id: 'upload', title: 'Upload an IS code or design document', xp: 60, done: uploads.length > 0 },
    { id: 'rate', title: 'Rate an answer with 👍 or 👎', xp: 30, done: rated > 0 },
    { id: 'teach', title: 'Teach Arya a project fact', xp: 15, done: taught > 0 },
  ];

  return {
    arya: {
      xp, level, rank: RANKS[Math.min(level, RANKS.length) - 1],
      levelXp: xpForLevel(level), nextLevelXp: xpForLevel(level + 1),
      domains,
    },
    engineer: {
      questions: questions.length, rated, uploads: uploads.length, taught,
      streak: currentStreak, activeDays: days.length, badges, quests,
    },
  };
}
