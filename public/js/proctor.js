window.ExamProctor = (() => {
  let active = false;
  let sessionToken = null;
  let violationCount = 0;
  let maxAllowed = 3;
  let lastViolationAt = 0;
  let armedAt = 0;
  let reporting = false;
  let violationEndpoint = '/api/exam/violation';
  let onWarningCallback = null;
  let onTerminatedCallback = null;

  const COOLDOWN_MS = 1500;
  const SHIELD_DURATION_MS = 1800;

  function showPrivacyShield(reason) {
    const shield = document.getElementById('privacy-shield');
    if (!shield) return;
    const msg = shield.querySelector('[data-shield-msg]');
    if (msg) msg.textContent = reason || 'Screenshots and screen capture are disabled during Proctor Mode.';
    shield.hidden = false;
    setTimeout(() => {
      shield.hidden = true;
    }, SHIELD_DURATION_MS);
  }

  function renderWatermark(student) {
    const container = document.getElementById('proctor-watermark');
    if (!container || !student) return;
    const label = `${student.name} • ${student.email}`;
    const fragments = [];
    for (let i = 0; i < 18; i += 1) {
      const span = document.createElement('span');
      span.textContent = label;
      fragments.push(span);
    }
    container.replaceChildren(...fragments);
  }

  async function reportViolation(reason) {
    if (!active || !sessionToken || reporting) return;
    const now = Date.now();
    if (now < armedAt || now - lastViolationAt < COOLDOWN_MS) return;

    lastViolationAt = now;
    reporting = true;
    try {
      const res = await fetch(violationEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionToken, reason })
      });
      const data = await res.json();
      if (!res.ok) return;

      if (typeof data.violations === 'number') {
        violationCount = data.violations;
      }
      if (data.terminated) {
        stop();
        if (onTerminatedCallback) onTerminatedCallback(data);
      } else if (!data.alreadyCompleted && onWarningCallback) {
        onWarningCallback(data);
      }
    } catch {
      // Fallback local increment if temporarily offline so user still sees strict warning
      violationCount += 1;
      if (violationCount > maxAllowed) {
        stop();
        if (onTerminatedCallback) {
          onTerminatedCallback({ terminated: true, violations: violationCount, totalScore: 0 });
        }
      } else if (onWarningCallback) {
        onWarningCallback({ terminated: false, violations: violationCount, maxAllowed });
      }
    } finally {
      reporting = false;
    }
  }

  function handleVisibilityChange() {
    if (!active) return;
    if (document.visibilityState === 'hidden') {
      reportViolation('Switched browser tab, minimized browser, or switched mobile app');
    }
  }

  function handleWindowBlur() {
    if (!active) return;
    // Do not trigger false violation when opening a native <select> dropdown in Part 1
    if (document.activeElement && document.activeElement.tagName === 'SELECT') {
      return;
    }
    setTimeout(() => {
      if (!active) return;
      if (document.activeElement && document.activeElement.tagName === 'SELECT') return;
      if (!document.hasFocus()) {
        reportViolation('Left exam window or switched to another application');
      }
    }, 120);
  }

  function handlePageHide() {
    if (!active) return;
    // Use sendBeacon as best-effort when mobile OS backgrounds/closes page
    if (navigator.sendBeacon && sessionToken) {
      const now = Date.now();
      if (now >= armedAt && now - lastViolationAt >= COOLDOWN_MS) {
        lastViolationAt = now;
        const blob = new Blob(
          [JSON.stringify({ sessionToken, reason: 'Page hidden or app backgrounded' })],
          { type: 'application/json' }
        );
        navigator.sendBeacon(violationEndpoint, blob);
      }
    }
  }

  function blockEvent(e) {
    if (!active) return;
    e.preventDefault();
  }

  function handleSelectStart(e) {
    if (!active) return;
    // Allow cursor selection only inside answer textareas
    if (e.target && e.target.tagName === 'TEXTAREA') return;
    e.preventDefault();
  }

  function handleKeyDown(e) {
    if (!active) return;
    const key = (e.key || '').toLowerCase();
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'PrintScreen' || e.keyCode === 44) {
      e.preventDefault();
      showPrivacyShield('PrintScreen blocked! Screenshots are strictly prohibited.');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText('').catch(() => {});
      }
      return;
    }

    // Block Mac screenshot shortcuts (Cmd+Shift+3/4/5) & Windows Snipping (Win+Shift+S / Ctrl+Shift+S)
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's', 'i', 'j', 'c'].includes(key)) {
      e.preventDefault();
      showPrivacyShield('Screen capture / developer shortcut blocked during exam.');
      return;
    }

    // Block copy, cut, paste, print, save, view-source, F12
    if (e.key === 'F12' || (mod && ['c', 'x', 'v', 'p', 's', 'u', 'a'].includes(key))) {
      // Allow Ctrl+A inside textarea only
      if (mod && key === 'a' && e.target?.tagName === 'TEXTAREA') return;
      e.preventDefault();
      if (key === 'p' || key === 's') {
        showPrivacyShield('Saving or printing exam pages is prohibited.');
      }
    }
  }

  function handleKeyUp(e) {
    if (!active) return;
    if (e.key === 'PrintScreen' || e.keyCode === 44) {
      showPrivacyShield('Screenshot attempt detected and blocked.');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText('').catch(() => {});
      }
    }
  }

  async function tryFullscreen() {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      try {
        await el.requestFullscreen();
      } catch {
        // Mobile Safari or user settings may decline fullscreen; proctor still works via visibility/blur
      }
    }
  }

  function start({ token, student, initialViolations = 0, limit = 3, endpoint = '/api/exam/violation', onWarning, onTerminated }) {
    sessionToken = token;
    violationCount = initialViolations;
    maxAllowed = limit;
    violationEndpoint = endpoint;
    onWarningCallback = onWarning;
    onTerminatedCallback = onTerminated;
    active = true;
    armedAt = Date.now() + 1200; // Grace period while transitioning UI / fullscreen

    document.body.classList.add('proctor-locked');
    renderWatermark(student);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('contextmenu', blockEvent);
    document.addEventListener('copy', blockEvent);
    document.addEventListener('cut', blockEvent);
    document.addEventListener('paste', blockEvent);
    document.addEventListener('dragstart', blockEvent);
    document.addEventListener('selectstart', handleSelectStart);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);

    tryFullscreen();
  }

  function stop() {
    active = false;
    document.body.classList.remove('proctor-locked');

    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('blur', handleWindowBlur);
    window.removeEventListener('pagehide', handlePageHide);
    document.removeEventListener('contextmenu', blockEvent);
    document.removeEventListener('copy', blockEvent);
    document.removeEventListener('cut', blockEvent);
    document.removeEventListener('paste', blockEvent);
    document.removeEventListener('dragstart', blockEvent);
    document.removeEventListener('selectstart', handleSelectStart);
    document.removeEventListener('keydown', handleKeyDown, true);
    document.removeEventListener('keyup', handleKeyUp, true);

    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  return {
    start,
    stop,
    tryFullscreen,
    getViolationCount: () => violationCount
  };
})();
