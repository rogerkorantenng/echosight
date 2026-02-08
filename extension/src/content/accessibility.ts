/**
 * EchoSight Accessibility Module
 * 13 accessibility features for visually impaired users
 */

// ── Dependencies injected via initAccessibility() ──
let speakFn: (text: string) => Promise<void>;
let getVoiceSpeedFn: () => number;
let setVoiceSpeedFn: (speed: number) => void;

// ── State ──
let headingIndex = -1;
let headings: HTMLElement[] = [];

let numberOverlayElements: HTMLElement[] = [];
let numberOverlays: HTMLElement[] = [];

let focusAnnouncementEnabled = false;
let focusHandler: ((e: FocusEvent) => void) | null = null;

let continuousReadingActive = false;
let paragraphs: HTMLElement[] = [];
let paragraphIndex = -1;

let lastSpoken = '';

let tableEl: HTMLTableElement | null = null;
let tableRow = 0;
let tableCol = 0;

let soundCuesEnabled = false;
let audioCtx: AudioContext | null = null;

let highContrastEnabled = false;
let currentZoom = 100;

let mutationObserver: MutationObserver | null = null;
let mutationAnnouncementEnabled = false;

// ── Initialization ──

export function initAccessibility(
  speak: (text: string) => Promise<void>,
  getVoiceSpeed: () => number,
  setVoiceSpeed: (speed: number) => void,
) {
  speakFn = speak;
  getVoiceSpeedFn = getVoiceSpeed;
  setVoiceSpeedFn = setVoiceSpeed;
}

// Wrap speak so we can track last spoken text
async function wrapSpeak(text: string): Promise<void> {
  lastSpoken = text;
  await speakFn(text);
}

// ── 1. Heading Navigation ──

export function navigateHeadings(direction: 'next' | 'prev'): void {
  headings = Array.from(
    document.querySelectorAll('h1, h2, h3, h4, h5, h6'),
  ) as HTMLElement[];

  if (headings.length === 0) {
    wrapSpeak('No headings found on this page.');
    return;
  }

  if (direction === 'next') {
    headingIndex = (headingIndex + 1) % headings.length;
  } else {
    headingIndex = headingIndex <= 0 ? headings.length - 1 : headingIndex - 1;
  }

  const h = headings[headingIndex];
  h.scrollIntoView({ behavior: 'smooth', block: 'center' });
  h.focus();
  const level = h.tagName.toLowerCase();
  const text = h.textContent?.trim() || 'empty heading';
  wrapSpeak(`${level}: ${text}`);
}

// ── 2. Landmark Navigation ──

const landmarkSelectors: Record<string, string> = {
  navigation: 'nav, [role="navigation"]',
  main: 'main, [role="main"]',
  footer: 'footer, [role="contentinfo"]',
  header: 'header, [role="banner"]',
  search: '[role="search"]',
  complementary: 'aside, [role="complementary"]',
};

export function goToLandmark(type: string): void {
  const selector = landmarkSelectors[type.toLowerCase()];
  if (!selector) {
    wrapSpeak(`Unknown landmark type: ${type}`);
    return;
  }

  const el = document.querySelector(selector) as HTMLElement | null;
  if (!el) {
    wrapSpeak(`No ${type} landmark found on this page.`);
    return;
  }

  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.focus();
  const label =
    el.getAttribute('aria-label') || el.textContent?.trim().substring(0, 60) || type;
  wrapSpeak(`${type} region: ${label}`);
}

// ── 3. Numbered Elements (show overlay, click by number) ──

export function showNumberOverlay(): void {
  clearNumberOverlay();

  const interactive = document.querySelectorAll(
    'a[href], button, [role="button"], input:not([type="hidden"]), textarea, select, [tabindex]:not([tabindex="-1"])',
  );

  let count = 0;
  interactive.forEach((el) => {
    const htmlEl = el as HTMLElement;
    const rect = htmlEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const style = window.getComputedStyle(htmlEl);
    if (style.display === 'none' || style.visibility === 'hidden') return;

    count++;
    numberOverlayElements.push(htmlEl);

    const badge = document.createElement('div');
    badge.className = 'echosight-number-badge';
    badge.textContent = String(count);
    badge.style.cssText = `
      position: absolute;
      left: ${rect.left + window.scrollX - 6}px;
      top: ${rect.top + window.scrollY - 6}px;
      background: #f97316;
      color: white;
      font-size: 11px;
      font-weight: bold;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2147483645;
      pointer-events: none;
      font-family: sans-serif;
      box-shadow: 0 1px 4px rgba(0,0,0,0.4);
    `;
    document.body.appendChild(badge);
    numberOverlays.push(badge);
  });

  if (count === 0) {
    wrapSpeak('No interactive elements found.');
  } else {
    // Build a summary of the numbered elements
    const summary = numberOverlayElements
      .slice(0, 10)
      .map((el, i) => {
        const text =
          el.getAttribute('aria-label') ||
          el.textContent?.trim().substring(0, 30) ||
          el.tagName.toLowerCase();
        return `${i + 1}: ${text}`;
      })
      .join('. ');
    const extra = count > 10 ? `. Plus ${count - 10} more.` : '';
    wrapSpeak(`${count} elements numbered. ${summary}${extra}. Say a number to click it.`);
  }
}

export function clearNumberOverlay(): void {
  numberOverlays.forEach((b) => b.remove());
  numberOverlays = [];
  numberOverlayElements = [];
}

export function clickNumberedElement(n: number): void {
  if (n < 1 || n > numberOverlayElements.length) {
    wrapSpeak(`Number ${n} is out of range. There are ${numberOverlayElements.length} elements.`);
    return;
  }
  const el = numberOverlayElements[n - 1];
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.click();
  el.focus();
  clearNumberOverlay();
  const text =
    el.getAttribute('aria-label') || el.textContent?.trim().substring(0, 30) || 'element';
  wrapSpeak(`Clicked ${n}: ${text}`);
}

// ── 4. Image Descriptions ──

export function describeImages(): void {
  const images = document.querySelectorAll('img');
  if (images.length === 0) {
    wrapSpeak('No images found on this page.');
    return;
  }

  const descriptions: string[] = [];
  images.forEach((img, i) => {
    if (img.getBoundingClientRect().width === 0) return;
    const alt = img.alt?.trim();
    const title = img.title?.trim();
    const src = img.src ? new URL(img.src, location.href).pathname.split('/').pop() : '';
    const desc = alt || title || `unnamed image (${src})`;
    descriptions.push(`Image ${i + 1}: ${desc}`);
  });

  if (descriptions.length === 0) {
    wrapSpeak('No visible images found.');
  } else {
    wrapSpeak(descriptions.join('. '));
  }
}

// ── 5. Tab Focus Audio Announcements ──

export function toggleFocusAnnouncement(): boolean {
  focusAnnouncementEnabled = !focusAnnouncementEnabled;

  if (focusAnnouncementEnabled) {
    focusHandler = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (!el) return;
      const role = el.getAttribute('role') || el.tagName.toLowerCase();
      const label =
        el.getAttribute('aria-label') ||
        el.textContent?.trim().substring(0, 40) ||
        '';
      wrapSpeak(`${role}: ${label}`);
    };
    document.addEventListener('focus', focusHandler, true);
    wrapSpeak('Focus announcements enabled. I will announce each focused element.');
  } else {
    if (focusHandler) {
      document.removeEventListener('focus', focusHandler, true);
      focusHandler = null;
    }
    wrapSpeak('Focus announcements disabled.');
  }

  return focusAnnouncementEnabled;
}

// ── 6. Continuous Reading ──

export function startContinuousReading(): void {
  paragraphs = Array.from(
    document.querySelectorAll(
      'p, article p, main p, [role="main"] p, .content p, li, blockquote, dd, figcaption',
    ),
  ).filter((el) => {
    const text = el.textContent?.trim() || '';
    return text.length > 20;
  }) as HTMLElement[];

  if (paragraphs.length === 0) {
    wrapSpeak('No readable paragraphs found.');
    return;
  }

  paragraphIndex = 0;
  continuousReadingActive = true;
  readCurrentParagraph();
}

async function readCurrentParagraph(): Promise<void> {
  if (!continuousReadingActive) return;
  if (paragraphIndex < 0 || paragraphIndex >= paragraphs.length) {
    continuousReadingActive = false;
    wrapSpeak('Reached the end of the content.');
    return;
  }

  const p = paragraphs[paragraphIndex];
  p.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const text = p.textContent?.trim() || '';
  await wrapSpeak(text);

  // Auto-advance
  if (continuousReadingActive) {
    paragraphIndex++;
    readCurrentParagraph();
  }
}

export function stopContinuousReading(): void {
  continuousReadingActive = false;
}

export function readNextParagraph(): void {
  if (paragraphs.length === 0) {
    startContinuousReading();
    return;
  }
  continuousReadingActive = false; // stop auto-advance
  paragraphIndex = Math.min(paragraphIndex + 1, paragraphs.length - 1);
  const p = paragraphs[paragraphIndex];
  p.scrollIntoView({ behavior: 'smooth', block: 'center' });
  wrapSpeak(p.textContent?.trim() || '');
}

export function readPrevParagraph(): void {
  if (paragraphs.length === 0) {
    wrapSpeak('No paragraphs loaded. Say keep reading first.');
    return;
  }
  continuousReadingActive = false;
  paragraphIndex = Math.max(paragraphIndex - 1, 0);
  const p = paragraphs[paragraphIndex];
  p.scrollIntoView({ behavior: 'smooth', block: 'center' });
  wrapSpeak(p.textContent?.trim() || '');
}

// ── 7. Repeat & Speed ──

export function repeatLast(): void {
  if (!lastSpoken) {
    wrapSpeak('Nothing to repeat.');
    return;
  }
  wrapSpeak(lastSpoken);
}

export function speedUp(): void {
  const current = getVoiceSpeedFn();
  const newSpeed = Math.min(current + 0.25, 3.0);
  setVoiceSpeedFn(newSpeed);
  wrapSpeak(`Speed set to ${newSpeed.toFixed(2)}x`);
}

export function slowDown(): void {
  const current = getVoiceSpeedFn();
  const newSpeed = Math.max(current - 0.25, 0.25);
  setVoiceSpeedFn(newSpeed);
  wrapSpeak(`Speed set to ${newSpeed.toFixed(2)}x`);
}

// ── 8. Page Summary ──

export function getPageTextForSummary(): string {
  const selectors = [
    'article', '[role="article"]',
    'main', '[role="main"]',
    '.post-content', '.entry-content', '.article-body',
    '.content', '#content',
  ];

  let target: Element | null = null;
  for (const sel of selectors) {
    target = document.querySelector(sel);
    if (target) break;
  }
  if (!target) target = document.body;

  const clone = target.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('script, style, noscript, iframe, svg, nav, header, footer, aside, form')
    .forEach((el) => el.remove());

  const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
  // Return up to 5000 chars for AI summarization
  return text.substring(0, 5000);
}

// ── 9. Table Reading ──

export function readTable(): void {
  const tables = document.querySelectorAll('table');
  if (tables.length === 0) {
    wrapSpeak('No tables found on this page.');
    return;
  }

  // Pick the first visible table
  tableEl = null;
  for (const t of tables) {
    if (t.getBoundingClientRect().width > 0) {
      tableEl = t;
      break;
    }
  }

  if (!tableEl) {
    wrapSpeak('No visible tables found.');
    return;
  }

  tableEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  tableRow = 0;
  tableCol = 0;

  const rows = tableEl.querySelectorAll('tr');
  const rowCount = rows.length;
  const colCount = rows[0]?.children.length || 0;

  wrapSpeak(`Table found with ${rowCount} rows and ${colCount} columns. ${readTableCell()}`);
}

function readTableCell(): string {
  if (!tableEl) return 'No table selected.';
  const rows = tableEl.querySelectorAll('tr');
  if (tableRow >= rows.length) return 'End of table.';
  const cells = rows[tableRow].children;
  if (tableCol >= cells.length) return 'End of row.';
  const cell = cells[tableCol] as HTMLElement;
  const tag = cell.tagName.toLowerCase() === 'th' ? 'Header' : 'Cell';
  return `Row ${tableRow + 1}, Column ${tableCol + 1} (${tag}): ${cell.textContent?.trim() || 'empty'}`;
}

export function tableNextRow(): void {
  if (!tableEl) {
    wrapSpeak('No table selected. Say read the table first.');
    return;
  }
  const rows = tableEl.querySelectorAll('tr');
  if (tableRow < rows.length - 1) {
    tableRow++;
    tableCol = 0;
    wrapSpeak(readTableCell());
  } else {
    wrapSpeak('You are at the last row.');
  }
}

export function tableNextCol(): void {
  if (!tableEl) {
    wrapSpeak('No table selected. Say read the table first.');
    return;
  }
  const rows = tableEl.querySelectorAll('tr');
  const cells = rows[tableRow]?.children;
  if (!cells) return;
  if (tableCol < cells.length - 1) {
    tableCol++;
    wrapSpeak(readTableCell());
  } else {
    wrapSpeak('You are at the last column.');
  }
}

// ── 10. Sound Cues ──

function getAudioCtx(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  return audioCtx;
}

export function playTone(type: 'start' | 'success' | 'error' | 'info'): void {
  if (!soundCuesEnabled) return;
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.value = 0.15;

    switch (type) {
      case 'start':
        osc.frequency.value = 880;
        break;
      case 'success':
        osc.frequency.value = 660;
        break;
      case 'error':
        osc.frequency.value = 220;
        break;
      case 'info':
        osc.frequency.value = 440;
        break;
    }

    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // Audio context not available
  }
}

export function toggleSoundCues(): boolean {
  soundCuesEnabled = !soundCuesEnabled;
  if (soundCuesEnabled) {
    // Initialize audio context on user gesture
    getAudioCtx();
    wrapSpeak('Sound cues enabled.');
    playTone('success');
  } else {
    wrapSpeak('Sound cues disabled.');
  }
  return soundCuesEnabled;
}

export function isSoundCuesEnabled(): boolean {
  return soundCuesEnabled;
}

// ── 11. High Contrast / Zoom ──

export function toggleHighContrast(): boolean {
  highContrastEnabled = !highContrastEnabled;

  let styleEl = document.getElementById('echosight-high-contrast');
  if (highContrastEnabled) {
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'echosight-high-contrast';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      * {
        background-color: #000 !important;
        color: #fff !important;
        border-color: #fff !important;
      }
      a, a * { color: #ff0 !important; }
      button, [role="button"], input[type="submit"] {
        background-color: #333 !important;
        color: #ff0 !important;
        border: 2px solid #ff0 !important;
      }
      img { filter: contrast(1.5) brightness(1.2) !important; }
    `;
    wrapSpeak('High contrast mode enabled.');
  } else {
    if (styleEl) styleEl.remove();
    wrapSpeak('High contrast mode disabled.');
  }

  return highContrastEnabled;
}

export function zoomIn(): void {
  currentZoom = Math.min(currentZoom + 10, 200);
  document.documentElement.style.zoom = `${currentZoom}%`;
  wrapSpeak(`Zoom ${currentZoom}%`);
}

export function zoomOut(): void {
  currentZoom = Math.max(currentZoom - 10, 50);
  document.documentElement.style.zoom = `${currentZoom}%`;
  wrapSpeak(`Zoom ${currentZoom}%`);
}

// ── 12. Bookmarks ──

export function saveBookmark(): void {
  const bookmark = {
    url: window.location.href,
    title: document.title,
    savedAt: new Date().toISOString(),
  };

  chrome.storage.local.get('echosightBookmarks', (result) => {
    const bookmarks: Array<{ url: string; title: string; savedAt: string }> =
      result.echosightBookmarks || [];
    // Avoid duplicates
    if (!bookmarks.some((b) => b.url === bookmark.url)) {
      bookmarks.push(bookmark);
      chrome.storage.local.set({ echosightBookmarks: bookmarks });
      wrapSpeak(`Bookmarked: ${bookmark.title}`);
    } else {
      wrapSpeak('This page is already bookmarked.');
    }
  });
}

export function listBookmarks(): void {
  chrome.storage.local.get('echosightBookmarks', (result) => {
    const bookmarks: Array<{ url: string; title: string; savedAt: string }> =
      result.echosightBookmarks || [];
    if (bookmarks.length === 0) {
      wrapSpeak('You have no bookmarks saved.');
      return;
    }

    const list = bookmarks
      .map((b, i) => `${i + 1}: ${b.title}`)
      .join('. ');
    wrapSpeak(`You have ${bookmarks.length} bookmarks. ${list}`);
  });
}

// ── 13. Auto-Announce DOM Changes ──

export function toggleMutationAnnouncement(): boolean {
  mutationAnnouncementEnabled = !mutationAnnouncementEnabled;

  if (mutationAnnouncementEnabled) {
    mutationObserver = new MutationObserver((mutations) => {
      let addedText = '';
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as HTMLElement;
            // Skip our own injected elements
            if (el.id?.startsWith('echosight')) continue;
            if (el.classList?.contains('echosight-number-badge')) continue;
            const text = el.textContent?.trim().substring(0, 100);
            if (text && text.length > 5) {
              addedText += text + '. ';
            }
          }
        }
      }
      if (addedText) {
        wrapSpeak(`Page updated: ${addedText.substring(0, 200)}`);
      }
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });

    wrapSpeak('Auto-announce changes enabled. I will announce new content on the page.');
  } else {
    if (mutationObserver) {
      mutationObserver.disconnect();
      mutationObserver = null;
    }
    wrapSpeak('Auto-announce changes disabled.');
  }

  return mutationAnnouncementEnabled;
}
