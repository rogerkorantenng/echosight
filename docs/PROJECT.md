# EchoSight

> Voice-Driven Agentic UI Assistant for Web Accessibility

## Overview

EchoSight is an accessibility-focused browser extension that enables visually impaired users to navigate and interact with any website using voice commands. It combines Amazon Nova's AI technologies to understand, describe, and automate web interactions.

**Hackathon:** Amazon Nova AI Hackathon
**Deadline:** March 16, 2026 @ 5:00 PM PDT
**Categories:** Agentic AI, Voice AI, Multimodal Understanding

---

## Problem Statement

- 285 million people worldwide are visually impaired
- The web is inherently visual - designed for sighted users
- Screen readers are limited to reading DOM structure, not understanding context
- Complex tasks (form filling, multi-step workflows) are tedious with existing tools
- No unified solution combines voice control with intelligent UI automation

---

## Solution

EchoSight provides:

1. **Voice-First Interaction** - Speak commands naturally, hear responses
2. **Visual Understanding** - AI describes images, layouts, and page content
3. **Intelligent Automation** - Multi-step tasks executed via voice
4. **Accessibility Analytics** - Dashboard tracking usage and site accessibility

---

## Amazon Nova Technologies Used

| Technology | Purpose |
|------------|---------|
| **Nova 2 Sonic** | Speech-to-text and text-to-speech for voice interaction |
| **Nova 2 Lite** | Reasoning and intent parsing for command understanding |
| **Nova Act** | UI automation for clicking, typing, scrolling, navigating |
| **Nova Multimodal Embeddings** | Page understanding, image description, element detection |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      BROWSER EXTENSION                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ Voice Input │→ │ Nova Sonic  │→ │ Intent + Context        │  │
│  │ (Mic)       │  │ (STT)       │  │                         │  │
│  └─────────────┘  └─────────────┘  └───────────┬─────────────┘  │
│                                                 ↓                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ Screen      │→ │ Nova        │→ │ Page Understanding      │  │
│  │ Capture     │  │ Multimodal  │  │                         │  │
│  └─────────────┘  └─────────────┘  └───────────┬─────────────┘  │
│                                                 ↓                │
│                                    ┌─────────────────────────┐  │
│                                    │ Nova 2 Lite (Reasoning) │  │
│                                    └───────────┬─────────────┘  │
│                                                 ↓                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ Speaker     │← │ Nova Sonic  │← │ Nova Act (Automation)   │  │
│  │ Output      │  │ (TTS)       │  │                         │  │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              ↓ events
                    ┌─────────────────┐
                    │  Backend API    │
                    │  (FastAPI)      │
                    └────────┬────────┘
                             ↓
┌─────────────────────────────────────────────────────────────────┐
│                      WEB DASHBOARD                              │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────────┐ │
│  │ Usage Stats  │ │ Task History │ │ Accessibility Insights   │ │
│  └──────────────┘ └──────────────┘ └──────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

---

## Core Features

### Browser Extension

| Feature | Command Examples | Nova Tech |
|---------|------------------|-----------|
| Page Description | "Describe this page" | Multimodal + Sonic |
| Content Reading | "Read the main content" | Multimodal + Sonic |
| Element Listing | "What buttons are here?" | Multimodal + Sonic |
| Click Actions | "Click the submit button" | Act + Lite |
| Form Filling | "Fill the form with my info" | Act + Lite |
| Navigation | "Go to the checkout" | Act + Lite |
| Search | "Search for laptops" | Act + Lite |
| Multi-step Tasks | "Add this item to cart and checkout" | Lite + Act |

### Dashboard

| Metric | Description |
|--------|-------------|
| Commands Executed | Total voice commands processed |
| Success Rate | Percentage of successful actions |
| Sites Visited | Unique websites accessed |
| Time Saved | Estimated time saved vs manual navigation |
| Command Breakdown | Pie chart of command types |
| Activity Timeline | Commands over time |
| Accessibility Scores | Rate sites by accessibility |
| Recent History | Last 50 commands with status |

---

## Tech Stack

### Extension
- TypeScript
- Chrome Extension Manifest V3
- Vite (bundler)
- AWS SDK for JavaScript

### Backend
- Python 3.11+
- FastAPI
- SQLAlchemy + Alembic
- PostgreSQL
- AWS SDK (boto3)

### Dashboard
- React 18
- TypeScript
- Tailwind CSS
- Recharts (charts)
- React Query (data fetching)

### Infrastructure (AWS)
- Lambda or EC2 (API)
- RDS PostgreSQL (database)
- S3 + CloudFront (dashboard hosting)
- Bedrock (Nova models)

---

## Project Structure

```
echosight/
├── extension/                 # Chrome Extension
│   ├── manifest.json
│   ├── src/
│   │   ├── background/        # Service worker
│   │   ├── content/           # Content scripts
│   │   ├── popup/             # Extension popup
│   │   ├── services/          # Nova integrations
│   │   └── utils/
│   ├── assets/
│   └── package.json
│
├── backend/                   # Python FastAPI
│   ├── app/
│   │   ├── main.py
│   │   ├── api/               # Route handlers
│   │   ├── services/          # Business logic
│   │   ├── models/            # SQLAlchemy models
│   │   └── db/                # Database config
│   ├── requirements.txt
│   └── Dockerfile
│
├── dashboard/                 # React Dashboard
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   └── services/
│   ├── package.json
│   └── tailwind.config.js
│
├── docs/
│   ├── PROJECT.md             # This file
│   └── PROGRESS.md            # Progress tracking
│
└── README.md
```

---

## User Flow

### First-Time Setup
1. User installs Chrome extension
2. Extension prompts for microphone permission
3. User creates account (optional, for sync)
4. Quick tutorial on voice commands

### Daily Usage
1. User navigates to any website
2. Presses hotkey or says wake word to activate
3. Speaks command: "Describe this page"
4. EchoSight captures page, sends to Nova Multimodal
5. Nova Lite processes understanding
6. Nova Sonic speaks description to user
7. User gives follow-up: "Click the first article"
8. Nova Act executes click
9. All events logged to backend

### Dashboard Usage
1. User visits dashboard.echosight.com
2. Logs in with account
3. Views usage statistics and trends
4. Reviews sites with accessibility issues
5. Adjusts voice settings and preferences

---

## Judging Criteria Alignment

| Criteria | Weight | Our Strength |
|----------|--------|--------------|
| **Technical Implementation** | 60% | Uses 4 Nova technologies in sophisticated pipeline |
| **Enterprise/Community Impact** | 20% | Addresses real accessibility gap for 285M people |
| **Creativity & Innovation** | 20% | Novel combination of voice + vision + automation |

---

## Submission Checklist

- [ ] Demo video (~3 min with #AmazonNova)
- [ ] Public/private code repository
- [ ] Devpost project description
- [ ] Working demo for judges
- [ ] Blog post on builder.aws.com (for bonus)

---

## Team

- Roger Koranteng

---

## Links

- GitHub: [TBD]
- Demo Video: [TBD]
- Live Dashboard: [TBD]
- Devpost: https://amazon-nova.devpost.com/

---

## License

MIT License
