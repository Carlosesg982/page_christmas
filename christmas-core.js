(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChristmasCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FIREWORK_BURST_CONFIG = {
    rocketBurstScale: 1.45,
    tapBurstScale: 1.52,
    salvoLeadBurstScale: 1.58,
    maxParticles: 900,
    flash: {
      initialRadius: 6,
      maxRadiusBase: 68,
      alpha: 0.95,
      alphaDecay: 0.072,
      growthFactor: 0.25
    },
    spark: {
      countMin: 74,
      countMax: 98,
      countScaleDivisor: 1.35,
      countScaleMin: 0.85,
      countScaleMax: 1.25,
      speedMin: 2.4,
      speedMax: 8.6,
      speedScaleDivisor: 1.15,
      drag: 0.974,
      gravity: 0.062,
      decayMin: 0.0095,
      decayMax: 0.0185,
      sizeMin: 2.2,
      sizeMax: 4.1,
      lineWidthBonus: 0.8,
      shadowBlur: 11,
      coreRadiusFactor: 0.48
    },
    glitter: {
      countMin: 24,
      countMax: 32,
      countScaleDivisor: 1.35,
      speedMin: 1.1,
      speedMax: 4.2,
      speedScaleDivisor: 1.15,
      sizeMin: 1.4,
      sizeMax: 2.5,
      decayMin: 0.012,
      decayMax: 0.022,
      gravity: 0.042,
      drag: 0.964,
      color: '#FFF5C0'
    },
    rocket: {
      lineWidth: 3.5,
      headRadius: 3.2
    }
  };

  function isChristmasDay(date = new Date()) {
    return date.getMonth() === 11 && date.getDate() === 25;
  }

  function getNextChristmasTarget(now = new Date()) {
    if (isChristmasDay(now)) {
      return new Date(now.getFullYear(), 11, 25, 0, 0, 0, 0);
    }
    if (now.getMonth() === 11 && now.getDate() > 25) {
      return new Date(now.getFullYear() + 1, 11, 25, 0, 0, 0, 0);
    }
    return new Date(now.getFullYear(), 11, 25, 0, 0, 0, 0);
  }

  function getChristmasState(now = new Date()) {
    const isChristmas = isChristmasDay(now);

    if (isChristmas) {
      return {
        isChristmas: true,
        year: now.getFullYear(),
        targetDate: new Date(now.getFullYear(), 11, 25, 0, 0, 0, 0),
        diffMs: 0,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0
      };
    }

    const targetDate = getNextChristmasTarget(now);
    const year = targetDate.getFullYear();
    const diffMs = Math.max(0, targetDate.getTime() - now.getTime());
    const totalSeconds = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return {
      isChristmas: false,
      year,
      targetDate,
      diffMs,
      days,
      hours,
      minutes,
      seconds
    };
  }

  function canLaunchFireworks({
    now = new Date(),
    allowOutsideChristmas = false,
    reducedMotion = false,
    animationsPaused = false,
    pageHidden = false
  } = {}) {
    if (reducedMotion || animationsPaused || pageHidden) {
      return false;
    }
    if (allowOutsideChristmas) {
      return true;
    }
    return isChristmasDay(now);
  }

  function getResponsiveBurstScale(baseScale, viewportWidth) {
    const safeWidth =
      typeof viewportWidth === 'number' && Number.isFinite(viewportWidth) && viewportWidth > 0
        ? viewportWidth
        : 1024;
    const viewportFactor = safeWidth >= 768 ? 1 : Math.max(0.82, safeWidth / 768);
    return baseScale * viewportFactor;
  }

  return {
    FIREWORK_BURST_CONFIG,
    isChristmasDay,
    getNextChristmasTarget,
    getChristmasState,
    canLaunchFireworks,
    getResponsiveBurstScale
  };
});
