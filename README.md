# HackDuke Superfan Project

**AI-powered college sports superfan platform — built by students, for students**

Create AI-driven superfan characters that engage across every fan vertical — social media content, hype videos, live game commentary, interactive chatbots, rap battles, and more. Pick a character, find a trending sports story, and let AI bring the superfan to life across formats.

<!-- Screenshot goes here -->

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
│   ├── cameron-phantom/     # Example: Duke superfan
│   └── franklin-street-frank/ # Example: UNC superfan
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

See [characters/README.md](characters/README.md) for full details on how characters work and how to create your own.

## How to Contribute

We welcome contributions from everyone. There are three main ways to get involved:

1. **Create Characters** — Design new superfan personas for any college team
2. **Improve Prompts & Workflows** — Make the AI-generated content better across all formats
3. **Build Features** — Add new fan engagement verticals, UI improvements, tools, or fix bugs

See [CONTRIBUTING.md](CONTRIBUTING.md) for full contribution guidelines and how to submit a pull request.

## Sponsorship

This project is sponsored by [VIP Play Inc.](https://vipplayinc.com), who covers API costs and infrastructure (hosting, content generation, AI services). Students contribute code, characters, and creative direction.

## License

[MIT](LICENSE)

---

Built at HackDuke 2026. This is an independent fan project — not affiliated with, endorsed by, or sponsored by any university.
