# HackDuke 2026 — VIP Play Side Quest Challenge

*Reference Document*

---

## Overview

VIP Play is sponsoring a side quest challenge at HackDuke 2026, running March 22–23. This is a separate challenge from the main hackathon tracks, with its own prizes, judging, and a life well beyond the weekend. Any HackDuke participant or team is eligible to enter.

VIP Play builds AI-powered fan experiences for sports. We are bringing this challenge to HackDuke because we are actively building this exact type of technology and want to see how talented developers approach the same problems we are solving.

This is not just a hackathon challenge. It is the beginning of an open source project we intend to support and grow long after the event ends — and the beginning of a relationship with the builders who show up.

---

## The Open Source Foundation

We have open-sourced the agentic workflow we use to build AI super fan characters across social media platforms. The repo is live at [github.com/jacobvip/hackduke-superfan](https://github.com/jacobvip/hackduke-superfan) and includes a working starter character — Trent Pole — as your base.

### Who is Trent Pole?

Trent Pole is a college basketball super fan who got fully camerooned & crazy.

He showed up for black tenting on day one of the K-Ville season, passed the basketball trivia placement test cold, survived six weeks of 3am siren checks in January, and came out the other side permanently changed. His face paint has not fully washed off since 2019. He still has strong opinions about tent placement near the Card Gym entrance. He can run the free throw silence ritual — hands up, total silence, then *Whoosh* — by pure reflex. He knows what "See ya!" means and exactly when to deploy it. He helped write the dirt sheet for a 2022 road game and considers it some of his best work.

To be camerooned is to love your team so completely that it becomes part of your operating system. Trent Pole is camerooned. He is your starting point.

Fork the repo. Take him somewhere new. Build something worthy of someone who slept outside in January for six weeks just to stand in Section 17.

**After the event:** VIP Play will continue to maintain and support this repository. The student community, alumni, and contributors from the broader developer world are welcome to keep building on it. This repo is intended to grow into a community-developed fan platform — new characters, new features, new contributions are all welcome long after March 29.

---

## Prizes and What Winners Receive — $2,500 Total

Every winning team receives more than a cash prize. Winners are brought into the VIP Play and FuzeBox.ai community with real, ongoing support. Details below.

### $500 — Best AI Super Fan Character

**Cash prize:** $500

**What else winners receive:**

- Full membership in the VIP Play contributor community, including access to the Slack where the VIP Play and FuzeBox.ai teams are active
- An invitation to present their character to the VIP Play team in a dedicated showcase session
- Their character featured on VIP Play's social media platforms and in company communications, with full credit
- Priority consideration for marketing / product internship and co-op opportunities at VIP Play and FuzeBox.ai

Judged on creativity, originality, authenticity to college sports fan culture, audience appeal, and video execution. One winner.

### $2,000 — Best Technical Amplification

Awarded across four independent categories of $500 each. Different teams can win different categories. One team can win all four. You do not need to enter every category.

**What every technical category winner receives — in addition to their $500 cash prize:**

- Membership in the VIP Play contributor community and Slack, with direct access to VIP Play, FuzeBox.ai, and Loop.tv team members
- Enrollment in the VIP Play & FuzeBox.ai mentorship program — monthly team-mentor sessions with a VIP Play or FuzeBox.ai team member focused on AI product development, agentic workflow architecture, or sports technology, based on the winner's interests
- Invitations to ongoing workshops and seminars with VIP Play, FuzeBox.ai, and guest experts in AI, sports technology, and product development — held virtually on a regular schedule for active contributors
- Priority consideration for internship and co-op opportunities at VIP Play and FuzeBox.ai in AI product development, engineering, AI marketing, and sports technology
- Their technical work featured in VIP Play and FuzeBox.ai communications, with full credit

**The four technical categories:**

- **Best Agentic Implementation — $500:** The submission that requires the least manual labor while maintaining proper oversight and control where needed. Make the machine run itself.
- **Best Generative Intelligence — $500:** The best method for generating identity, tone, branding, and character consistency. Trent Pole's soul file is a starting point — can you do better?
- **Best Cross-Platform Scalability — $500:** The submission that extends a super fan character beyond content creation to new mediums and platforms. Can you capture the character's essence and serve it at the inference layer?
- **Most Engaging — $500:** The submission we cannot stop interacting with — and we know fans won't be able to either.

Character and technical prizes are judged independently. One team can win both.

---

## The Challenge

Build an AI super fan character for your school's sports program — and then build something that makes that character more powerful, more scalable, or more alive.

Trent Pole is your starting point. Fork the repo. Take him in your own direction, build a new character entirely, and add technology underneath him. Make your character react to a big win the way a truly devoted fan would — with the kind of energy that only comes from genuine, ingrained loyalty to a program.

The character is the foundation. The system that runs him is what makes him real.

We are intentionally open-ended. Whether through automation, model design, workflow orchestration, a polished product, or something we have not thought of — show us not just what the character is, but how he functions, scales, and endures in a real environment.

### What devoted college fan culture gives you to work with

The most committed college basketball fans do not just cheer — they research. Before every big game, organized student sections circulate background on opposing players. They camp outside their arena in January for weeks, organized into phases, submitting to random 3am checks just for the right to stand in the student section. They pass named and decorated tents down through generations. They take competitive trivia tests on basketball history just to earn a spot in line. They have rituals for free throws, rituals for wins, rituals for fouled-out opponents, and they end every game — win or loss — with the alma mater.

This is the culture your character should understand, embody, and reflect. Not as hard-coded phrases — as a genuine, internalized identity.

---

## What Kinds of Technical Amplifications Are Eligible?

This is deliberately open. The question is simple: what technology would give this character more reach, more authenticity, or more staying power?

Some examples to spark thinking — suggestions, not requirements:

- An agentic workflow that automatically generates content based on real sports news, triggered by a button or running on a schedule
- A fine-tuned small language model trained on real fan discourse that gives the character an authentic, consistent voice — how a truly devoted fan talks after a big win, a tournament exit, or a major recruit commitment
- A content intelligence system that surfaces what fans are actually discussing right now and feeds that context into the character's next output
- A character consistency engine that keeps visual identity, voice, and personality locked across multiple generated scenes without manual intervention
- An interactive chatbot experience where fans can actually talk to the character and get a response that sounds like him — not like a generic sports AI
- A rap battle engine that lets the character trash talk rival fans in real time
- Something built on top of the repo that we have not thought of yet

The common thread is scalability and authenticity. Whatever you build should make this character more real and more present — beyond what any individual could produce by hand.

### More ideas to consider

These are starting points, not requirements. The character is the product — content formats are just delivery channels. Pick what excites you, combine ideas, or invent something entirely new.

**K-ville Tenting Simulator** — K-ville's tenting tradition — with its Black/Blue/White phases, random line monitor checks, and grace rules — is one of the most gamifiable fan rituals in college sports. You could build a persistent multiplayer simulation tied to the real game calendar, where fans register a tent and must check in at random intervals or lose their spot. Trent Pole could narrate the experience with voice messages, taunting people who miss checks. The existing Supabase backend and ElevenLabs voice pipeline would support this without needing the video pipeline at all.

**Cheer Sheet Intelligence Engine** — Student fans research opposing players and distribute coordinated cheer sheets before games — it's one of the most distinctive traditions in college basketball. An AI-powered version could automatically research an upcoming opponent's roster (stats, social media, news) and generate an in-character cheer sheet with suggested chants, heckles, and trash talk. Output could be a printable PDF, audio narration, or shareable social cards. The existing `collect-rap-battle-ammo` edge function already does opponent research that could feed into this.

**Fan Discourse Fine-Tuning** — The `extract-fan-community` edge function already scrapes Reddit for fan traits and catchphrases — you could go deeper. A fine-tuned small model or RAG system trained on actual fan discourse (message boards, game threads, podcast transcripts) would capture how real fans talk in different emotional contexts: the post-win swagger, the post-loss denial, the recruiting hype cycle. This would make generated content sound authentic rather than generically "sports AI," and could plug into `create-script-plan` to improve all output formats.

**Rivalry Network Graph** — The project already has Trent Pole (Duke) and Franklin Street Frank (UNC), but rivalry isn't bilateral — it's a network. You could map the full rivalry graph across college sports, giving each school a character with defined relationship dynamics (hatred, grudging respect, dismissiveness). A multi-character scene engine could stage interactions between 2-4 characters, and a rivalry calendar could trigger content automatically based on the real sports schedule. Every new school added to the graph unlocks new content possibilities across every engagement vertical.

**Interactive Chatbot** — An interactive chat experience where fans can talk to Trent Pole in real time — referencing current events, K-ville stories, and tonight's game — would create a participatory relationship that goes beyond one-directional content. You could build a character-conditioned chat system using soul.md and traits.json as system prompts, inject live sports context, add ElevenLabs voice responses, and deploy it as a Discord bot, web widget, or SMS service. Interesting chat interactions could feed back into the content pipeline as source material.

**Game-Day Atmosphere Engine** — Authenticity isn't just what the character says — it's the world around him. A system that generates immersive game-day atmosphere (crowd noise, chants, the acoustic signature of Cameron Indoor) and layers it behind character content could make the difference between generic and convincing. You could go further with live game integration, pulling play-by-play data and generating real-time reactions with appropriate atmosphere. The Demucs audio separation tools already in the repo could be a starting point.

**Predictive Prophecy System** — Trent Pole's character identity includes delivering "basketball prophecies" — you could make them real. A prediction engine that analyzes stats, historical patterns, and recruiting data could generate actual predictions delivered in-character. Tracking accuracy over time creates its own narrative engine: correct predictions build mystique, wrong ones create self-deprecating content. Recruiting predictions (commits, decommits, portal entries) drive especially high fan engagement and could feed into content across all formats.

**Open Character Protocol** — The character system (soul.md, scene-rules.md, workflow.md, traits.json) is already modular — formalizing it into an open protocol with tooling could turn the project into a platform. Think: `npx create-superfan` CLI, a web-based character builder, JSON Schema validation, GitHub Actions CI for character PRs, and a character registry. This is what would take the project from a single-school superfan to infrastructure that any fan community could use.

---

## Submission Requirements

**Character Video — required for all entries**

A video featuring your AI super fan character, minimum 30 seconds. This is your character's debut. Make it count.

**Technical Amplification — required for the $2,000 technical prizes**

A GitHub repository containing your full codebase. Code must be functional — not pseudocode or a skeleton. Include a README covering what you built, why you built it, and how it amplifies your character. Also include a short demo video, screen recording, or written walkthrough showing your tech in action.

Entering only the character prize? Just submit your video. No code required. Entering technical prizes? You must submit a working repo.

**How to Submit**

Email jacob@vipplayinc.com with the subject line "HackDuke Submission — [Your Team Name]". Include your character video link (YouTube, Google Drive, or Loom), your GitHub repository link if entering technical prizes, and your team members' names and emails.

**Submission Deadline:** Sunday, March 29, 2026 at midnight ET

**Winners Announced:** Within one week of the submission deadline. Scores released to all teams.

---

## Judging

All submissions will be evaluated by the VIP Play and FuzeBox.ai team.

**Judges:**

- **Les Ottolenghi** — CEO VIP Play, Inc. & FuzeBox.ai, Duke Class of '84
- **Dr. Robert Rippee** — Chief Marketing Officer, FuzeBox.ai
- **Jacob Shrader** — Chief Gaming & Experience Officer, VIP Play
- **John Dulay** — Chief Innovation Officer, FuzeBox.ai

Character video submissions are judged on creativity, originality, authenticity to college sports fan culture, audience appeal, and production quality.

Technical amplification submissions are judged on automation and efficiency, intelligence and character consistency, scalability across platforms and audiences, and overall engagement quality.

---

## What You Get Beyond the Prize Money

The cash prizes are real, but they are the smallest part of what winners walk away with. We are offering what most hackathon sponsors do not — an ongoing relationship with professionals who are building this exact technology for a living.

### Mentorship Program

Every technical category winner is enrolled in the VIP Play & FuzeBox.ai mentorship program. This is not a one-time call. It is a recurring commitment: monthly one-on-one or small-group sessions with a VIP Play or FuzeBox.ai team member, tailored to the winner's interests — AI product development, agentic workflow architecture, sports technology, go-to-market strategy, or whatever direction you want to take your work. These sessions continue for as long as you stay active and engaged.

### Direct Access to Working Teams

Winners join the VIP Play contributor Slack, where the VIP Play, FuzeBox.ai, and Loop.tv engineering and product teams are active daily. This is not a community Slack with occasional announcements — it is where the teams coordinate their actual work. You will have direct access to professionals building AI-powered fan products, video generation pipelines, and agentic content systems at production scale. Ask questions, share ideas, get feedback on your work in real time.

### Workshops and Seminars

Active contributors receive ongoing invitations to virtual workshops and seminars hosted by VIP Play, FuzeBox.ai, and guest experts. Topics include AI product development, content generation architecture, sports technology, and emerging tools and techniques. These are not recorded webinars — they are interactive working sessions designed for builders.

### Internship and Co-op Pipeline

Winners receive priority consideration for internship and co-op positions at VIP Play and FuzeBox.ai across AI product development, engineering, AI marketing, and sports technology. This is not a vague "we'll keep you in mind." Your submission is your application — the judges evaluating your work are the same people who make hiring decisions.

### Your Work Gets Visibility

Winning submissions are featured in VIP Play and FuzeBox.ai company communications and social media, with full credit. Your character or technical work gets showcased to an audience of industry professionals, investors, and sports technology leaders. Character prize winners receive a dedicated showcase presentation to the VIP Play leadership team.

### The Open Source Community

A Discord server is available to all participants — not just winners — along with the VIP Play and FuzeBox.ai team members who are active there. Find the invite link at [github.com/jacobvip/hackduke-superfan](https://github.com/jacobvip/hackduke-superfan) or stop by our table at the event.

The repository stays live and supported after March 29. This is not a hackathon project that gets archived on Sunday night. VIP Play will continue to maintain the infrastructure, cover API costs, and review contributions. New characters, new features, new technical amplifications — the project is designed to grow with its contributors. The students who keep building after the event are the ones we want to work with long-term.

---

## Tools

Open toolset. Any AI model, API, or platform. No restrictions. Examples include but are not limited to: Veo, Sora, Kling, Runway, ElevenLabs, OpenAI, Claude, Gemini, Reddit APIs, Perplexity, and any video editing or stitching tools.

---

## IP & Code Submission Terms

By submitting, you grant VIP Play, Inc. a perpetual, worldwide, royalty-free, non-exclusive license to use, modify, and distribute your submitted code for any purpose. You retain full ownership of your code and may use, publish, or commercialize it independently.

Submission of an entry constitutes acceptance of these terms. Full legal language is available in the repository's contributing guide at [github.com/jacobvip/hackduke-superfan/blob/main/CONTRIBUTING.md](https://github.com/jacobvip/hackduke-superfan/blob/main/CONTRIBUTING.md). Participants with questions about IP should consult their own legal counsel prior to submitting.

This challenge is organized by VIP Play, Inc. as an independent side quest at HackDuke 2026. It is not affiliated with, endorsed by, or sponsored by Duke University or Duke Athletics.

---

## Questions

Stop by the VIP Play table during HackDuke, or email jacob@vipplayinc.com.
