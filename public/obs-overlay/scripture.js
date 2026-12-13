/* HymnFlow scripture layer — listens on its own channel, so hymns, text slides and the
   lyric overlay never replace or hide what is shown here. */
(() => {
  const STORAGE_KEY = 'hymnflow-scripture-command';
  const root = document.getElementById('scripture');
  const refBar = document.getElementById('refBar');
  const refEl = document.getElementById('reference');
  const badgeEl = document.getElementById('translation');
  const verseEl = document.getElementById('verse');
  const logoEl = document.getElementById('logo');
  const logoImg = document.getElementById('logoImg');
  const LOGO_KEY = 'hymnflow-scripture-logo';

  // Nothing from the stored command is used as a class name or font without being listed here.
  const TEMPLATES = ['classic', 'full', 'compact', 'split'];
  const ALIGNS = ['left', 'center'];
  const POSITIONS = ['bottom', 'middle', 'top'];
  const oneOf = (list, value) => (list.includes(value) ? value : list[0]);
  // Keep in sync with the font <select> options in obs-dock/index.html.
  const FONT_ALLOWLIST = new Set([
    'Inter, sans-serif',
    "'Segoe UI', sans-serif",
    "'Roboto', sans-serif",
    "'Georgia', serif",
    "'Times New Roman', serif",
    "'Montserrat', sans-serif",
  ]);
  const SERIF = "'Georgia', 'Times New Roman', serif";
  const DEFAULT_PX = 52;
  const MIN_PX = 16;
  const MAX_SHARE = 0.45;   // a lower third should not grow into half the picture

  let visible = false;
  let hideTimer = null;

  function verseFont(s) {
    const chosen = s.scriptureFontFamily === 'lyrics' ? s.fontFamily : s.scriptureFontFamily;
    return FONT_ALLOWLIST.has(chosen) ? chosen : SERIF;
  }

  function fit() {
    const limit = window.innerHeight * MAX_SHARE;
    let px = parseFloat(verseEl.style.fontSize);
    while (px > MIN_PX && root.offsetHeight > limit) {
      px -= 2;
      verseEl.style.fontSize = px + 'px';
    }
  }

  // The picture is stored by the dock as an image data URL; anything else is ignored.
  function applyLogo(s) {
    const data = localStorage.getItem(LOGO_KEY) || '';
    const on = s.scriptureLogo === true && /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,/.test(data);
    logoEl.hidden = !on;
    if (on && logoImg.getAttribute('src') !== data) logoImg.src = data;
    if (!on) logoImg.removeAttribute('src');
    const size = typeof s.scriptureLogoSize === 'number' ? Math.max(60, Math.min(300, s.scriptureLogoSize)) : 120;
    root.style.setProperty('--logo-size', size + 'px');
    root.classList.toggle('logo-right', on && s.scriptureLogoSide === 'right');
  }

  function show(cmd) {
    const s = cmd.settings || {};
    clearTimeout(hideTimer);
    const wasVisible = visible;
    const template = oneOf(TEMPLATES, s.scriptureTemplate);
    root.className = `scripture ${template} align-${oneOf(ALIGNS, s.scriptureAlign)} ${oneOf(POSITIONS, s.scriptureLayerPosition)}`;

    applyLogo(s);

    const showRef = s.scriptureShowReference !== false;
    refEl.textContent = showRef ? String(cmd.reference || '') : '';
    badgeEl.textContent = showRef && s.scriptureShowBadge !== false ? String(cmd.translation || '') : '';
    refBar.classList.toggle('empty', !refEl.textContent && !badgeEl.textContent);

    const size = s.scriptureCustomSize && typeof s.scriptureFontSize === 'number'
      ? Math.max(MIN_PX, Math.min(120, s.scriptureFontSize))
      : DEFAULT_PX;
    verseEl.style.fontFamily = verseFont(s);
    verseEl.style.fontStyle = s.scriptureItalic === false ? 'normal' : 'italic';
    verseEl.style.fontSize = size + 'px';
    refBar.style.fontSize = Math.round(size * 0.85) + 'px';   // the reference grows with the verse
    verseEl.textContent = Array.isArray(cmd.lines) ? cmd.lines.join('\n') : String(cmd.lines || '');
    fit();
    // a picture that is still loading changes the height once it arrives
    if (logoImg.src && !logoImg.complete) logoImg.addEventListener('load', fit, { once: true });

    visible = true;
    // Animate only on the way in: turning a page or restyling must not make the box jump.
    if (!wasVisible && (s.animation === 'fade' || s.animation === 'slide')) {
      void root.offsetWidth;
      root.classList.add(s.animation + '-in');
    }
  }

  function hide(cmd) {
    if (!visible) return;
    visible = false;
    clearTimeout(hideTimer);
    const animation = cmd.settings && cmd.settings.animation;
    root.classList.remove('fade-in', 'slide-in');
    if (animation === 'fade' || animation === 'slide') {
      root.classList.add(animation + '-out');
      hideTimer = setTimeout(() => {
        root.classList.remove('fade-out', 'slide-out');
        root.classList.add('hidden');
      }, 600);
    } else {
      root.classList.add('hidden');
    }
  }

  function apply(raw) {
    try {
      const cmd = JSON.parse(raw || 'null');
      if (!cmd) return;
      if (cmd.type === 'scripture') show(cmd);
      else if (cmd.type === 'hide') hide(cmd);
    } catch (err) {
      console.error('[Scripture Overlay Error]', err);
    }
  }

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) apply(e.newValue);
    // a new or removed picture reaches the verse that is on screen
    if (e.key === LOGO_KEY && visible) apply(localStorage.getItem(STORAGE_KEY));
  });
  window.addEventListener('resize', () => { if (visible) apply(localStorage.getItem(STORAGE_KEY)); });

  // OBS reloads browser sources on scene changes and GPU recovery: put the verse back.
  apply(localStorage.getItem(STORAGE_KEY));
})();
