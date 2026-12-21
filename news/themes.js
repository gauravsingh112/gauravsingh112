(() => {
  'use strict';
  const themes = [
    { id: 'tide', name: 'Midnight tide', icon: '◐', colour: '#0a1421' },
    { id: 'paper', name: 'Warm paper', icon: '☼', colour: '#f5f0e6' },
    { id: 'moss', name: 'Forest moss', icon: '❧', colour: '#17221d' },
    { id: 'mist', name: 'Lavender mist', icon: '✧', colour: '#f0edf6' }
  ];
  const root = document.documentElement;
  const button = document.getElementById('theme-toggle');
  const name = document.getElementById('theme-name');
  const icon = button.querySelector('.theme-icon');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let index = Math.max(0, themes.findIndex(t => t.id === root.dataset.theme));
  let changing = false;
  function applyTheme() {
    const theme = themes[index];
    root.dataset.theme = theme.id;
    name.textContent = theme.name;
    icon.textContent = theme.icon;
    button.setAttribute('aria-label', 'Current theme ' + theme.name + '. Switch to ' + themes[(index + 1) % themes.length].name);
    document.querySelector('meta[name="theme-color"]').content = theme.colour;
    try { localStorage.setItem('desk-theme', theme.id); } catch (_) { /* Theme still works without storage. */ }
  }
  applyTheme();
  button.addEventListener('click', async () => {
    if (changing) return;
    changing = true;
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    root.style.setProperty('--theme-x', x + 'px');
    root.style.setProperty('--theme-y', y + 'px');
    index = (index + 1) % themes.length;
    button.classList.add('changing');
    if (!motion.matches && document.startViewTransition) {
      try { const transition = document.startViewTransition(applyTheme); await transition.finished; }
      catch (_) { applyTheme(); }
    } else {
      applyTheme();
      if (!motion.matches) {
        const ripple = document.createElement('span');
        ripple.className = 'theme-ripple'; ripple.setAttribute('aria-hidden', 'true');
        ripple.style.left = x + 'px'; ripple.style.top = y + 'px';
        document.body.append(ripple);
        await new Promise(resolve => setTimeout(resolve, 550));
        ripple.remove();
      }
    }
    button.classList.remove('changing');
    changing = false;
  });
})();
