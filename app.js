/**
 * CineVault — Official Distribution Interactive Logic
 */

const APP_CONFIG = {
  version: '3.2.6',
  sizeMB: '5.2 MB',
  sha256: '8C64DDA21D657B7C61AAC29985F906CA85599386D84457A05B425712F627D5C5',
  apkPath: 'downloads/CineVault.apk',
  websiteUrl: 'https://www.cinevaultapk.online/',
  popunderFallbackUrl: 'https://ardance.org/4/6200c6b187e02f7a5a068d645a95210d',
  popunderKey: '6200c6b187e02f7a5a068d645a95210d',
  socialBarUrl: 'https://bellnewyork.org/14/988d7689cdda3ab4adffabef912612e1',
  popunderTimeoutMs: 40 * 1000,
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
    if (window.scrollY > 60) {
      inject();
    }
  }
  window.addEventListener('scroll', onScrollTrigger, { passive: true });
  setTimeout(inject, 2200);
}

let downloadGateStep = 0; // 0 = 1st Download tap opens Popunder ad, 1 = 2nd tap downloads CineVault.apk
let gateResetTimer = null;
let lastGateAdvanceAt = 0;
let lastPopunderAt = 0;
let activeLightboxModal = null;
let lightboxTouchStartHandler = null;

function syncDownloadGateWithClock(now = Date.now()) {
  if (downloadGateStep === 2 && now - lastGateAdvanceAt >= APP_CONFIG.popunderTimeoutMs) {
    downloadGateStep = 0;
  } else if (downloadGateStep === 1 && now - lastPopunderAt >= APP_CONFIG.popunderTimeoutMs * 2) {
    // Recover cleanly if a user never tapped Tap 2 within 80s
    downloadGateStep = 0;
  }
}

function canTriggerPopunder(now) {
  syncDownloadGateWithClock(now);
  return now - lastPopunderAt >= APP_CONFIG.popunderTimeoutMs;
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

// Identify clicks inside injected third-party Social Bar widgets so Social Bar works undisturbed
function isSocialBarTarget(el) {
  if (!(el instanceof Element)) return false;
  if (el === document.documentElement || el === document.body) return false;
  if (el.closest('#headerWrapper, #mainContent, .official-footer, #lightboxModal, .skip-link')) return false;
  return !isAdsterraOverlayTarget(el);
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

function scheduleGateReset(delayMs) {
  if (gateResetTimer) clearTimeout(gateResetTimer);
  gateResetTimer = setTimeout(() => {
    syncDownloadGateWithClock(Date.now());
  }, delayMs);
}

// Re-sync wall-clock 15s timer whenever mobile browsers wake a background tab or restore from bfcache
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    syncDownloadGateWithClock(Date.now());
  }
});
window.addEventListener('focus', () => syncDownloadGateWithClock(Date.now()));
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    downloadGateStep = 0;
  } else {
    syncDownloadGateWithClock(Date.now());
  }
});

function completeApkDownload(now) {
  trackApkDownload();
  downloadGateStep = 2;
  lastGateAdvanceAt = now;
  scheduleGateReset(APP_CONFIG.popunderTimeoutMs + 50);
}

// Open ad links synchronously inside user click with Referer preserved across Desktop, Android, and iOS Safari
function openExternalAdTab(url) {
  try {
    const win = window.open(url, '_blank');
    if (win) {
      try {
        win.opener = null;
      } catch {
        // Cross-origin window proxy may guard opener assignment
      }
      return true;
    }
  } catch {
    // Fall through to synchronous anchor click fallback
  }

  try {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}

function triggerPopunderOnClick(now) {
  if (!canTriggerPopunder(now)) return false;

  const rdataWrap = document.querySelector('[style*="--rdata"]');
  const rdataLink = rdataWrap ? rdataWrap.querySelector('a[href]') : null;
  const targetUrl = (rdataLink && rdataLink.href)
    ? rdataLink.href
    : `${APP_CONFIG.popunderFallbackUrl}?refer=${encodeURIComponent(APP_CONFIG.websiteUrl)}`;

  if (rdataWrap) {
    rdataWrap.remove();
  }

  if (openExternalAdTab(targetUrl)) {
    lastPopunderAt = now;
    return true;
  }
  return false;
}

// Shield all site touches/mouse presses from accountut.com's passive touchstart / mousedown capture handlers
// so ad tabs open synchronously inside trusted click events (works reliably across Safari, Chrome, Edge, Mobile)
// and never hijack normal page clicks or steal Download Tap 2.
function guardPreClickGestures(e, isTouchStart) {
  const target = e.target;
  if (
    isTouchStart &&
    activeLightboxModal &&
    activeLightboxModal.classList.contains('active') &&
    target instanceof Element &&
    target.closest('#lightboxModal') &&
    typeof lightboxTouchStartHandler === 'function'
  ) {
    lightboxTouchStartHandler(e);
  }

  if (!(target instanceof Element)) return;
  if (isSocialBarTarget(target)) return;

  e.stopImmediatePropagation();
}

document.addEventListener('touchstart', (e) => guardPreClickGestures(e, true), { capture: true, passive: true });
document.addEventListener('mousedown', (e) => guardPreClickGestures(e, false), true);

// Unified click router with 40s wall-clock Popunder gate and non-intrusive Social Bar:
// 1) Download button Tap 1 -> Popunder (40s cooldown), Tap 2 -> Native CineVault.apk download (no color change, no bottom popup).
// 2) Social Bar (bellnewyork.org) -> Loads automatically after 300ms / scroll and handles its own widget clicks undisturbed.
// 3) All other clicks on text, whitespace, links, cards, and UI controls work normally with zero Smartlink redirects.
document.addEventListener(
  'click',
  (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const now = Date.now();
    syncDownloadGateWithClock(now);
    const btn = target.closest('.trigger-download');

    if (btn) {
      if (now - lastGateAdvanceAt < 450) {
        e.preventDefault();
        return;
      }

      if (downloadGateStep === 0 && canTriggerPopunder(now)) {
        e.preventDefault();
        downloadGateStep = 1;
        lastGateAdvanceAt = now;
        triggerPopunderOnClick(now);
        return;
      }

      // Tap 2 (or Tap 1 if Popunder 40s cooldown just ran): allow native APK download immediately
      completeApkDownload(now);
      return;
    }

    if (isSocialBarTarget(target)) {
      return;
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

  // Ensure iOS WebKit dispatches delegated click events cleanly across touch targets
  if (document.body) {
    document.body.addEventListener('click', () => {});
  }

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
    mobileNavDrawer.inert = false;
    mobileMenuToggle.classList.add('is-active');
    mobileMenuToggle.setAttribute('aria-expanded', 'true');
    mobileMenuToggle.setAttribute('aria-label', 'Close navigation menu');
  }

  function closeMobileNav() {
    if (!mobileNavDrawer || !mobileMenuToggle) return;
    mobileNavDrawer.classList.remove('open');
    mobileNavDrawer.setAttribute('aria-hidden', 'true');
    mobileNavDrawer.inert = true;
    mobileMenuToggle.classList.remove('is-active');
    mobileMenuToggle.setAttribute('aria-expanded', 'false');
    mobileMenuToggle.setAttribute('aria-label', 'Open navigation menu');
  }

  if (mobileNavDrawer) {
    mobileNavDrawer.inert = !mobileNavDrawer.classList.contains('open');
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
    const thumbAlt = thumbEl ? thumbEl.alt || '' : '';

    deviceCards.forEach((c, i) => c.classList.toggle('is-highlighted', i === activeLightboxIndex));
    if (lightboxCaption) {
      const counter = `${activeLightboxIndex + 1} / ${deviceCards.length}`;
      lightboxCaption.textContent = caption ? `${caption} (${counter})` : counter;
    }

    // Show the already-loaded thumbnail immediately, then upgrade seamlessly to full resolution
    const reqId = ++lightboxReqId;
    if (thumbAlt) {
      lightboxImg.alt = `${thumbAlt} (${activeLightboxIndex + 1} of ${deviceCards.length})`;
    }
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

  function setLightboxBackgroundInert(isInert) {
    document.querySelectorAll('#headerWrapper, #mainContent, .official-footer').forEach((region) => {
      region.inert = isInert;
    });
  }

  function openLightbox(index, triggerEl, byKeyboard = false) {
    if (!lightboxModal || !lightboxImg) return;
    lastFocusedElement = triggerEl || document.activeElement;
    lightboxOpenedByKeyboard = byKeyboard;
    showLightboxAt(index);
    lightboxModal.classList.add('active');
    setLightboxBackgroundInert(true);
    document.body.style.overflow = 'hidden';
    if (closeLightboxBtn) {
      closeLightboxBtn.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (lightboxModal.classList.contains('active') && document.activeElement !== closeLightboxBtn) {
          closeLightboxBtn.focus({ preventScroll: true });
        }
      });
    } else {
      lightboxModal.setAttribute('tabindex', '-1');
      lightboxModal.focus({ preventScroll: true });
    }
  }

  function closeLightbox() {
    if (!lightboxModal || !lightboxModal.classList.contains('active')) return;
    const focusWasInside = lightboxModal.contains(document.activeElement);
    lightboxModal.classList.remove('active');
    setLightboxBackgroundInert(false);
    document.body.style.overflow = '';
    if ((lightboxOpenedByKeyboard || focusWasInside) && lastFocusedElement && lastFocusedElement.isConnected && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus({ preventScroll: true });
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
    activeLightboxModal = lightboxModal;
    lightboxTouchStartHandler = (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    };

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
      if (!btn.dataset.origLabel) {
        btn.dataset.origLabel = btnSpan.textContent;
      }
      if (btn._copyTimer) {
        clearTimeout(btn._copyTimer);
      }
      btn.classList.add('is-copied');
      btnSpan.textContent = 'Copied!';
      btn._copyTimer = setTimeout(() => {
        btn.classList.remove('is-copied');
        btnSpan.textContent = btn.dataset.origLabel || 'Copy';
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
    const answerEl = item.querySelector('.faq-answer');
    if (!questionBtn) return;
    if (answerEl) {
      answerEl.inert = !item.classList.contains('active');
    }

    questionBtn.addEventListener('click', () => {
      const isActive = item.classList.contains('active');

      faqItems.forEach((other) => {
        if (other !== item) {
          other.classList.remove('active');
          const otherBtn = other.querySelector('.faq-question');
          const otherAns = other.querySelector('.faq-answer');
          if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
          if (otherAns) otherAns.inert = true;
        }
      });

      const nextActive = !isActive;
      item.classList.toggle('active', nextActive);
      questionBtn.setAttribute('aria-expanded', String(nextActive));
      if (answerEl) answerEl.inert = !nextActive;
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
