# EchoSight

### The web, for everyone. Powered by your voice.

EchoSight is a browser extension that gives visually impaired users full control of any website through natural voice conversation. Say what you want, and EchoSight sees the page, thinks about what to do, and does it for you — like having a sighted assistant who never gets tired. Currently available for Chrome and Chromium-based browsers (Edge, Brave, Arc, Opera).

> *"Add this to my cart and checkout"*
>
> EchoSight sees the page, clicks "Add to Cart", waits for the cart to load, clicks "Checkout", and tells you: *"Done — you're at the checkout page. There are 3 form fields to fill."*

---

## Why We Built This

**2.2 billion people** worldwide live with a vision impairment. The internet should work for all of them.

Today's screen readers require memorizing dozens of keyboard shortcuts (`Tab`, `Shift+Tab`, `Alt+D`, `Ctrl+L`...) and they break on modern web apps with dynamic content, pop-ups, and complex layouts. For something as simple as buying a product online, visually impaired users often need to ask someone for help.

**We thought: what if you could just *talk* to your browser?**

Not rigid commands. Not memorized shortcuts. Just natural speech — the same way you'd ask a friend sitting next to you.

---

## What It Does

### Talk to any website

| You say | EchoSight does |
|---------|---------------|
| *"Describe this page"* | Takes a screenshot, uses AI vision to describe what's on screen |
| *"Click the login button"* | Finds and clicks it, even if the button says "Sign In" instead |
| *"Read the main content"* | Strips away menus, ads, and clutter — reads just the article |
| *"Fill the form"* | Auto-fills visible form fields |
| *"Search for wireless headphones"* | Finds the search box, types the query, and submits |
| *"Next heading"* | Jumps to the next section — like a screen reader, but by voice |
| *"High contrast"* | Toggles high contrast mode for low vision users |
| *"Zoom in"* | Enlarges the page |

### Handle complex tasks autonomously

This is where EchoSight goes beyond any voice assistant:

| You say | What happens behind the scenes |
|---------|-------------------------------|
| *"Login and fill the registration form"* | **In-browser agent** observes the page → clicks Login → sees the form → fills it → clicks Submit → confirms success |
| *"Look up the weather in Accra"* | **Server agent** opens a headless browser → searches Google → extracts the answer → speaks it back to you |

EchoSight doesn't just execute a script. It **observes** the page after every action, **adapts** if something unexpected happens, and **tells you** what it's doing at each step.

---

## How It Works

### For non-technical readers

1. You click the microphone button (or press `Alt+Shift+E`)
2. You speak naturally — *"add this to my cart and then go to checkout"*
3. EchoSight figures out what you want and whether it needs your current page or can do research on its own
4. It takes actions step by step, telling you what it's doing along the way
5. When it's done, it tells you the result

You can interrupt at any time — just start speaking and it stops and listens.

### For technical readers

EchoSight uses a **dual-agent architecture** powered by Amazon Nova:

```
User speaks a command
        │
  Voice → Text (Web Speech API)
        │
  Intent Classification (Nova Lite / local fallback)
        │
  ┌─────┴─────┐
  │           │
  ▼           ▼
IN-BROWSER   SERVER-SIDE
AGENT        AGENT
  │           │
  │  Observe → Think → Act loop     │  Nova Act SDK + headless Chromium
  │  (Nova Pro vision + Nova Lite   │  for research tasks that don't
  │   reasoning, up to 10 steps)    │  need the user's browser session
  │           │
  ▼           ▼
  Extension executes    Backend returns
  actions on the        results as
  user's real page      spoken text
```

**In-Browser Agent** — for tasks on the current page:
1. Extension captures a screenshot via `chrome.tabs.captureVisibleTab()`
2. Collects interactive elements from the DOM
3. Sends both to the backend's `/agent/step` endpoint
4. **Nova Pro** (multimodal) analyzes the screenshot: *"I see a login form with email and password fields and a Submit button"*
5. **Nova Lite** (text reasoning) picks the next action: `{"action": "click", "target": "Submit", "speak": "Clicking the submit button"}`
6. Extension executes the action and waits for the page to settle
7. Loop back to step 1 — observe, think, act — up to 10 steps

**Server-Side Agent** — for research and lookups:
1. Extension sends the task to `/agent/research`
2. Backend launches a headless Chromium browser via the Nova Act SDK
3. Nova Act navigates, searches, and extracts information
4. Result is returned and spoken to the user

Both agents **fall back gracefully** — if AI is unavailable, the in-browser agent uses keyword-based planning, and the server agent returns a clear message.

---

## Full Feature List

### Voice Navigation
- **Natural language** — say commands however feels natural, no rigid syntax
- **Smart element matching** — *"click login"* works even if the button says "Log In" or "Sign In"
- **URL navigation** — *"go to amazon.com"* navigates directly
- **Page search** — *"search for laptops"* finds and uses the search box
- **History** — *"go back"*, *"go forward"*

### Accessibility
- **Heading navigation** — *"next heading"*, *"previous heading"*
- **Landmark navigation** — *"go to navigation"*, *"go to main"*, *"go to footer"*
- **Element numbering** — *"show numbers"* overlays every clickable element with a number, then say the number
- **Continuous reading** — *"keep reading"* reads the page paragraph by paragraph
- **Table reading** — *"read table"*, *"next row"*, *"next column"*
- **Voice speed** — *"read faster"*, *"read slower"*
- **High contrast** — one voice command to toggle
- **Zoom** — *"zoom in"*, *"zoom out"*
- **Bookmarks** — *"bookmark this"*, *"list bookmarks"*
- **Sound cues** — subtle audio feedback for actions
- **Voice interruption** — start speaking at any time to interrupt (ChatGPT-style)

### Agent Capabilities
- **Multi-step tasks** — *"add to cart and checkout"*, *"login then fill the form"*
- **Adaptive execution** — observes the page after each step, adjusts if things change
- **Research mode** — *"look up the weather in Accra"*, *"what is the price of..."*
- **Progress narration** — tells you what it's doing at each step

### Analytics Dashboard
- Command history and success rates
- Session analytics
- User settings management

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Extension** | TypeScript, Manifest V3, Vite | Browser integration and UI |
| **Voice** | Web Speech API | Speech recognition and synthesis |
| **Vision** | Amazon Nova Pro | Understands page screenshots |
| **Reasoning** | Amazon Nova Lite | Parses commands, plans actions |
| **Server Agent** | Nova Act SDK + Playwright | Headless browser research |
| **Backend** | Python, FastAPI | API layer and agent orchestration |
| **Dashboard** | React, Tailwind CSS | Usage analytics |
| **Infra** | AWS App Runner, ECR, Amplify | Deployment and CI/CD |

### Amazon Nova Models

| Model | Role in EchoSight |
|-------|------------------|
| **Nova Pro** (`amazon.nova-pro-v1:0`) | The agent's **eyes** — analyzes screenshots to understand page layout, content, and interactive elements |
| **Nova Lite** (`amazon.nova-lite-v1:0`) | The agent's **brain** — parses natural language commands, reasons about next actions, plans multi-step tasks |
| **Nova Act** (SDK) | The agent's **hands** (server-side) — controls a headless browser to research, navigate, and extract information |

---

## Project Structure

```
echosight/
├── extension/                  # Chrome extension
│   └── src/
│       ├── background/         # Service worker — command routing, agent loops
│       ├── content/            # Content script — voice, DOM actions, accessibility
│       ├── services/           # Event logging, page analysis
│       └── popup/              # Extension popup UI
├── backend/                    # FastAPI backend
│   └── app/
│       ├── api/                # REST endpoints
│       └── services/
│           ├── nova.py         # Nova Pro/Lite integration (Bedrock)
│           ├── agent.py        # In-browser agent (observe→think→act)
│           └── nova_act_service.py  # Server-side agent (headless browser)
└── dashboard/                  # React analytics dashboard
```

---

## Getting Started

### Prerequisites
- Node.js 18+ and Python 3.12+
- AWS account with Bedrock access (Nova models enabled)
- Chrome or any Chromium-based browser (Edge, Brave, Arc)

### 1. Extension
```bash
cd extension
npm install
npm run build
```
Open `chrome://extensions/` → Enable Developer Mode → Load Unpacked → Select `extension/dist/`

### 2. Backend
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
playwright install --with-deps chromium

# Add your AWS credentials to .env
uvicorn app.main:app --reload
```

### 3. Dashboard
```bash
cd dashboard
npm install
npm run dev
```

---

## Try It

1. Install the extension and open any website
2. Click the orange mic button (bottom-right corner)
3. Say *"Describe this page"* — hear what's on screen
4. Say *"Show numbers"* — see every clickable element numbered
5. Say *"3"* — click element number 3
6. Say *"Click login and then fill the form"* — watch the agent work
7. Say *"Look up the capital of Ghana"* — get an answer from the research agent
8. Say *"Stop"* at any time to interrupt

---

## What Makes EchoSight Different

| Existing solutions | EchoSight |
|-------------------|-----------|
| Screen readers need keyboard shortcuts | Just speak naturally |
| Voice assistants do one action at a time | Agent completes multi-step workflows |
| Automation scripts are pre-written and brittle | Agent observes and adapts in real-time |
| Research requires switching tabs and apps | Server agent researches in the background |
| Accessibility tools work on some sites | Works on **any** website |

---

## Hackathon

- **Event**: Amazon Nova AI Hackathon
- **Categories**: Agentic AI, Voice AI, Multimodal AI
- **Deadline**: March 16, 2026

## Author

**Roger Koranteng**

## License

MIT
