/**
 * EchoSight Background Service Worker
 * Handles extension lifecycle, message routing, and API coordination
 */

// Types
interface CommandMessage {
  type: string;
  command?: string;
  pageContext?: PageContext;
  tabId?: number;
  eventType?: string;
  intent?: string;
  success?: boolean;
  error?: string;
  duration?: number;
  url?: string;
  sessionId?: string;
}

interface PageContext {
  url: string;
  title: string;
  screenshot?: string;
  elements?: ElementInfo[];
}

interface ElementInfo {
  type: string;
  text: string;
  visible: boolean;
}

interface CommandResult {
  success: boolean;
  action?: string;
  response?: string;
  error?: string;
  steps?: TaskStep[];
}

interface Intent {
  action: string;
  target?: string;
  data?: Record<string, string>;
  confidence: number;
}

interface TaskStep {
  action: string;
  target?: string;
  data?: Record<string, string>;
  description: string;
}

interface AgentStepResult {
  action: string;
  target: string;
  value: string;
  done: boolean;
  thought: string;
  speak: string;
}

// Use production URL or localhost for development
const BACKEND_URL = 'https://pupf3fn2fx.us-east-1.awsapprunner.com';

// ── Persistent Installation ID ──
let installationId = '';

async function getInstallationId(): Promise<string> {
  if (installationId) return installationId;
  const result = await chrome.storage.local.get('echosightInstallationId');
  if (result.echosightInstallationId) {
    installationId = result.echosightInstallationId;
  } else {
    installationId = crypto.randomUUID();
    await chrome.storage.local.set({ echosightInstallationId: installationId });
  }
  return installationId;
}

// Initialize installationId on startup
getInstallationId();

// Handle extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('EchoSight installed');
    // Open onboarding page
    chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') });
  }
});

// Handle keyboard shortcut
chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-voice') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'TOGGLE_VOICE' });
      }
    });
  }
});

// Handle messages from content script and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then(sendResponse)
    .catch((error) => {
      console.error('Message handling error:', error);
      sendResponse({ success: false, error: error.message });
    });
  return true;
});

async function handleMessage(
  message: CommandMessage,
  sender: chrome.runtime.MessageSender
): Promise<CommandResult> {
  console.log('Background received:', message.type);

  switch (message.type) {
    case 'PROCESS_COMMAND': {
      // Use tabId from message (popup) or sender.tab.id (content script)
      const tabId = message.tabId || sender.tab?.id;
      return processVoiceCommand(message.command || '', message.pageContext, tabId);
    }

    case 'CAPTURE_SCREENSHOT':
      return captureScreenshot();

    case 'LOG_EVENT':
      return logEvent(message);

    case 'GET_INSTALLATION_ID': {
      const id = await getInstallationId();
      return { success: true, response: id };
    }

    default:
      return { success: false, error: 'Unknown message type' };
  }
}

async function captureScreenshot(): Promise<CommandResult> {
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab({ format: 'png' });
    return { success: true, response: dataUrl };
  } catch (error) {
    return { success: false, error: 'Failed to capture screenshot' };
  }
}

async function logEvent(message: CommandMessage): Promise<CommandResult> {
  try {
    const id = await getInstallationId();
    await fetch(`${BACKEND_URL}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        events: [{
          type: message.eventType || 'command',
          command: message.command,
          intent: message.intent,
          success: message.success,
          error: message.error,
          duration: message.duration,
          url: message.url,
          timestamp: new Date().toISOString(),
          sessionId: message.sessionId || id,
        }]
      }),
    });
    return { success: true };
  } catch (error) {
    console.error('Failed to log event:', error);
    return { success: true }; // Don't fail on logging errors
  }
}

async function processVoiceCommand(
  command: string,
  pageContext: PageContext | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  const startTime = Date.now();
  console.log('Processing command:', command);

  try {
    // Capture screenshot for Nova AI if not provided
    if (pageContext && !pageContext.screenshot) {
      try {
        const screenshotResult = await captureScreenshot();
        if (screenshotResult.success && screenshotResult.response) {
          pageContext.screenshot = screenshotResult.response;
        }
      } catch {
        console.log('Screenshot capture failed, continuing without');
      }
    }

    // Parse intent via Nova AI (with local fallback)
    const intent = await parseIntent(command);
    console.log('Parsed intent:', intent);

    // Execute based on intent
    let result: CommandResult;

    switch (intent.action) {
      case 'describe_page':
        result = await handleDescribePage(pageContext);
        break;

      case 'read_content':
        result = await handleReadContent(pageContext);
        break;

      case 'click_element':
        result = await handleClickElement(intent.target, tabId);
        break;

      case 'fill_form':
        result = await handleFillForm(intent.data, tabId);
        break;

      case 'navigate':
        result = await handleNavigate(intent.target, tabId);
        break;

      case 'scroll':
        result = await handleScroll(intent.target, tabId);
        break;

      case 'list_elements':
        result = await handleListElements(pageContext);
        break;

      case 'search':
        result = await handleSearch(intent.target, tabId);
        break;

      case 'agent_task':
        result = await handleAgentTask(command, tabId);
        break;

      case 'agent_research':
        result = await handleServerAgentTask(command);
        break;

      case 'multi_step':
        result = await handleAgentTask(command, tabId);
        break;

      case 'go_back':
        result = await handleGoBack(tabId);
        break;

      case 'go_forward':
        result = await handleGoForward(tabId);
        break;

      // ── Accessibility commands ──
      case 'next_heading':
      case 'prev_heading':
      case 'go_to_landmark':
      case 'show_numbers':
      case 'describe_images':
      case 'toggle_focus':
      case 'start_reading':
      case 'stop_reading':
      case 'next_paragraph':
      case 'prev_paragraph':
      case 'repeat_last':
      case 'speed_up':
      case 'slow_down':
      case 'read_table':
      case 'table_next_row':
      case 'table_next_col':
      case 'toggle_sound_cues':
      case 'toggle_high_contrast':
      case 'zoom_in':
      case 'zoom_out':
      case 'save_bookmark':
      case 'list_bookmarks':
      case 'toggle_mutation_announcement':
      case 'clear_number_overlay':
        result = await handleAccessibilityAction(intent.action, intent.target, tabId);
        break;

      case 'click_number':
        result = await handleClickNumber(intent.target, tabId);
        break;

      case 'summarize_page':
        result = await handleSummarizePage(tabId);
        break;

      case 'help':
        result = {
          success: true,
          action: 'speak',
          response: `I didn't understand "${command}". You can say things like: describe this page, read the content, click a button name, scroll down, next heading, list links, summarize this page, or high contrast.`,
        };
        break;

      default:
        // Try clicking an element as a last resort
        if (tabId) {
          try {
            await chrome.tabs.sendMessage(tabId, {
              type: 'EXECUTE_ACTION',
              action: 'click',
              target: intent.target || command,
            });
            result = { success: true, action: 'speak', response: `Clicked ${intent.target || command}` };
          } catch {
            result = {
              success: true,
              action: 'speak',
              response: `Could not find "${intent.target || command}" on this page. Try saying: click [button name], describe page, or search for [term].`,
            };
          }
        } else {
          result = {
            success: true,
            action: 'speak',
            response: `Could not process "${command}". Try: describe page, read content, click [name], or scroll down.`,
          };
        }
    }

    // Log event to backend
    logEvent({
      type: 'LOG_EVENT',
      eventType: 'command',
      command,
      intent: intent.action,
      success: result.success,
      duration: Date.now() - startTime,
      url: pageContext?.url,
    });

    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: errorMessage, action: 'speak', response: `Sorry, ${errorMessage}` };
  }
}

// ── Intent Parsing ──────────────────────────────────────────────

async function parseIntent(command: string): Promise<Intent> {
  // Use local parsing first for instant response
  const localIntent = localParseIntent(command);

  // If local parsing is confident enough, use it immediately (no network round-trip)
  if (localIntent.confidence >= 0.7) {
    console.log('Local parsed intent:', localIntent);
    return localIntent;
  }

  // Only call backend for low-confidence / ambiguous commands
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000); // 3s max

    const response = await fetch(`${BACKEND_URL}/api/nova/parse-intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      const intent = await response.json();
      console.log('Nova AI parsed intent:', intent);
      return intent;
    }
  } catch {
    console.log('Nova AI unavailable or slow, using local parsing');
  }

  return localIntent;
}

function localParseIntent(command: string): Intent {
  // Strip conversational prefixes so natural speech works
  let cmd = command.toLowerCase().trim();
  cmd = cmd
    .replace(/^(hey |hi |ok |okay |please |can you |could you |would you |i want you to |i need you to |help me |i want to |i'd like to |i would like to |go ahead and |just )/i, '')
    .replace(/( please| for me| now)$/i, '')
    .trim();

  // ── Accessibility: Heading Navigation ──
  if (cmd === 'next heading' || cmd === 'next header') {
    return { action: 'next_heading', confidence: 0.95 };
  }
  if (cmd === 'previous heading' || cmd === 'previous header' || cmd === 'prev heading') {
    return { action: 'prev_heading', confidence: 0.95 };
  }

  // ── Accessibility: Landmark Navigation ──
  const landmarkMatch = cmd.match(/^go to (navigation|main|footer|header|search|complementary)$/);
  if (landmarkMatch) {
    return { action: 'go_to_landmark', target: landmarkMatch[1], confidence: 0.95 };
  }

  // ── Accessibility: Numbered Elements ──
  if (cmd === 'list links' || cmd === 'show numbers' || cmd === 'show elements' || cmd === 'number elements') {
    return { action: 'show_numbers', confidence: 0.95 };
  }
  // Bare number → click numbered element
  const bareNum = cmd.match(/^(?:click |select )?(\d+)$/);
  if (bareNum) {
    return { action: 'click_number', target: bareNum[1], confidence: 0.95 };
  }

  // ── Accessibility: Image Descriptions ──
  if (cmd === 'describe images' || cmd === 'alt text' || cmd === 'read images' || cmd === 'image descriptions') {
    return { action: 'describe_images', confidence: 0.95 };
  }

  // ── Accessibility: Focus Announcements ──
  if (cmd === 'focus mode' || cmd === 'announce focus' || cmd === 'toggle focus') {
    return { action: 'toggle_focus', confidence: 0.95 };
  }

  // ── Accessibility: Continuous Reading ──
  if (cmd === 'keep reading' || cmd === 'read continuously' || cmd === 'start reading') {
    return { action: 'start_reading', confidence: 0.95 };
  }
  if (cmd === 'stop reading' || cmd === 'stop') {
    return { action: 'stop_reading', confidence: 0.95 };
  }
  if (cmd === 'next paragraph') {
    return { action: 'next_paragraph', confidence: 0.95 };
  }
  if (cmd === 'previous paragraph' || cmd === 'prev paragraph') {
    return { action: 'prev_paragraph', confidence: 0.95 };
  }

  // ── Accessibility: Repeat & Speed ──
  if (cmd === 'say that again' || cmd === 'repeat' || cmd === 'repeat that' || cmd === 'say again') {
    return { action: 'repeat_last', confidence: 0.95 };
  }
  if (cmd === 'read faster' || cmd === 'speed up' || cmd === 'faster') {
    return { action: 'speed_up', confidence: 0.95 };
  }
  if (cmd === 'read slower' || cmd === 'slow down' || cmd === 'slower') {
    return { action: 'slow_down', confidence: 0.95 };
  }

  // ── Accessibility: Page Summary (via AI) ──
  if (cmd === 'summarize this page' || cmd === 'page summary' || cmd === 'summarize page') {
    return { action: 'summarize_page', confidence: 0.95 };
  }

  // ── Accessibility: Table Reading ──
  if (cmd === 'read the table' || cmd === 'read table' || cmd === 'table') {
    return { action: 'read_table', confidence: 0.95 };
  }
  if (cmd === 'next row') {
    return { action: 'table_next_row', confidence: 0.95 };
  }
  if (cmd === 'next column' || cmd === 'next col') {
    return { action: 'table_next_col', confidence: 0.95 };
  }

  // ── Accessibility: Sound Cues ──
  if (cmd === 'sound cues' || cmd === 'toggle sounds' || cmd === 'toggle sound cues') {
    return { action: 'toggle_sound_cues', confidence: 0.95 };
  }

  // ── Accessibility: High Contrast / Zoom ──
  if (cmd === 'high contrast' || cmd === 'toggle contrast' || cmd === 'contrast mode') {
    return { action: 'toggle_high_contrast', confidence: 0.95 };
  }
  if (cmd === 'zoom in' || cmd === 'bigger' || cmd === 'increase zoom') {
    return { action: 'zoom_in', confidence: 0.95 };
  }
  if (cmd === 'zoom out' || cmd === 'smaller' || cmd === 'decrease zoom') {
    return { action: 'zoom_out', confidence: 0.95 };
  }

  // ── Accessibility: Bookmarks ──
  if (cmd === 'save this page' || cmd === 'bookmark this' || cmd === 'save bookmark' || cmd === 'bookmark') {
    return { action: 'save_bookmark', confidence: 0.95 };
  }
  if (cmd === 'read my bookmarks' || cmd === 'list bookmarks' || cmd === 'my bookmarks' || cmd === 'bookmarks') {
    return { action: 'list_bookmarks', confidence: 0.95 };
  }

  // ── Accessibility: Auto-Announce Changes ──
  if (cmd === 'announce changes' || cmd === 'toggle announcements' || cmd === 'auto announce') {
    return { action: 'toggle_mutation_announcement', confidence: 0.95 };
  }

  // ── Describe page (broad matching) ──
  if (
    cmd.includes('describe') ||
    cmd.includes('what is this') ||
    cmd.includes("what's this") ||
    cmd.includes('what am i looking at') ||
    cmd.includes('where am i') ||
    cmd.includes('what page') ||
    cmd.includes('what website') ||
    cmd.includes('what site') ||
    cmd.includes('tell me about this') ||
    cmd.includes('what do i see') ||
    cmd.includes("what's on this") ||
    cmd.includes('what is on this') ||
    cmd.includes('summarize') ||
    cmd.includes('summary') ||
    cmd.includes('overview')
  ) {
    return { action: 'describe_page', confidence: 0.9 };
  }

  // ── Read content ──
  if (
    cmd.includes('read') ||
    cmd.includes('what does it say') ||
    cmd.includes('what does this say') ||
    cmd.includes('read aloud') ||
    cmd.includes('read out') ||
    cmd.includes('read to me') ||
    cmd.includes('speak the text') ||
    cmd.includes('tell me what it says')
  ) {
    return { action: 'read_content', confidence: 0.9 };
  }

  // ── List elements ──
  if (
    cmd.includes('list') ||
    cmd.includes('what buttons') ||
    cmd.includes('what links') ||
    cmd.includes('what elements') ||
    cmd.includes('what can i click') ||
    cmd.includes('what can i do') ||
    cmd.includes("what's available") ||
    cmd.includes('what is available') ||
    cmd.includes('show me everything') ||
    cmd.includes('what options') ||
    cmd.includes('what are my options') ||
    cmd.includes('show me the buttons') ||
    cmd.includes('show me the links') ||
    cmd.includes('what actions')
  ) {
    return { action: 'list_elements', confidence: 0.9 };
  }

  // ── Server-side research (agent_research) ──
  // Tasks that don't need the user's current page — use Nova Act headless browser
  if (
    cmd.startsWith('research ') ||
    cmd.startsWith('look up ') ||
    cmd.startsWith('what is ') ||
    cmd.startsWith("what's ") ||
    cmd.startsWith('who is ') ||
    cmd.startsWith('when is ') ||
    cmd.startsWith('when did ') ||
    cmd.includes('find information about') ||
    cmd.includes('check the weather') ||
    cmd.includes('weather in ') ||
    cmd.includes("what's the price of") ||
    cmd.includes('what is the price of') ||
    cmd.includes('how much does') ||
    cmd.includes('how much is') ||
    cmd.includes('latest news about') ||
    cmd.includes('look up information')
  ) {
    return { action: 'agent_research', target: cmd, confidence: 0.85 };
  }

  // ── Search (on current page) ──
  if (cmd.includes('search') || cmd.includes('look for') || cmd.includes('find me') || cmd.startsWith('find ')) {
    const words = ['search for', 'search', 'look for', 'find me', 'find'];
    let target = cmd;
    for (const word of words) {
      if (cmd.includes(word)) {
        target = cmd.split(word).pop()?.trim() || '';
        break;
      }
    }
    return { action: 'search', target, confidence: 0.85 };
  }

  // ── Agent tasks (in-browser agent) ──
  // Complex multi-step tasks that need the observe->think->act loop
  if (cmd.includes(' and then ') || cmd.includes(' then ') ||
      (cmd.includes('add to cart') && cmd.includes('checkout')) ||
      (cmd.includes('login') && cmd.includes('fill'))) {
    return { action: 'agent_task', confidence: 0.8 };
  }

  // ── Go back / forward ──
  if (cmd === 'back' || cmd === 'go back' || cmd.includes('previous page') || cmd.includes('go back')) {
    return { action: 'go_back', confidence: 0.9 };
  }
  if (cmd === 'forward' || cmd === 'go forward' || cmd.includes('next page') || cmd.includes('go forward')) {
    return { action: 'go_forward', confidence: 0.9 };
  }

  // ── Scroll ──
  if (cmd.includes('scroll') || cmd === 'down' || cmd === 'up' ||
      cmd.includes('move down') || cmd.includes('move up') ||
      cmd.includes('page down') || cmd.includes('page up') ||
      cmd.includes('go down') || cmd.includes('go up') ||
      cmd.includes('top of page') || cmd.includes('bottom of page') ||
      cmd === 'top' || cmd === 'bottom') {
    let direction = 'down';
    if (cmd.includes('up') || cmd === 'up' || cmd === 'top' || cmd.includes('top')) direction = 'up';
    else if (cmd.includes('top of')) direction = 'top';
    else if (cmd.includes('bottom')) direction = 'bottom';
    return { action: 'scroll', target: direction, confidence: 0.9 };
  }

  // ── Fill form ──
  if (cmd.includes('fill') || cmd.includes('auto fill') || cmd.includes('autofill') ||
      cmd.includes('complete the form') || cmd.includes('fill in') || cmd.includes('fill out')) {
    return { action: 'fill_form', confidence: 0.7 };
  }

  // ── Navigate (URL-like or "go to") ──
  if (cmd.includes('go to') || cmd.includes('navigate') || cmd.includes('open') ||
      cmd.includes('take me to') || cmd.includes('visit') || cmd.includes('load')) {
    const words = ['go to', 'navigate to', 'open', 'take me to', 'visit', 'load'];
    let target = cmd;
    for (const word of words) {
      if (cmd.includes(word)) {
        target = cmd.split(word).pop()?.trim() || '';
        break;
      }
    }
    return { action: 'navigate', target, confidence: 0.8 };
  }

  // ── Click (explicit) ──
  if (cmd.includes('click') || cmd.includes('press') || cmd.includes('tap') ||
      cmd.includes('hit') || cmd.includes('select') || cmd.includes('choose') ||
      cmd.includes('pick') || cmd.includes('activate')) {
    const words = ['click on', 'click', 'press', 'tap', 'hit', 'select', 'choose', 'pick', 'activate'];
    let target = cmd;
    for (const word of words) {
      if (cmd.includes(word)) {
        target = cmd.split(word).pop()?.trim() || '';
        break;
      }
    }
    target = target.replace(/^(the|a|an|on|that|this|button|link)\s+/gi, '').trim();
    return { action: 'click_element', target, confidence: 0.8 };
  }

  // ── Type into field ──
  if (cmd.includes('type') || cmd.includes('enter') || cmd.includes('write') || cmd.includes('input')) {
    return { action: 'fill_form', confidence: 0.7 };
  }

  // ── Smart default: treat unrecognized commands as click targets ──
  // If someone says "login", "sign up", "home", "about", "submit", "cart",
  // "checkout", "menu", etc. — try to click a matching element
  const cleaned = cmd.replace(/^(the|a|an)\s+/gi, '').trim();
  if (cleaned.length > 0 && cleaned.length < 50) {
    return { action: 'click_element', target: cleaned, confidence: 0.5 };
  }

  return { action: 'help', confidence: 0.3 };
}

// ── Command Handlers ────────────────────────────────────────────

async function handleDescribePage(pageContext?: PageContext): Promise<CommandResult> {
  if (!pageContext) {
    return { success: true, action: 'speak', response: 'I cannot see the current page.' };
  }

  // Try Nova AI with screenshot
  try {
    if (pageContext.screenshot) {
      // Strip data URL prefix to get base64
      const base64 = pageContext.screenshot.replace(/^data:image\/\w+;base64,/, '');
      const response = await fetch(`${BACKEND_URL}/api/nova/describe-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: base64,
          prompt: `Describe this webpage for a visually impaired user. The page title is "${pageContext.title}" at ${pageContext.url}. Be concise and mention key elements, navigation, and main content.`,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        return { success: true, action: 'speak', response: data.description };
      }
    }
  } catch (error) {
    console.log('Nova AI describe failed, using fallback');
  }

  // Fallback description
  const title = pageContext.title || 'Unknown page';
  const url = new URL(pageContext.url || 'about:blank');
  const elements = pageContext.elements || [];
  const buttons = elements.filter(e => e.type === 'button').length;
  const links = elements.filter(e => e.type === 'link').length;
  const inputs = elements.filter(e => e.type === 'input').length;

  return {
    success: true,
    action: 'speak',
    response: `You are on "${title}" at ${url.hostname}. The page has ${buttons} buttons, ${links} links, and ${inputs} form fields.`,
  };
}

async function handleReadContent(_pageContext?: PageContext): Promise<CommandResult> {
  return {
    success: true,
    action: 'read_page',
    response: 'Reading the main content of the page.',
  };
}

async function handleListElements(pageContext?: PageContext): Promise<CommandResult> {
  if (!pageContext?.elements || pageContext.elements.length === 0) {
    return { success: true, action: 'speak', response: 'I could not find any interactive elements on this page.' };
  }

  const buttons = pageContext.elements.filter(e => e.type === 'button');
  const links = pageContext.elements.filter(e => e.type === 'link');
  const inputs = pageContext.elements.filter(e => e.type === 'input');

  let response = `I found ${pageContext.elements.length} interactive elements. `;

  if (buttons.length > 0) {
    const buttonNames = buttons.slice(0, 5).map(b => b.text).filter(Boolean).join(', ');
    response += `${buttons.length} buttons including: ${buttonNames}. `;
  }

  if (links.length > 0) {
    const linkNames = links.slice(0, 3).map(l => l.text).filter(Boolean).join(', ');
    response += `${links.length} links including: ${linkNames}. `;
  }

  if (inputs.length > 0) {
    response += `${inputs.length} form fields.`;
  }

  return { success: true, action: 'speak', response };
}

async function handleClickElement(
  target: string | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!target || !tabId) {
    return { success: false, action: 'speak', response: 'Please specify what to click.' };
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'click',
      target,
    });

    return { success: true, action: 'speak', response: `Clicking ${target}` };
  } catch (error) {
    return { success: false, action: 'speak', response: `Could not find "${target}" on this page.` };
  }
}

async function handleFillForm(
  data: Record<string, string> | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!tabId) {
    return { success: false, action: 'speak', response: 'Cannot access this page.' };
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'fill_form',
      data: data || {},
    });

    return { success: true, action: 'speak', response: 'Filling the form.' };
  } catch (error) {
    return { success: false, action: 'speak', response: 'Could not fill the form.' };
  }
}

async function handleNavigate(
  target: string | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!target || !tabId) {
    return { success: false, action: 'speak', response: 'Please specify where to navigate.' };
  }

  // If target looks like a URL, navigate directly via chrome.tabs.update
  const urlLike = target.match(/^(https?:\/\/)?[\w.-]+\.\w{2,}/i);
  if (urlLike) {
    try {
      let url = target.trim();
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'https://' + url;
      }
      await chrome.tabs.update(tabId, { url });
      return { success: true, action: 'speak', response: `Navigating to ${target}` };
    } catch (error) {
      return { success: false, action: 'speak', response: `Could not navigate to "${target}".` };
    }
  }

  // Otherwise, look for a matching link on the page
  try {
    const result = await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'navigate',
      target,
    });

    if (result?.success === false) {
      return { success: false, action: 'speak', response: `Could not find a link for "${target}" on this page.` };
    }

    return { success: true, action: 'speak', response: `Navigating to ${target}` };
  } catch (error) {
    return { success: false, action: 'speak', response: `Could not navigate to "${target}".` };
  }
}

async function handleScroll(
  direction: string | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!tabId) {
    return { success: false, action: 'speak', response: 'Cannot access this page.' };
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'scroll',
      direction: direction || 'down',
    });

    return { success: true, action: 'speak', response: `Scrolling ${direction || 'down'}` };
  } catch (error) {
    return { success: false, action: 'speak', response: 'Could not scroll.' };
  }
}

// ── Search Command ──────────────────────────────────────────────

async function handleSearch(
  query: string | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!query || !tabId) {
    return { success: false, action: 'speak', response: 'Please specify what to search for.' };
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'search',
      target: query,
    });

    return { success: true, action: 'speak', response: `Searching for "${query}"` };
  } catch (error) {
    return { success: false, action: 'speak', response: `Could not search for "${query}".` };
  }
}

// ── In-Browser Agent Loop ────────────────────────────────────────

async function handleAgentTask(
  task: string,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!tabId) {
    return { success: false, action: 'speak', response: 'Cannot access this page for agent task.' };
  }

  const history: AgentStepResult[] = [];
  const MAX_STEPS = 10;

  // Tell the user we're starting
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'agent_speak',
      text: `Starting task: ${task}`,
    });
  } catch {
    // Content script may not support agent_speak yet, that's OK
  }

  for (let step = 1; step <= MAX_STEPS; step++) {
    try {
      // 1. Capture screenshot
      let screenshotB64 = '';
      try {
        const dataUrl = await chrome.tabs.captureVisibleTab({ format: 'png' });
        screenshotB64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      } catch {
        console.log('Agent: screenshot capture failed at step', step);
      }

      // 2. Get interactive elements from content script
      let elements: Array<{type: string; text: string; visible: boolean}> = [];
      try {
        const elResult = await chrome.tabs.sendMessage(tabId, {
          type: 'EXECUTE_ACTION',
          action: 'get_elements',
        });
        elements = elResult?.elements || [];
      } catch {
        console.log('Agent: get_elements failed at step', step);
      }

      // 3. Ask backend for next action
      let agentResult: AgentStepResult;
      try {
        const response = await fetch(`${BACKEND_URL}/api/nova/agent/step`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            task,
            screenshot: screenshotB64,
            elements,
            step_number: step,
            history,
          }),
        });

        if (response.ok) {
          agentResult = await response.json();
        } else {
          // Backend failed — fall back to old multi-step approach
          console.log('Agent step API failed, falling back to multi-step');
          return handleMultiStepTask(task, undefined, tabId);
        }
      } catch {
        // Network error — fall back to old multi-step approach
        console.log('Agent step API unreachable, falling back to multi-step');
        return handleMultiStepTask(task, undefined, tabId);
      }

      // 4. Speak progress to user
      if (agentResult.speak) {
        try {
          await chrome.tabs.sendMessage(tabId, {
            type: 'EXECUTE_ACTION',
            action: 'agent_speak',
            text: agentResult.speak,
          });
        } catch {
          // Fallback: ignore speak errors
        }
      }

      // 5. Check if done
      if (agentResult.done) {
        return {
          success: true,
          action: 'speak',
          response: agentResult.speak || 'Task complete.',
        };
      }

      // 6. Execute the action
      try {
        const actionMap: Record<string, string> = {
          'click': 'click',
          'type': 'fill_form',
          'scroll_down': 'scroll',
          'scroll_up': 'scroll',
          'go_back': 'go_back',
        };

        const mappedAction = actionMap[agentResult.action] || agentResult.action;

        if (agentResult.action === 'go_back') {
          await chrome.tabs.goBack(tabId);
        } else if (agentResult.action === 'scroll_down') {
          await chrome.tabs.sendMessage(tabId, {
            type: 'EXECUTE_ACTION',
            action: 'scroll',
            direction: 'down',
          });
        } else if (agentResult.action === 'scroll_up') {
          await chrome.tabs.sendMessage(tabId, {
            type: 'EXECUTE_ACTION',
            action: 'scroll',
            direction: 'up',
          });
        } else if (agentResult.action === 'type') {
          // Type into a field: click it first, then fill
          await chrome.tabs.sendMessage(tabId, {
            type: 'EXECUTE_ACTION',
            action: 'fill_form',
            data: { [agentResult.target]: agentResult.value },
          });
        } else {
          await chrome.tabs.sendMessage(tabId, {
            type: 'EXECUTE_ACTION',
            action: mappedAction,
            target: agentResult.target,
          });
        }
      } catch (error) {
        console.log(`Agent: action '${agentResult.action}' failed at step ${step}:`, error);
      }

      // 7. Record in history
      history.push(agentResult);

      // 8. Wait for page to settle before next step
      await new Promise(r => setTimeout(r, 1500));

    } catch (error) {
      console.error('Agent loop error at step', step, error);
      break;
    }
  }

  const lastSpeak = history.length > 0 ? history[history.length - 1].speak : '';
  return {
    success: true,
    action: 'speak',
    response: lastSpeak || `Completed ${history.length} steps for: ${task}`,
  };
}

// ── Server-Side Nova Act Agent ──────────────────────────────────

async function handleServerAgentTask(task: string): Promise<CommandResult> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/nova/agent/research`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data.success) {
        return {
          success: true,
          action: 'speak',
          response: data.result,
        };
      } else {
        return {
          success: true,
          action: 'speak',
          response: data.result || `I could not find information about that.`,
        };
      }
    }
  } catch (error) {
    console.log('Server agent research failed:', error);
  }

  // Fallback: tell the user the server agent isn't available
  return {
    success: true,
    action: 'speak',
    response: `I cannot research that right now. The server-side agent is unavailable. Try saying "search" to search on the current page instead.`,
  };
}

// ── Multi-Step Task Execution (Legacy) ──────────────────────────

async function handleMultiStepTask(
  task: string,
  pageContext: PageContext | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!tabId) {
    return { success: false, action: 'speak', response: 'Cannot access this page.' };
  }

  // Get task plan from Nova AI backend
  let steps: TaskStep[];
  try {
    const response = await fetch(`${BACKEND_URL}/api/nova/plan-task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task,
        pageContext: pageContext ? { url: pageContext.url, title: pageContext.title } : null,
      }),
    });

    if (response.ok) {
      const data = await response.json();
      steps = data.steps;
    } else {
      steps = localPlanTask(task);
    }
  } catch {
    steps = localPlanTask(task);
  }

  if (!steps || steps.length === 0) {
    return { success: true, action: 'speak', response: `I'm not sure how to do "${task}". Try breaking it into simple commands.` };
  }

  // Execute steps sequentially
  const completedSteps: string[] = [];

  for (const step of steps) {
    if (step.action === 'help') {
      return { success: true, action: 'speak', response: step.description };
    }

    try {
      await chrome.tabs.sendMessage(tabId, {
        type: 'EXECUTE_ACTION',
        action: step.action,
        target: step.target,
        data: step.data,
      });
      completedSteps.push(step.description);
      // Wait between steps for page to update
      await new Promise(r => setTimeout(r, 1500));
    } catch (error) {
      const completed = completedSteps.length > 0
        ? `Completed: ${completedSteps.join(', ')}. `
        : '';
      return {
        success: false,
        action: 'speak',
        response: `${completed}Failed on step: ${step.description}`,
      };
    }
  }

  return {
    success: true,
    action: 'speak',
    response: `Task complete. ${completedSteps.join('. ')}.`,
  };
}

function localPlanTask(task: string): TaskStep[] {
  const t = task.toLowerCase();

  if (t.includes('add to cart') && t.includes('checkout')) {
    return [
      { action: 'click', target: 'add to cart', description: 'Added to cart' },
      { action: 'click', target: 'cart', description: 'Opened cart' },
      { action: 'click', target: 'checkout', description: 'Proceeded to checkout' },
    ];
  }
  if (t.includes('add to cart')) {
    return [{ action: 'click', target: 'add to cart', description: 'Added to cart' }];
  }
  if (t.includes('search') && t.includes(' then ')) {
    const parts = t.split(' then ');
    const searchTerm = parts[0].replace(/search (for )?/i, '').trim();
    return [
      { action: 'search', target: searchTerm, description: `Searched for ${searchTerm}` },
      { action: 'click', target: parts[1].replace(/click (the )?/i, '').trim(), description: `Clicked ${parts[1].trim()}` },
    ];
  }
  if (t.includes('login') || t.includes('sign in')) {
    return [
      { action: 'click', target: 'login', description: 'Clicked login' },
      { action: 'fill_form', target: '', description: 'Filled credentials' },
      { action: 'click', target: 'submit', description: 'Submitted form' },
    ];
  }

  // Split "X and then Y" into steps
  if (t.includes(' and then ') || t.includes(' then ')) {
    const separator = t.includes(' and then ') ? ' and then ' : ' then ';
    const parts = t.split(separator);
    return parts.map(part => {
      const intent = localParseIntent(part.trim());
      return {
        action: intent.action === 'help' ? 'click' : intent.action,
        target: intent.target || part.trim(),
        description: part.trim(),
      };
    });
  }

  return [{ action: 'help', target: '', description: `Try breaking "${task}" into steps like: click X, then scroll down, then click Y` }];
}

// ── Accessibility Action Handlers ────────────────────────────────

async function handleAccessibilityAction(
  action: string,
  target: string | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!tabId) {
    return { success: false, action: 'speak', response: 'Cannot access this page.' };
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action,
      target: target || '',
    });
    // The content script handles speaking for these actions
    return { success: true, action: 'none' };
  } catch {
    return { success: false, action: 'speak', response: 'Could not execute that accessibility action.' };
  }
}

async function handleClickNumber(
  target: string | undefined,
  tabId: number | undefined
): Promise<CommandResult> {
  if (!tabId || !target) {
    return { success: false, action: 'speak', response: 'Please say a number to click.' };
  }

  const num = parseInt(target, 10);
  if (isNaN(num)) {
    return { success: false, action: 'speak', response: 'That is not a valid number.' };
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'click_number',
      number: num,
    });
    return { success: true, action: 'none' };
  } catch {
    return { success: false, action: 'speak', response: 'Could not click that number.' };
  }
}

async function handleSummarizePage(tabId: number | undefined): Promise<CommandResult> {
  if (!tabId) {
    return { success: false, action: 'speak', response: 'Cannot access this page.' };
  }

  try {
    // Get page text from content script
    const textResult = await chrome.tabs.sendMessage(tabId, {
      type: 'EXECUTE_ACTION',
      action: 'get_page_text',
    });

    const pageText = textResult?.text || '';
    if (!pageText) {
      return { success: true, action: 'speak', response: 'Could not extract text from this page.' };
    }

    // Try AI summarization via backend
    try {
      const response = await fetch(`${BACKEND_URL}/api/nova/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pageText }),
      });

      if (response.ok) {
        const data = await response.json();
        return { success: true, action: 'speak', response: data.summary };
      }
    } catch {
      console.log('Nova summarize unavailable, using fallback');
    }

    // Fallback: first 300 characters
    const fallback = pageText.substring(0, 300) + (pageText.length > 300 ? '...' : '');
    return { success: true, action: 'speak', response: `Here is a summary: ${fallback}` };
  } catch {
    return { success: false, action: 'speak', response: 'Could not summarize this page.' };
  }
}

// ── Go Back / Forward ───────────────────────────────────────────

async function handleGoBack(tabId: number | undefined): Promise<CommandResult> {
  if (!tabId) return { success: false, action: 'speak', response: 'Cannot access this page.' };

  try {
    await chrome.tabs.goBack(tabId);
    return { success: true, action: 'speak', response: 'Going back' };
  } catch {
    return { success: false, action: 'speak', response: 'Cannot go back.' };
  }
}

async function handleGoForward(tabId: number | undefined): Promise<CommandResult> {
  if (!tabId) return { success: false, action: 'speak', response: 'Cannot access this page.' };

  try {
    await chrome.tabs.goForward(tabId);
    return { success: true, action: 'speak', response: 'Going forward' };
  } catch {
    return { success: false, action: 'speak', response: 'Cannot go forward.' };
  }
}

console.log('EchoSight background service worker initialized');

export {};
