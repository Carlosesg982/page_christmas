(() => {
  'use strict';

  const els = {
    canvas: document.getElementById('fx-canvas'),
    targetYear: document.getElementById('target-year'),
    targetDateLabel: document.getElementById('target-date-label'),
    countdownSection: document.getElementById('countdown-section'),
    celebrationSection: document.getElementById('celebration-section'),
    days: document.getElementById('cd-days'),
    hours: document.getElementById('cd-hours'),
    minutes: document.getElementById('cd-minutes'),
    seconds: document.getElementById('cd-seconds'),
    daysLabel: document.getElementById('cd-days-label'),
    hoursLabel: document.getElementById('cd-hours-label'),
    minutesLabel: document.getElementById('cd-minutes-label'),
    secondsLabel: document.getElementById('cd-seconds-label'),
    launchBtn: document.getElementById('launch-fireworks-btn'),
    toggleFxBtn: document.getElementById('toggle-fx-btn'),
    androidSection: document.getElementById('android-install-section'),
    androidBtn: document.getElementById('android-install-btn'),
    installedBadge: document.getElementById('installed-badge'),
    installDialog: document.getElementById('install-help-dialog'),
    closeDialogBtn: document.getElementById('close-install-dialog-btn'),
    confirmDialogBtn: document.getElementById('confirm-install-dialog-btn'),
    inAppTip: document.getElementById('inapp-browser-tip')
  };

  let isChristmasDay = false;
  let lastRendered = { d: '', h: '', m: '', s: '', year: '', isXmas: null };

  // =========================================================================
  // 1. Cuenta regresiva dinámica al próximo 25 de diciembre (00:00:00 local)
  // =========================================================================
  function getChristmasState(now) {
    const year = now.getFullYear();
    const month = now.getMonth();
    const day = now.getDate();

    if (month === 11 && day === 25) {
      return {
        isChristmas: true,
        targetYear: year,
        targetDate: new Date(year, 11, 25, 0, 0, 0)
      };
    }

    const targetYear = month === 11 && day > 25 ? year + 1 : year;
    return {
      isChristmas: false,
      targetYear,
      targetDate: new Date(targetYear, 11, 25, 0, 0, 0)
    };
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function setUnitText(el, labelEl, value, singular, plural) {
    const formatted = pad2(value);
    if (el.textContent !== formatted) {
      el.textContent = formatted;
    }
    const unitLabel = value === 1 ? singular : plural;
    if (labelEl.textContent !== unitLabel) {
      labelEl.textContent = unitLabel;
    }
  }

  function updateCountdown() {
    const now = new Date();
    const state = getChristmasState(now);
    isChristmasDay = state.isChristmas;

    const yearText = String(state.targetYear);
    if (lastRendered.year !== yearText) {
      lastRendered.year = yearText;
      els.targetYear.textContent = yearText;
      els.targetDateLabel.textContent = state.isChristmas
        ? `Hoy es 25 de diciembre de ${yearText}`
        : `Falta poco para el 25 de diciembre de ${yearText}`;
    }

    if (lastRendered.isXmas !== state.isChristmas) {
      lastRendered.isXmas = state.isChristmas;
      els.countdownSection.hidden = state.isChristmas;
      els.celebrationSection.hidden = !state.isChristmas;
      els.targetDateLabel.textContent = state.isChristmas
        ? `Hoy celebramos la Navidad ${yearText}`
        : `Falta poco para el 25 de diciembre de ${yearText}`;
    }

    if (state.isChristmas) {
      return;
    }

    const diffMs = Math.max(0, state.targetDate.getTime() - now.getTime());
    const totalSeconds = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    setUnitText(els.days, els.daysLabel, days, 'Día', 'Días');
    setUnitText(els.hours, els.hoursLabel, hours, 'Hora', 'Horas');
    setUnitText(els.minutes, els.minutesLabel, minutes, 'Minuto', 'Minutos');
    setUnitText(els.seconds, els.secondsLabel, seconds, 'Segundo', 'Segundos');
  }

  updateCountdown();
  setInterval(updateCountdown, 250);

  // =========================================================================
  // 2. Motor de Fuegos Artificiales Navideños y Nieve (<canvas id="fx-canvas">)
  // =========================================================================
  const ctx = els.canvas.getContext('2d');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let userPaused = reducedMotionQuery.matches;
  let rafId = null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastFrameTime = 0;
  let autoLaunchTimer = 0;
  let resizeTimer = null;

  const CHRISTMAS_COLORS = {
    ruby: '#ff4252',
    gold: '#ffd166',
    emerald: '#2ec4b6',
    snow: '#f8fbff',
    ice: '#8ce0ff',
    warmGold: '#ffe799'
  };

  const snowflakes = [];
  const rockets = [];
  const particles = [];

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    els.canvas.width = Math.floor(width * dpr);
    els.canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initSnow();
  }

  function initSnow() {
    const targetCount = Math.min(110, Math.max(40, Math.floor((width * height) / 14000)));
    snowflakes.length = 0;
    for (let i = 0; i < targetCount; i++) {
      const depth = rand(0.35, 1);
      snowflakes.push({
        x: rand(0, width),
        y: rand(0, height),
        r: rand(1.1, 3.2) * depth,
        speedY: rand(18, 46) * depth,
        driftAmp: rand(8, 22) * depth,
        driftFreq: rand(0.6, 1.5),
        phase: rand(0, Math.PI * 2),
        alpha: rand(0.35, 0.85) * depth
      });
    }
  }

  function addParticle(opts) {
    if (particles.length > 900) return;
    particles.push({
      x: opts.x,
      y: opts.y,
      vx: opts.vx,
      vy: opts.vy,
      color: opts.color,
      size: opts.size || rand(1.6, 2.8),
      alpha: 1,
      decay: opts.decay || rand(0.55, 0.9),
      gravity: opts.gravity ?? 42,
      drag: opts.drag ?? 0.985,
      twinkle: opts.twinkle || false,
      trail: opts.trail || false,
      prevX: opts.x,
      prevY: opts.y
    });
  }

  function explodeChristmasPattern(x, y, patternIndex) {
    const pattern = patternIndex ?? Math.floor(Math.random() * 4);

    if (pattern === 0) {
      // 1. Estrella de Navidad (5 puntas dorada y blanca)
      const spikes = 5;
      const total = 70;
      for (let i = 0; i < total; i++) {
        const t = (i / total) * Math.PI * 2;
        const starFactor = Math.cos(spikes * t);
        const speed = 135 + 95 * Math.pow(Math.max(0, starFactor), 1.4);
        const jitter = rand(0.92, 1.08);
        addParticle({
          x,
          y,
          vx: Math.cos(t - Math.PI / 2) * speed * jitter,
          vy: Math.sin(t - Math.PI / 2) * speed * jitter,
          color: i % 3 === 0 ? CHRISTMAS_COLORS.snow : CHRISTMAS_COLORS.gold,
          size: rand(2, 3.2),
          decay: rand(0.58, 0.78),
          gravity: 34,
          drag: 0.982,
          twinkle: true
        });
      }
    } else if (pattern === 1) {
      // 2. Corona Navideña (doble anillo rojo rubí y verde esmeralda con chispas doradas)
      const outerCount = 52;
      for (let i = 0; i < outerCount; i++) {
        const angle = (i / outerCount) * Math.PI * 2;
        const speed = rand(165, 190);
        addParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: i % 2 === 0 ? CHRISTMAS_COLORS.ruby : CHRISTMAS_COLORS.emerald,
          size: rand(2.2, 3.4),
          decay: rand(0.55, 0.76),
          gravity: 38,
          drag: 0.98
        });
      }
      const innerCount = 26;
      for (let i = 0; i < innerCount; i++) {
        const angle = (i / innerCount) * Math.PI * 2 + 0.1;
        const speed = rand(90, 118);
        addParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: CHRISTMAS_COLORS.gold,
          size: rand(1.8, 2.7),
          decay: rand(0.62, 0.88),
          gravity: 30,
          drag: 0.984,
          twinkle: true
        });
      }
    } else if (pattern === 2) {
      // 3. Cascada Dorada (trazos largos con destellos parpadeantes)
      const count = 68;
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        const speed = rand(65, 220);
        addParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          color: i % 4 === 0 ? CHRISTMAS_COLORS.warmGold : CHRISTMAS_COLORS.gold,
          size: rand(1.8, 2.8),
          decay: rand(0.36, 0.56),
          gravity: 78,
          drag: 0.976,
          twinkle: true,
          trail: true
        });
      }
    } else {
      // 4. Copo de Nieve (explosión simétrica de 6 brazos azul hielo y plata)
      const arms = 6;
      for (let a = 0; a < arms; a++) {
        const baseAngle = (a / arms) * Math.PI * 2;
        for (let seg = 1; seg <= 9; seg++) {
          const speed = seg * 24;
          addParticle({
            x,
            y,
            vx: Math.cos(baseAngle) * speed,
            vy: Math.sin(baseAngle) * speed,
            color: seg % 2 === 0 ? CHRISTMAS_COLORS.ice : CHRISTMAS_COLORS.snow,
            size: rand(1.8, 2.9),
            decay: rand(0.55, 0.78),
            gravity: 24,
            drag: 0.984,
            twinkle: true
          });

          if (seg === 5 || seg === 7) {
            for (const branchOffset of [-0.42, 0.42]) {
              const bAngle = baseAngle + branchOffset;
              const bSpeed = speed * 0.86;
              addParticle({
                x,
                y,
                vx: Math.cos(bAngle) * bSpeed,
                vy: Math.sin(bAngle) * bSpeed,
                color: CHRISTMAS_COLORS.ice,
                size: 2,
                decay: rand(0.6, 0.82),
                gravity: 24,
                drag: 0.984
              });
            }
          }
        }
      }
    }
  }

  function launchRocket(targetX, targetY, patternIndex) {
    if (rockets.length > 14) return;
    const tx = targetX ?? rand(width * 0.14, width * 0.86);
    const ty = targetY ?? rand(height * 0.12, height * 0.44);
    const startX = tx + rand(-width * 0.08, width * 0.08);
    const startY = height + 10;
    const duration = rand(0.55, 0.85);
    const palette = [
      CHRISTMAS_COLORS.ruby,
      CHRISTMAS_COLORS.gold,
      CHRISTMAS_COLORS.emerald,
      CHRISTMAS_COLORS.ice
    ];

    rockets.push({
      x: startX,
      y: startY,
      prevX: startX,
      prevY: startY,
      vx: (tx - startX) / duration,
      vy: (ty - startY) / duration,
      targetY: ty,
      color: palette[Math.floor(Math.random() * palette.length)],
      patternIndex
    });
  }

  function launchFestiveSalvo() {
    if (userPaused) {
      userPaused = false;
      syncFxButton();
      startAnimationLoop();
    }

    const spots = [
      { x: width * 0.24, y: height * 0.24, p: 0 },
      { x: width * 0.5, y: height * 0.17, p: 1 },
      { x: width * 0.76, y: height * 0.25, p: 3 },
      { x: width * 0.38, y: height * 0.31, p: 2 }
    ];

    spots.forEach((spot, idx) => {
      setTimeout(() => {
        if (!document.hidden && !userPaused) {
          launchRocket(spot.x, spot.y, spot.p);
        }
      }, idx * 140);
    });
  }

  function stepAnimation(timestamp) {
    if (userPaused || document.hidden) {
      rafId = null;
      return;
    }

    if (!lastFrameTime) lastFrameTime = timestamp;
    const dt = Math.min(0.04, Math.max(0.001, (timestamp - lastFrameTime) / 1000));
    lastFrameTime = timestamp;

    ctx.clearRect(0, 0, width, height);

    // Nieve navideña
    ctx.save();
    for (let i = 0; i < snowflakes.length; i++) {
      const flake = snowflakes[i];
      flake.y += flake.speedY * dt;
      flake.phase += flake.driftFreq * dt;
      const drawX = flake.x + Math.sin(flake.phase) * flake.driftAmp;

      if (flake.y > height + 8) {
        flake.y = -8;
        flake.x = rand(0, width);
      }

      ctx.beginPath();
      ctx.arc(drawX, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(248, 251, 255, ${flake.alpha})`;
      ctx.fill();
    }
    ctx.restore();

    // Lanzamiento automático periódico
    autoLaunchTimer += dt;
    const launchInterval = isChristmasDay ? 1.15 : 2.35;
    if (autoLaunchTimer >= launchInterval) {
      autoLaunchTimer = 0;
      launchRocket();
      if (isChristmasDay && Math.random() < 0.55) {
        launchRocket();
      }
    }

    // Cohetes y partículas con mezcla aditiva
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.prevX = r.x;
      r.prevY = r.y;
      r.x += r.vx * dt;
      r.y += r.vy * dt;

      ctx.beginPath();
      ctx.moveTo(r.prevX, r.prevY);
      ctx.lineTo(r.x, r.y);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = CHRISTMAS_COLORS.snow;
      ctx.fill();

      if (r.y <= r.targetY) {
        explodeChristmasPattern(r.x, r.y, r.patternIndex);
        rockets.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.prevX = p.x;
      p.prevY = p.y;

      const dragPow = Math.pow(p.drag, dt * 60);
      p.vx *= dragPow;
      p.vy = p.vy * dragPow + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha -= p.decay * dt;

      if (p.alpha <= 0.02) {
        particles.splice(i, 1);
        continue;
      }

      const flicker = p.twinkle ? rand(0.55, 1) : 1;
      ctx.globalAlpha = Math.max(0, p.alpha * flicker);

      if (p.trail) {
        ctx.beginPath();
        ctx.moveTo(p.prevX, p.prevY);
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
    }

    ctx.restore();
    rafId = requestAnimationFrame(stepAnimation);
  }

  function startAnimationLoop() {
    if (rafId !== null || userPaused || document.hidden) return;
    lastFrameTime = 0;
    rafId = requestAnimationFrame(stepAnimation);
  }

  function stopAnimationLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function syncFxButton() {
    if (!els.toggleFxBtn) return;
    els.toggleFxBtn.textContent = userPaused ? 'Reanudar animaciones' : 'Pausar animaciones';
    els.toggleFxBtn.setAttribute('aria-pressed', String(userPaused));
  }

  if (els.toggleFxBtn) {
    els.toggleFxBtn.addEventListener('click', () => {
      userPaused = !userPaused;
      syncFxButton();
      if (userPaused) {
        stopAnimationLoop();
        ctx.clearRect(0, 0, width, height);
      } else {
        startAnimationLoop();
      }
    });
  }

  if (els.launchBtn) {
    els.launchBtn.addEventListener('click', launchFestiveSalvo);
  }

  document.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (event.target.closest('button, a, dialog, .hero-card')) return;
    if (userPaused) {
      userPaused = false;
      syncFxButton();
      startAnimationLoop();
    }
    launchRocket(event.clientX, Math.min(event.clientY, height * 0.72));
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAnimationLoop();
    } else if (!userPaused) {
      startAnimationLoop();
    }
  });

  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeCanvas, 150);
  });

  resizeCanvas();
  syncFxButton();
  if (!userPaused) {
    startAnimationLoop();
    setTimeout(() => {
      if (!document.hidden && !userPaused) {
        launchRocket(width * 0.32, height * 0.24, 0);
        launchRocket(width * 0.68, height * 0.22, 1);
      }
    }, 450);
  }

  // =========================================================================
  // 3. Detección de Android e Instalación PWA
  // =========================================================================
  let deferredPrompt = null;

  function isAndroidDevice() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('test-android') === '1') {
      return true;
    }
    if (navigator.userAgentData && navigator.userAgentData.platform === 'Android') {
      return true;
    }
    return /android/i.test(navigator.userAgent || '');
  }

  function isStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function isInAppBrowser() {
    const ua = navigator.userAgent || '';
    return /(WhatsApp|Instagram|FBAN|FBAV|Line\/|TikTok|BytedanceWebview|musical_ly)/i.test(ua);
  }

  function showInstalledState() {
    els.androidSection.hidden = true;
    els.installedBadge.hidden = false;
    if (els.installDialog.open) {
      els.installDialog.close();
    }
  }

  if (isAndroidDevice() && !isStandalone()) {
    els.androidSection.hidden = false;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (isAndroidDevice() && !isStandalone()) {
      els.androidSection.hidden = false;
    }
  });

  els.androidBtn.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try {
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (choice && choice.outcome === 'accepted') {
          showInstalledState();
        }
      } catch {
        deferredPrompt = null;
      }
      return;
    }

    els.inAppTip.hidden = !isInAppBrowser();
    if (typeof els.installDialog.showModal === 'function') {
      els.installDialog.showModal();
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    showInstalledState();
  });

  function closeInstallDialog() {
    if (els.installDialog.open) {
      els.installDialog.close();
    }
  }

  els.closeDialogBtn.addEventListener('click', closeInstallDialog);
  els.confirmDialogBtn.addEventListener('click', closeInstallDialog);
  els.installDialog.addEventListener('click', (event) => {
    if (event.target === els.installDialog) {
      closeInstallDialog();
    }
  });

  // =========================================================================
  // 4. Registro del Service Worker
  // =========================================================================
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silencioso si el entorno restringe SW (ej. file://)
      });
    });
  }
})();
