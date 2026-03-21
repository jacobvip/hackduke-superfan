# HackDuke Superfan Project

**AI-powered college sports superfan platform — built by students, for students**

Create AI-driven superfan characters that engage across every fan vertical — social media content, hype videos, live game commentary, interactive chatbots, rap battles, and more. Pick a character, find a trending sports story, and let AI bring the superfan to life across formats.

<!-- Screenshot goes here -->

## HackDuke 2026 — VIP Play Side Quest Challenge

**$2,500 in total prizes** across five winning categories. Any HackDuke participant or team is eligible.

VIP Play builds AI-powered fan experiences for sports. This challenge is the beginning of an open source project we intend to support and grow long after the event ends — and the beginning of a relationship with the builders who show up.

See [!HACKDUKE-CHALLENGE-GUIDE.MD](!HACKDUKE-CHALLENGE-GUIDE.MD) for full challenge details, prize breakdowns, judging criteria, and submission requirements.

### The Starter Character — Trent Pole

Trent Pole is a college basketball super fan who got fully camerooned & crazy.

He showed up for black tenting on day one of the K-Ville season, passed the basketball trivia placement test cold, survived six weeks of 3am siren checks in January, and came out the other side permanently changed. His face paint has not fully washed off since 2019. He still has strong opinions about tent placement near the Card Gym entrance. He can run the free throw silence ritual — hands up, total silence, then *Whoosh* — by pure reflex. He knows what "See ya!" means and exactly when to deploy it.

To be camerooned is to love your team so completely that it becomes part of your operating system. Trent Pole is camerooned. He is your starting point.

Fork the repo. Take him somewhere new. Build something worthy of someone who slept outside in January for six weeks just to stand in Section 17.

### Prizes — $2,500 Total

| Category | Prize | What's Judged |
|----------|-------|---------------|
| **Best AI Super Fan Character** | $500 | Creativity, originality, authenticity to fan culture, audience appeal, video execution |
| **Best Agentic Implementation** | $500 | Least manual labor while maintaining proper oversight and control |
| **Best Generative Intelligence** | $500 | Best method for generating identity, tone, branding, and character consistency |
| **Best Cross-Platform Scalability** | $500 | Extends character beyond content creation to new mediums and platforms |
| **Most Engaging** | $500 | The submission we cannot stop interacting with |

Every winning team also receives membership in the VIP Play contributor community, enrollment in the VIP Play & FuzeBox.ai mentorship program with monthly team-mentor sessions, invitations to ongoing workshops and seminars, and priority consideration for internship and co-op opportunities.

### Submission

Email jacob@vipplayinc.com with the subject line "HackDuke Submission — [Your Team Name]". **Deadline:** Sunday, March 29, 2026 at midnight ET.

## How It Works

1. **Pick a character** — Choose an existing superfan persona or create your own (e.g., Trent Pole for Duke, Franklin Street Frank for UNC)
2. **Find a story** — Search for a trending college sports story or enter your own topic
3. **Generate a script** — AI writes a multi-scene script in your character's voice
4. **Produce content** — Generate videos, audio clips, social posts, or interactive experiences
5. **Review & approve** — Watch each scene, approve it or request a redo with feedback
6. **Publish across verticals** — Distribute content across social media, chat platforms, and more

The platform also supports **rap battles** — pick two rival characters and have them go head-to-head in an AI-generated rap battle.

## Architecture

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| UI | shadcn/ui + Tailwind CSS + Radix UI |
| Backend | Supabase (PostgreSQL + Edge Functions in Deno) |
| Scripts | OpenAI GPT-4o |
| Content Generation | KIE.AI / Veo3 |
| Voice | ElevenLabs |
| Video Stitching | Railway (FFmpeg server) |
| State Management | TanStack React Query |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- npm

### Setup

```bash
# 1. Clone the repo
git clone https://github.com/jacobvip/hackduke-superfan.git
cd hackduke-superfan

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
# (Ask a project maintainer for these values, or check the hackathon setup guide)

# 4. Start the dev server
npm run dev
```

The app opens at [http://localhost:8080](http://localhost:8080).

> **Note:** Edge functions (content generation, script creation, etc.) are deployed separately by the project maintainers. You do not need to run them locally — they are hosted on Supabase and called by the frontend automatically.

## Project Structure

```
hackduke-superfan/
├── characters/              # Character definitions (one folder per character)
│   ├── TEMPLATE/            # Template for creating new characters
│   ├── trent-pole/          # Starter character: Duke superfan (camerooned)
│   ├── cameron-phantom/     # Duke superfan (theatrical/mysterious)
│   └── franklin-street-frank/ # UNC superfan
├── !HACKDUKE-CHALLENGE-GUIDE.MD  # Full HackDuke challenge rules & info
├── docs/
│   ├── technical-amplifications.md  # Ideas for scaling the AI superfan
│   └── research-duke-fan-networks-and-community.md  # Duke culture research
├── src/
│   ├── components/          # React components (UI, layout, shared)
│   ├── contexts/            # React context providers (auth)
│   ├── hooks/               # Custom React hooks
│   ├── lib/                 # Utility functions and shared logic
│   ├── pages/               # Page-level components (routes)
│   └── types/               # TypeScript type definitions
├── supabase/
│   ├── functions/           # Supabase Edge Functions (Deno)
│   └── migrations/          # Database schema migrations
├── public/                  # Static assets
└── .env.example             # Environment variable template
```

## Characters

Characters are the heart of this project. Each character is a superfan persona for a specific school, defined by markdown files that control their personality, visual identity, voice, and content strategy across all engagement verticals.

**Trent Pole** is the starter character — a Duke fan who survived K-Ville tenting season and came out the other side fully camerooned. Use him as your base, take him in a new direction, or build an entirely new character.

See [characters/README.md](characters/README.md) for full details on how characters work and how to create your own.

## Technical Amplifications

The character is the foundation — the technology underneath is what makes him real. We have documented eight starting ideas for technical amplifications that could give your character more reach, more authenticity, or more staying power:

1. **K-Ville Tenting Simulator** — Gamify the tenting tradition
2. **Cheer Sheet Intelligence Engine** — Auto-generate opponent cheer sheets
3. **Fan Discourse Fine-Tuning** — Train on real fan discourse for authentic voice
4. **Rivalry Network Graph** — Map multi-school rivalry dynamics
5. **Interactive Chatbot** — Real-time fan conversation with the character
6. **Game-Day Atmosphere Engine** — Immersive crowd noise and game-day audio
7. **Predictive Prophecy System** — Stats-driven predictions delivered in-character
8. **Open Character Protocol** — Formalize the character system into a platform

See [docs/technical-amplifications.md](docs/technical-amplifications.md) for full descriptions of each.

## How to Contribute

We welcome contributions from everyone. There are three main ways to get involved:

1. **Create Characters** — Design new superfan personas for any college team
2. **Improve Prompts & Workflows** — Make the AI-generated content better across all formats
3. **Build Features** — Add new fan engagement verticals, UI improvements, tools, or fix bugs

See [CONTRIBUTING.md](CONTRIBUTING.md) for full contribution guidelines and how to submit a pull request.

## Community

A Discord server is available to all participants and ongoing contributors. VIP Play and FuzeBox.ai team members are active there. Find the invite link in our Discord or stop by the VIP Play table at HackDuke.

**After the event:** This repo stays live and supported. Contributors are welcome to keep building. Winners of the technical prizes receive enrollment in the VIP Play & FuzeBox.ai mentorship program, with monthly sessions focused on AI product development, agentic workflow architecture, and sports technology. The goal is a community-developed fan platform — not a one-weekend project.

## Sponsorship

This project is sponsored by [VIP Play Inc.](https://vipplayinc.com), who covers API costs and infrastructure (hosting, content generation, AI services). Students contribute code, characters, and creative direction.

## License

[MIT](LICENSE)

---

Built at HackDuke 2026. This is an independent fan project — not affiliated with, endorsed by, or sponsored by any university.
