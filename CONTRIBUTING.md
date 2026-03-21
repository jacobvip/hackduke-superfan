# Contributing to HackDuke Superfan

Welcome! We are glad you want to contribute. This project is built by students, and every contribution — whether it is a new character, a prompt tweak, or a bug fix — makes the platform better for everyone.

## Ways to Contribute

There are three main tracks for contributing. Pick whichever interests you most (or do all three).

### 1. Create Characters

Design new superfan personas for any college sports team. Each character needs four files that define their personality, appearance, scene rules, and content strategy.

- See [characters/README.md](characters/README.md) for the full character creation guide
- Copy the [characters/TEMPLATE/](characters/TEMPLATE/) folder to get started
- Name your folder after the character using `kebab-case` (e.g., `tiger-town-ted`)

A complete character submission includes:
- `soul.md` — Personality, backstory, on-camera appearance
- `scene-rules.md` — How scenes are structured, dialogue rules, visual style
- `workflow.md` — Story sources, rivals, content pillars
- `traits.json` — Structured data (catchphrases, personality traits, school info)

### 2. Improve Prompts & Workflows

The quality of generated content depends heavily on the prompts sent to GPT-4o (for scripts) and the content generation engines. If you have ideas for better prompts, scene structures, or content formulas:

- Look at existing character files for inspiration
- Experiment with different prompt styles in your character definitions
- Share what works by opening a PR or discussion

### 3. Build Features

If you want to work on the app itself:

- UI improvements and new components
- New tools or pages
- Bug fixes
- Performance improvements

Check the Issues tab for open tasks, or propose your own in a Discussion.

## Getting Started for Contributors

1. **Fork the repo** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/YOUR-USERNAME/hackduke-superfan.git
   cd hackduke-superfan
   npm install
   ```
3. **Create a branch** for your work:
   - For characters: `character/school-name` (e.g., `character/clemson-tigers`)
   - For features: `feature/your-feature-name` (e.g., `feature/scene-preview`)
   - For fixes: `fix/description` (e.g., `fix/dashboard-layout`)
4. **Make your changes** and test locally with `npm run dev`
5. **Submit a PR** to the `dev` branch with a description of what you changed and why

## PR Guidelines

- **Keep PRs focused.** One feature or one character per PR. Do not bundle unrelated changes.
- **Include screenshots** for any UI changes so reviewers can see what it looks like.
- **Test locally** before submitting. Run `npm run dev` and verify your changes work.
- **Character PRs** should include all 4 files (soul.md, scene-rules.md, workflow.md, traits.json). Incomplete characters will be asked to add the missing files.
- **Write a clear PR description.** Explain what you changed, why, and how to test it.

## Code Style

- TypeScript throughout — no plain JavaScript files
- Functional components with React hooks
- Use [shadcn/ui](https://ui.shadcn.com/) components from `@/components/ui/`
- Use Tailwind CSS classes only — no inline styles, no custom CSS files
- Use `lucide-react` for icons
- Use `sonner` (`toast()`) for notifications
- Keep component files focused — extract logic into hooks or `src/lib/` utilities

## What VIP Play Handles

As a contributor, you do not need to worry about:

- **API keys and costs** — VIP Play covers all API usage (OpenAI, KIE.AI, ElevenLabs, etc.)
- **Deployment and hosting** — The app is deployed and managed by project maintainers
- **Edge function deployment** — Supabase Edge Functions are deployed separately
- **Content generation infrastructure** — The content pipeline runs on managed services
- **Database administration** — Schema changes are reviewed and applied by maintainers

Focus on what matters: characters, prompts, and features.

## Community & What Winners Receive

This project is more than a hackathon challenge — it is the start of an ongoing community.

**All participants** are welcome in the Discord server where VIP Play and FuzeBox.ai team members are active. Find the invite link in our Discord or stop by the VIP Play table at HackDuke.

**Winners of technical prizes** receive:

- Membership in the VIP Play contributor community and Slack, with direct access to VIP Play, FuzeBox.ai, and Loop.tv team members
- Enrollment in the **VIP Play & FuzeBox.ai mentorship program** — monthly team-mentor sessions focused on AI product development, agentic workflow architecture, or sports technology
- Invitations to ongoing workshops and seminars with VIP Play, FuzeBox.ai, and guest experts
- Priority consideration for internship and co-op opportunities at VIP Play and FuzeBox.ai
- Their technical work featured in VIP Play and FuzeBox.ai communications, with full credit

**After HackDuke:** The open source repo stays live and supported. Contributors are welcome to keep building — new characters, new features, new contributions are all welcome long after the event. The goal is a community-developed fan platform, not a one-weekend project.

## Code of Conduct

- **Be respectful and inclusive.** This is a student community project — treat everyone with kindness.
- **No offensive content in characters.** Characters should be fun and over-the-top, but never mean-spirited, discriminatory, or harmful. Keep it clean enough that you would show it to a university president.
- **Give credit.** If your work builds on someone else's contribution, acknowledge it.
- **Ask questions.** If you are unsure about anything, open a Discussion or ask in the PR. There are no bad questions.

---

Thank you for contributing! Every character and every line of code makes this project better.
