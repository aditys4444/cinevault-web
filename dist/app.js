/**
 * CineVault — Official Distribution Interactive Logic
 */

const APP_CONFIG = {
  version: '3.2.5',
  sizeMB: '5.2 MB',
  sha256: '0A86F94552FC7C03963E44323C3E545A9D2E4AC504C4EB166F3355C800ED330D',
  apkPath: 'downloads/CineVault.apk',
  websiteUrl: 'https://www.cinevaultapk.online/',
  smartlinkUrl: 'https://ardance.org/4/15f68818f84e32dbc91d7753325d58f3',
  popunderKey: '6200c6b187e02f7a5a068d645a95210d',
  socialBarUrl: 'https://bellnewyork.org/14/988d7689cdda3ab4adffabef912612e1',
  popunderTimeoutMs: 15 * 1000,
};

let socialBarInjected = false;
function scheduleAdsterraSocialBar() {
  if (socialBarInjected) return;
  let triggered = false;
  function inject() {
    if (triggered) return;
    triggered = true;
    socialBarInjected = true;
    window.removeEventListener('scroll', onScrollTrigger);
    if (document.querySelector(`script[src="${APP_CONFIG.socialBarUrl}"]`)) return;
    const s = document.createElement('script');
    s.async = true;
    s.setAttribute('data-cfasync', 'false');
    s.src = APP_CONFIG.socialBarUrl;
    (document.body || document.documentElement).appendChild(s);
  }
  function onScrollTrigger() {
    if (window.scrollY > 90) {
      setTimeout(inject, 150);
    }
  }
  window.addEventListener('scroll', onScrollTrigger, { passive: true });
  setTimeout(inject, 2000);
}

let downloadGateStep = 0; // 0 = 1st click opens ad, 1 = 2nd click starts APK download
let gateResetTimer = null;
let lastGateAdvanceAt = 0;
let lastAdTriggeredAt = 0;
let overlayPressState = null;

function hasPopunderOverlay() {
  return !!document.querySelector('[style*="--rdata"]');
}

function setOverlayPassThrough(passThrough) {
  if (document.body) {
    if (passThrough) {
      document.body.setAttribute('data-cv-dl-ready', 'true');
    } else {
      document.body.removeAttribute('data-cv-dl-ready');
    }
  }
  document.querySelectorAll('[style*="--rdata"]').forEach((el) => {
    el.style.pointerEvents = passThrough ? 'none' : '';
  });
}

function canTriggerAd(now) {
  return now - lastAdTriggeredAt >= APP_CONFIG.popunderTimeoutMs;
}

function isAdsterraOverlayTarget(el) {
  if (!(el instanceof Element)) return false;
  if (el.closest('[style*="--rdata"]')) return true;
  if (el.tagName === 'A' && el.parentElement) {
    const pStyle = el.parentElement.style;
    if (pStyle && (pStyle.getPropertyValue('--rdata') || Number(pStyle.zIndex) >= 2147483000)) {
      return true;
    }
  }
  return false;
}

function extractEventPoint(e) {
  if (e.changedTouches && e.changedTouches.length > 0) {
    return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  }
  if (e.touches && e.touches.length > 0) {
    return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  return { x: e.clientX, y: e.clientY };
}

function findTriggerButtonAtPoint(x, y) {
  if (typeof x !== 'number' || typeof y !== 'number' || (x === 0 && y === 0)) return null;
  const buttons = document.querySelectorAll('.trigger-download');
  for (const btn of buttons) {
    const r = btn.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6) {
      return btn;
    }
  }
  return null;
}

function trackApkDownload() {
  if (typeof gtag === 'function') {
    gtag('event', 'apk_download', {
      event_category: 'Downloads',
      event_label: `CineVault v${APP_CONFIG.version} APK`,
      value: 1,
    });
  }
}

function triggerNativeApkDownload() {
  const a = document.createElement('a');
  a.href = APP_CONFIG.apkPath;
  a.download = 'CineVault.apk';
  a.type = 'application/vnd.android.package-archive';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function scheduleGateReset(delayMs) {
  if (gateResetTimer) clearTimeout(gateResetTimer);
  gateResetTimer = setTimeout(() => {
    downloadGateStep = 0;
    setOverlayPassThrough(false);
  }, delayMs);
}

function completeApkDownload(now, triggerNativeFallback = false) {
  trackApkDownload();
  downloadGateStep = 2;
  lastGateAdvanceAt = now;
  setOverlayPassThrough(true);
  scheduleGateReset(APP_CONFIG.popunderTimeoutMs);

  if (triggerNativeFallback) {
    triggerNativeApkDownload();
  }
}

function openSmartlinkTab(now) {
  if (!canTriggerAd(now)) return false;
  lastAdTriggeredAt = now;
  try {
    window.open(APP_CONFIG.smartlinkUrl, '_blank', 'noopener,noreferrer');
    return true;
  } catch {
    return false;
  }
}

function advanceGateFromOverlay(now, allowFallbackDownload = false) {
  if (now - lastGateAdvanceAt < 450) return;
  if (downloadGateStep === 0) {
    downloadGateStep = 1;
    lastGateAdvanceAt = now;
    lastAdTriggeredAt = now;
    setTimeout(() => setOverlayPassThrough(true), 60);
  } else {
    completeApkDownload(now, allowFallbackDownload);
  }
}

function recordOverlayPress(e) {
  const target = e.target;
  if (!(target instanceof Element) || !isAdsterraOverlayTarget(target)) return;
  const { x, y } = extractEventPoint(e);
  overlayPressState = {
    ts: Date.now(),
    x,
    y,
    overDownloadBtn: !!findTriggerButtonAtPoint(x, y),
  };
}

function resolveOverlayRelease(e) {
  if (!overlayPressState) return;
  const now = Date.now();
  const state = overlayPressState;
  overlayPressState = null;
  if (now - state.ts > 1800) return;
  const { x, y } = extractEventPoint(e);
  const hitDownload = state.overDownloadBtn || !!findTriggerButtonAtPoint(x, y) || !!findTriggerButtonAtPoint(state.x, state.y);
  if (hitDownload) {
    if (downloadGateStep === 0) {
      advanceGateFromOverlay(now, false);
    }
  } else {
    lastAdTriggeredAt = now;
  }
}

document.addEventListener('mousedown', recordOverlayPress, true);
document.addEventListener('touchstart', recordOverlayPress, { capture: true, passive: true });
document.addEventListener('mouseup', resolveOverlayRelease, true);
document.addEventListener('touchend', resolveOverlayRelease, { capture: true, passive: true });

// Capture-phase site-wide click listener with shared 15s ad cooldown:
// - Clicking anywhere on the site triggers an ad if 15s cooldown has passed and no --rdata popunder overlay handled it.
// - Never changes button colors/labels and never displays any bottom popup.
// - Download button Tap 1 opens ad -> returning Tap 2 starts native CineVault.apk download across all devices.
document.addEventListener(
  'click',
  (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const now = Date.now();

    if (isAdsterraOverlayTarget(target)) {
      const underlyingBtn = findTriggerButtonAtPoint(e.clientX, e.clientY);
      if (underlyingBtn) {
        if (now - lastGateAdvanceAt < 450) return;
        if (downloadGateStep === 0) {
          advanceGateFromOverlay(now, false);
        } else {
          e.preventDefault();
          e.stopPropagation();
          completeApkDownload(now, true);
        }
      } else {
        lastAdTriggeredAt = now;
      }
      return;
    }

    const btn = target.closest('.trigger-download');
    if (btn) {
      if (now - lastGateAdvanceAt < 450) {
        e.preventDefault();
        return;
      }

      if (downloadGateStep === 0 && (!hasPopunderOverlay() && canTriggerAd(now))) {
        e.preventDefault();
        openSmartlinkTab(now);
        advanceGateFromOverlay(now, false);
        return;
      }

      // Tap 2 (or Tap 1 if site-wide 15s ad cooldown already fired within the last 15s): download APK natively
      completeApkDownload(now, false);
      return;
    }

    // Any other click anywhere on the website triggers Smartlink if Popunder overlay isn't active and 15s cooldown elapsed
    const activeOverlay = hasPopunderOverlay();
    if ((!activeOverlay || downloadGateStep === 1) && canTriggerAd(now)) {
      openSmartlinkTab(now);
    }
  },
  true
);

function initCineVaultUi() {

  function syncVersionDom(version, sizeMB, sha256) {
    if (version) {
      document.querySelectorAll('[data-app-version]').forEach((el) => {
        el.textContent = `v${version}`;
      });
    }
    if (sizeMB) {
      document.querySelectorAll('[data-app-size]').forEach((el) => {
        el.textContent = sizeMB;
      });
    }
    const hashEl = document.getElementById('apkHash');
    if (sha256 && hashEl) {
      hashEl.textContent = sha256;
    }
  }

  fetch('version.json')
    .then((res) => res.json())
    .then((data) => {
      if (!data) return;
      if (data.version || data.latestVersionName) {
        APP_CONFIG.version = data.version || data.latestVersionName;
      }
      if (data.fileSizeMB) {
        APP_CONFIG.sizeMB = data.fileSizeMB;
      }
      if (data.sha256) {
        APP_CONFIG.sha256 = data.sha256;
      }
      syncVersionDom(APP_CONFIG.version, APP_CONFIG.sizeMB, APP_CONFIG.sha256);
    })
    .catch(() => {
      // Retain static fallback constants
    });

  let lastFocusedElement = null;

  // =========================================================================
  // 1. Mobile Navigation Sheet
  // =========================================================================
  const mobileMenuToggle = document.getElementById('mobileMenuToggle');
  const mobileNavDrawer = document.getElementById('mobileNavDrawer');
  const mobileNavLinks = document.querySelectorAll('.mobile-nav-link');

  function openMobileNav() {
    if (!mobileNavDrawer || !mobileMenuToggle) return;
    mobileNavDrawer.classList.add('open');
    mobileNavDrawer.setAttribute('aria-hidden', 'false');
    mobileMenuToggle.classList.add('is-active');
    mobileMenuToggle.setAttribute('aria-expanded', 'true');
    mobileMenuToggle.setAttribute('aria-label', 'Close navigation menu');
  }

  function closeMobileNav() {
    if (!mobileNavDrawer || !mobileMenuToggle) return;
    mobileNavDrawer.classList.remove('open');
    mobileNavDrawer.setAttribute('aria-hidden', 'true');
    mobileMenuToggle.classList.remove('is-active');
    mobileMenuToggle.setAttribute('aria-expanded', 'false');
    mobileMenuToggle.setAttribute('aria-label', 'Open navigation menu');
  }

  if (mobileMenuToggle && mobileNavDrawer) {
    mobileMenuToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      if (mobileNavDrawer.classList.contains('open')) {
        closeMobileNav();
      } else {
        openMobileNav();
      }
    });

    mobileNavLinks.forEach((link) => {
      link.addEventListener('click', () => {
        closeMobileNav();
      });
    });

    document.addEventListener('click', (e) => {
      if (
        mobileNavDrawer.classList.contains('open') &&
        !mobileNavDrawer.contains(e.target) &&
        e.target !== mobileMenuToggle &&
        !mobileMenuToggle.contains(e.target)
      ) {
        closeMobileNav();
      }
    });
  }

  // =========================================================================
  // 2. Showcase Gallery & Swipeable Lightbox
  // =========================================================================
  const deviceCards = Array.from(document.querySelectorAll('.showcase-device-card'));
  const lightboxModal = document.getElementById('lightboxModal');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');
  const closeLightboxBtn = document.getElementById('closeLightboxBtn');
  const lightboxPrevBtn = document.getElementById('lightboxPrevBtn');
  const lightboxNextBtn = document.getElementById('lightboxNextBtn');

  let activeLightboxIndex = 0;
  let lightboxReqId = 0;
  let lightboxOpenedByKeyboard = false;

  function showLightboxAt(index) {
    if (!deviceCards.length || !lightboxImg) return;
    activeLightboxIndex = ((index % deviceCards.length) + deviceCards.length) % deviceCards.length;
    const card = deviceCards[activeLightboxIndex];
    const fullSrc = card.dataset.img;
    const thumbEl = card.querySelector('.showcase-screen-img');
    const thumbSrc = thumbEl ? thumbEl.currentSrc || thumbEl.src : '';
    const caption = card.dataset.caption || '';

    deviceCards.forEach((c, i) => c.classList.toggle('is-highlighted', i === activeLightboxIndex));
    if (lightboxCaption) lightboxCaption.textContent = caption;

    // Show the already-loaded thumbnail immediately, then upgrade seamlessly to full resolution
    const reqId = ++lightboxReqId;
    if (thumbSrc) {
      lightboxImg.src = thumbSrc;
    } else if (fullSrc) {
      lightboxImg.src = fullSrc;
    }

    if (fullSrc && fullSrc !== thumbSrc) {
      const preloader = new Image();
      preloader.onload = () => {
        if (reqId === lightboxReqId) {
          lightboxImg.src = fullSrc;
        }
      };
      preloader.src = fullSrc;
    }
  }

  function openLightbox(index, triggerEl, byKeyboard = false) {
    if (!lightboxModal || !lightboxImg) return;
    lastFocusedElement = triggerEl || document.activeElement;
    lightboxOpenedByKeyboard = byKeyboard;
    showLightboxAt(index);
    lightboxModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (byKeyboard && closeLightboxBtn) {
      closeLightboxBtn.focus();
    } else {
      lightboxModal.setAttribute('tabindex', '-1');
      lightboxModal.focus({ preventScroll: true });
    }
  }

  function closeLightbox() {
    if (!lightboxModal || !lightboxModal.classList.contains('active')) return;
    lightboxModal.classList.remove('active');
    document.body.style.overflow = '';
    if (lightboxOpenedByKeyboard && lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
    lightboxOpenedByKeyboard = false;
  }

  if (lightboxModal) {
    lightboxModal.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        showLightboxAt(activeLightboxIndex - 1);
        return;
      }
      if (e.key === 'ArrowRight') {
        showLightboxAt(activeLightboxIndex + 1);
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = Array.from(
        lightboxModal.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')
      ).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
      if (focusables.length === 0) return;

      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        lastEl.focus();
        e.preventDefault();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        firstEl.focus();
        e.preventDefault();
      }
    });

    let touchStartX = 0;
    let touchStartY = 0;
    lightboxModal.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );

    lightboxModal.addEventListener(
      'touchend',
      (e) => {
        if (e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          showLightboxAt(dx < 0 ? activeLightboxIndex + 1 : activeLightboxIndex - 1);
        }
      },
      { passive: true }
    );

    lightboxModal.addEventListener('click', (e) => {
      if (e.target === lightboxModal) closeLightbox();
    });
  }

  if (lightboxPrevBtn) {
    lightboxPrevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showLightboxAt(activeLightboxIndex - 1);
    });
  }

  if (lightboxNextBtn) {
    lightboxNextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showLightboxAt(activeLightboxIndex + 1);
    });
  }

  deviceCards.forEach((card, index) => {
    card.addEventListener('click', () => openLightbox(index, card, false));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLightbox(index, card, true);
      }
    });
  });

  if (closeLightboxBtn) {
    closeLightboxBtn.addEventListener('click', closeLightbox);
  }

  // Section 3 direct download is handled natively by <a href="downloads/CineVault.apk" download="CineVault.apk"> without UI popups or color changes.

  // Global ESC key closes lightbox or mobile drawer
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (lightboxModal && lightboxModal.classList.contains('active')) {
      closeLightbox();
    } else if (mobileNavDrawer && mobileNavDrawer.classList.contains('open')) {
      closeMobileNav();
      if (mobileMenuToggle) mobileMenuToggle.focus();
    }
  });

  // =========================================================================
  // 4. Shared Clipboard Copy Helper (Fire TV URL, SHA-256 Checksum, etc.)
  // =========================================================================
  async function copyTextInline(text, btn) {
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const tempInput = document.createElement('textarea');
        tempInput.value = text;
        tempInput.style.position = 'fixed';
        tempInput.style.opacity = '0';
        document.body.appendChild(tempInput);
        tempInput.select();
        copied = document.execCommand('copy');
        document.body.removeChild(tempInput);
      } catch {
        copied = false;
      }
    }

    const btnSpan = btn.querySelector('span');
    if (btnSpan) {
      const orig = btnSpan.textContent;
      btnSpan.textContent = 'Copied!';
      setTimeout(() => {
        btnSpan.textContent = orig;
      }, 2000);
    }
  }

  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetEl = document.getElementById(btn.dataset.copyTarget);
      if (!targetEl) return;
      const rawText = targetEl.textContent.trim();
      const prefix = btn.dataset.copyPrefix || '';
      const textToCopy = prefix && !rawText.startsWith('http') ? `${prefix}${rawText}` : rawText;
      copyTextInline(textToCopy, btn);
    });
  });

  const copyFirestickBtn = document.getElementById('copyFirestickUrlBtn');
  const firestickUrl = document.getElementById('firestickUrl');
  if (copyFirestickBtn && firestickUrl && !copyFirestickBtn.hasAttribute('data-copy-target')) {
    copyFirestickBtn.addEventListener('click', () => {
      const rawText = firestickUrl.textContent.trim();
      const urlText = rawText.startsWith('http') ? rawText : `https://${rawText}`;
      copyTextInline(urlText, copyFirestickBtn);
    });
  }

  // =========================================================================
  // 5. Header Elevation Observer
  // =========================================================================
  const headerWrapper = document.getElementById('headerWrapper');
  const heroCtaRow = document.querySelector('.hero-cta-row, .subpage-head');

  if (headerWrapper && heroCtaRow && 'IntersectionObserver' in window) {
    const heroObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const isPastHero = !entry.isIntersecting && entry.boundingClientRect.top < 0;
          headerWrapper.classList.toggle('is-scrolled', isPastHero);
        });
      },
      { threshold: 0.1 }
    );
    heroObserver.observe(heroCtaRow);
  }

  // =========================================================================
  // 6. Telegram Community Links & Mobile Deep-Link Intent
  // =========================================================================
  const telegramBtns = document.querySelectorAll(
    '.btn-nav-telegram, .btn-hero-telegram, .mobile-nav-telegram, .footer-link[href*="telegram"]'
  );
  telegramBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (typeof gtag === 'function') {
        gtag('event', 'telegram_click', {
          event_category: 'Community',
          event_label: 'CineVault Telegram Channel',
        });
      }
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        setTimeout(() => {
          window.location.href = 'tg://join?invite=0nZRFagm4wU1MDll';
        }, 50);
      }
    });
  });

  // =========================================================================
  // 7. Accessible FAQ Accordion
  // =========================================================================
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach((item) => {
    const questionBtn = item.querySelector('.faq-question');
    if (!questionBtn) return;

    questionBtn.addEventListener('click', () => {
      const isActive = item.classList.contains('active');

      faqItems.forEach((other) => {
        if (other !== item) {
          other.classList.remove('active');
          const otherBtn = other.querySelector('.faq-question');
          if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
        }
      });

      item.classList.toggle('active', !isActive);
      questionBtn.setAttribute('aria-expanded', String(!isActive));
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      initCineVaultUi();
      scheduleAdsterraSocialBar();
    },
    { once: true }
  );
} else {
  initCineVaultUi();
  scheduleAdsterraSocialBar();
}
