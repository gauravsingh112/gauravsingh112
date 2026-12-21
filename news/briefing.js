(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const topics = [
    { name: 'JavaScript', query: 'JavaScript', match: /javascript|typescript|\bbun\b|\bnode\.js\b|\breact\b/i, note: 'Consider how this could affect your application tooling or runtime choices.' },
    { name: 'Web platform', query: 'web platform', match: /browser|web platform|webassembly|\bcss\b|\bhtml\b|\bservo\b/i, note: 'Look for changes that could influence the web experience you build.' },
    { name: 'Data systems', query: 'database', match: /database|postgres|sqlite|\bsql\b|mysql|search engine|data engine/i, note: 'Compare the design choices with the data needs of your next application.' },
    { name: 'AI engineering', query: 'OpenAI', match: /\bai\b|\bllm\b|model|inference|openai|mistral/i, note: 'Evaluate the evidence and practical trade-offs for AI-assisted engineering.' },
    { name: 'Open source', query: 'open source', match: /open.source|linux|\brust\b|compiler|programming|developer tools/i, note: 'Explore the project and consider where it fits into an existing workflow.' }
  ];
  const state = { stories: window.BRIEFING_EDITION.stories, selected: null, notes: {}, likes: {}, request: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem('engineering-desk-v1') || '{}');
    state.notes = saved.notes || {};
    state.likes = saved.likes || {};
  } catch (_) { /* Browsers may disable local storage. */ }
  function save() {
    try { localStorage.setItem('engineering-desk-v1', JSON.stringify({ notes: state.notes, likes: state.likes })); return true; }
    catch (_) { toast('Browser storage is unavailable.'); return false; }
  }
  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2800);
  }
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function link(text, href) {
    const a = el('a', '', text);
    a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }
  function validUrl(raw) {
    try { const url = new URL(raw); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
    catch (_) { return null; }
  }
  function editorialSource(raw) {
    const url = validUrl(raw);
    if (!url) return false;
    return !/(^|\.)(x\.com|twitter\.com|fosstodon\.org|mastodon\.social)$/i.test(new URL(url).hostname);
  }
  const hn = id => 'https://news.ycombinator.com/item?id=' + encodeURIComponent(id);
  function domain(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return 'Source'; } }
  async function share(story) {
    try {
      if (navigator.share) await navigator.share({ title: story.title, url: story.url });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(story.url); toast('Story link copied.'); }
      else window.prompt('Copy this story link', story.url);
    } catch (error) { if (error.name !== 'AbortError') window.prompt('Copy this story link', story.url); }
  }
  function renderStories() {
    const root = $('stories'); root.replaceChildren();
    state.stories.forEach((story, index) => {
      const card = el('article', 'story');
      const top = el('div', 'story-top');
      top.append(el('span', 'tag', story.topic), el('span', 'rank', '#' + String(index + 1).padStart(2, '0')));
      const title = el('h3'); title.append(link(story.title, story.url));
      const meta = el('div', 'meta', domain(story.url) + ' · ' + (story.points || 0) + ' HN points · ' + (story.comments || 0) + ' replies');
      const actions = el('div', 'actions');
      const like = el('button', '', state.likes[story.id] ? '♥ Liked' : '♡ Like');
      like.type = 'button'; like.setAttribute('aria-pressed', String(!!state.likes[story.id]));
      like.title = 'Save your like in this browser';
      like.addEventListener('click', () => {
        state.likes[story.id] = !state.likes[story.id];
        like.textContent = state.likes[story.id] ? '♥ Liked' : '♡ Like';
        like.setAttribute('aria-pressed', String(state.likes[story.id]));
        if (save()) toast(state.likes[story.id] ? 'Liked on this device.' : 'Like removed.');
      });
      const shareButton = el('button', '', '↗ Share'); shareButton.type = 'button';
      shareButton.addEventListener('click', () => share(story));
      const discuss = el('button', '', 'Discuss ↓'); discuss.type = 'button';
      discuss.addEventListener('click', () => { $('story-select').value = String(story.id); selectStory(story.id); $('discussion-heading').scrollIntoView({ behavior: 'smooth' }); });
      actions.append(like, shareButton, discuss);
      card.append(top, title, el('p', '', story.note), meta, actions); root.append(card);
    });
    const select = $('story-select'); select.replaceChildren();
    state.stories.forEach(story => { const option = el('option', '', story.title); option.value = story.id; select.append(option); });
    const selected = state.stories.find(s => String(s.id) === String(state.selected)) || state.stories[0];
    select.value = selected.id; selectStory(selected.id);
  }
  function comment(label, body) {
    const item = el('div', 'comment'); item.append(el('strong', '', label), el('p', '', body)); return item;
  }
  function exampleComments(root) {
    root.append(comment('Example discussion prompt', 'What would you test before bringing this into an existing project?'),
      comment('Example discussion prompt', 'Which trade-off matters most for your team: complexity, cost or maintenance?'));
  }
  function plainText(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  }
  async function selectStory(id) {
    const story = state.stories.find(s => String(s.id) === String(id));
    if (!story) return;
    state.selected = story.id;
    $('email-story').value = story.title + ' — ' + story.url;
    $('shared-discussion').href = hn(story.id);
    const token = ++state.request;
    const root = $('comments'); root.replaceChildren(el('p', 'muted', 'Loading community replies…'));
    let replies = [];
    try {
      const response = await fetch('https://hn.algolia.com/api/v1/items/' + story.id);
      if (!response.ok) throw new Error('Discussion unavailable');
      const item = await response.json();
      replies = (item.children || []).filter(c => c.text && c.author).slice(0, 3);
    } catch (_) { /* Show prompts when the public discussion is unavailable. */ }
    if (token !== state.request) return;
    root.replaceChildren();
    const notes = Array.isArray(state.notes[story.id]) ? state.notes[story.id] : [];
    notes.slice(0, 3).forEach(n => root.append(comment('Your saved note · this device', String(n))));
    if (replies.length) replies.forEach(c => root.append(comment('HN · ' + c.author, plainText(c.text))));
    else exampleComments(root);
  }
  async function refresh() {
    const button = $('refresh'); button.disabled = true;
    $('feed-status').textContent = 'Checking latest stories';
    const cutoff = Math.floor(Date.now() / 1000) - 48 * 3600;
    try {
      const groups = await Promise.all(topics.map(async topic => {
        const params = new URLSearchParams({ tags: 'story', query: topic.query, numericFilters: 'created_at_i>' + cutoff, hitsPerPage: '40' });
        const response = await fetch('https://hn.algolia.com/api/v1/search?' + params);
        if (!response.ok) throw new Error('Feed unavailable');
        const data = await response.json();
        return { topic, hits: (data.hits || []).filter(h => h.title && topic.match.test(h.title) && editorialSource(h.url) && !/security|vulnerab|exploit|malware|breach|password|cyber|stealer|backdoor/i.test(h.title)).sort((a,b) => (b.points || 0) - (a.points || 0)) };
      }));
      const used = new Set(); const candidates = [];
      for (const {topic, hits} of groups) for (const h of hits) {
        if (used.has(h.objectID)) continue;
        used.add(h.objectID);
        candidates.push({ id: h.objectID, title: h.title, url: validUrl(h.url), topic: topic.name, note: topic.note, points: h.points, comments: h.num_comments, time: h.created_at_i });
      }
      const recentCutoff = Math.floor(Date.now() / 1000) - 24 * 3600;
      candidates.sort((a,b) => Number(b.time >= recentCutoff) - Number(a.time >= recentCutoff) || (b.points || 0) - (a.points || 0));
      const stories = []; const counts = {};
      for (const candidate of candidates) {
        if ((counts[candidate.topic] || 0) >= 2) continue;
        stories.push(candidate); counts[candidate.topic] = (counts[candidate.topic] || 0) + 1;
        if (stories.length === 5) break;
      }
      if (stories.length < 5) throw new Error('Not enough matching stories');
      state.stories = stories;
      $('edition-date').textContent = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date());
      $('feed-status').textContent = stories.every(s => s.time >= recentCutoff) ? 'Live · past 24 hours' : 'Live · includes stories from past 48 hours';
      renderStories();
    } catch (_) {
      $('feed-status').textContent = 'Live feed unavailable · showing saved edition';
    } finally { button.disabled = false; }
  }
  $('story-select').addEventListener('change', e => selectStory(e.target.value));
  $('save-note').addEventListener('click', () => {
    const input = $('comment-input'); const note = input.value.trim();
    if (!note) { input.focus(); toast('Write a comment first.'); return; }
    if (!note || !state.selected) return;
    const previous = Array.isArray(state.notes[state.selected]) ? state.notes[state.selected] : [];
    state.notes[state.selected] = [note, ...previous].slice(0, 3);
    if (save()) { input.value = ''; toast('Note saved on this device.'); selectStory(state.selected); }
  });
  const starters = {
    appreciation: 'Hi Gaurav, I enjoyed exploring your Developer Desk. I especially liked the way you bring engineering stories together. Thanks for sharing your work!',
    collaboration: 'Hi Gaurav, I came across your Developer Desk and enjoyed your full-stack work. I would love to connect about a possible collaboration. Here is what I have in mind:\n\n',
    feedback: 'Hi Gaurav, thanks for sharing the Developer Desk. I have a suggestion that might make it even more useful:\n\n'
  };
  document.querySelectorAll('[data-message]').forEach(button => button.addEventListener('click', () => {
    $('feedback-message').value = starters[button.dataset.message];
    document.querySelectorAll('[data-message]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    $('feedback-message').focus();
  }));
  $('refresh').addEventListener('click', refresh);
  $('edition-date').textContent = 'Edition · ' + window.BRIEFING_EDITION.date;
  renderStories(); refresh();
  setInterval(refresh, 15 * 60 * 1000);
})();
