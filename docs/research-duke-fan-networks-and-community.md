# Research: Duke Fan Networks, Trademark Safety & Community Activations

*Prepared for the HackDuke Superfan project — a VIP Play sponsored side quest at HackDuke 2026*

---

## Table of Contents

1. [Duke Fan Networks & Culture Inventory](#1-duke-fan-networks--culture-inventory)
2. [Trademark Safety Analysis](#2-trademark-safety-analysis)
3. [Long-Term Community & Mentorship Strategy](#3-long-term-community--mentorship-strategy)

---

## 1. Duke Fan Networks & Culture Inventory

### Official Duke Athletics Fan Infrastructure

**Iron Dukes** — Duke's official athletics booster organization (goduke.com/sports/iron-dukes).
- Membership starts at $120/year
- Basketball season tickets require $8,000+/year Stadium Level donation
- Members get Champions Club access at Cameron Indoor Stadium
- Primary fundraising arm for Duke Athletics

**Cameron Crazies (Official Student Section)** — goduke.com/crazies is the official student fan page.
- The name "Cameron Crazies" is a registered trademark of Duke University (see Section 2)
- Duke's student section is widely considered the most intense and organized in college basketball
- Students self-govern through line monitors and the tenting system

**GoDuke.com** — Duke's official athletics website, run by the athletics department. News, schedules, rosters, tickets, and recruiting information for all Duke sports.

### Krzyzewskiville (K-ville) — The Tenting Tradition

The iconic tenting tradition outside Cameron Indoor Stadium is one of the most distinctive fan rituals in American sports. Key details:

- **Three tenting phases:**
  - **Black Tenting** — Most intense. All 12 tent members sleep outside (no actual tents in some phases). Begins weeks before the UNC game. Random checks enforce attendance.
  - **Blue Tenting** — Standard phase. Less demanding attendance requirements, but still requires overnight presence.
  - **White Tenting** — Least demanding. Final phase before game day.
- **Scale:** Approximately 130 tents of 12 people each in a typical season (2025 data)
- **Line Monitors:** A student-run organization that enforces tenting rules via random attendance checks. If a tent fails a check, it loses its place in line.
- **Grace Rules:** Below 25°F, 2+ inches of snow, or thunderstorms trigger "grace" — tenting requirements are suspended.
- **Tent Naming & Legacy:** Tents are named and passed down through student friend groups year to year. "Das Boot" is the oldest continuously named tent (since 2013).
- **Cultural Practices:** Google Sheets scheduling for tent shifts, group chats for check coordination, late-night tent community bonding
- **Coach K Legacy:** Coach Krzyzewski was known for pizza runs and open-forum "team meetings" with the Cameron Crazies during tenting season

### Independent Fan Media Ecosystem

Duke has one of the richest independent fan media ecosystems in college sports:

| Outlet | URL | Focus |
|--------|-----|-------|
| **Duke Basketball Report (DBR)** | dukebasketballreport.com | Fan-perspective news, analysis, podcasts (DBR Podcast, DBR Bites), YouTube content, SB Nation community forum |
| **Ball Durham** | balldurham.com | Independent Duke fan site — news, blogs, opinion pieces |
| **Blue Devils Blog** | bluedevilsblog.com | Independent blog with YouTube channel and merchandise |
| **Blue Devil Nation** | — | Independent fan media outlet |
| **Devils Illustrated** | on3.com | Recruiting-focused Duke coverage (now part of On3 network) |
| **The Devils Den** | 247sports.com | Duke coverage with premium message boards and recruiting intel |
| **Blue Devil Country** | SI.com | Sports Illustrated fan channel with "Duke Blue Devils Insider Podcast" |
| **Locked On Blue Devils** | Podcast platforms | Daily Duke basketball podcast, part of the Locked On network |

### Online Communities

| Platform | Community | Notes |
|----------|-----------|-------|
| **Reddit** | r/CollegeBasketball | Primary Reddit home for Duke basketball discussion; associated Discord server (~12K members) |
| **Reddit** | r/dukebludevils | Smaller team-specific subreddit |
| **247Sports** | Devils Den Message Board | Active Duke discussion forum with free and premium tiers |
| **On3** | Duke Hoops Open Forum | Discussion boards for Duke fans |
| **Discord** | College Basketball Discord | Active game threads and Duke-specific channels |

### Cultural Touchstones for Character & Content Development

These are the cultural reference points that make Duke fan content feel authentic:

- **Cameron Indoor Stadium** — 9,314 capacity, one of the loudest venues in college basketball. The intimacy of the arena (fans are feet from the court) is central to the Cameron Crazies identity.
- **The Duke-UNC Rivalry** — The central content engine for this project. The most storied rivalry in college basketball, with games in Cameron Indoor and the Dean Dome producing peak fan intensity.
- **Cheer Sheets** — Cameron Crazies research opposing players and distribute cheer sheets with organized chants before games. This is a coordinated, researched operation.
- **Tent Talk / Campout Culture** — The social ecosystem that forms around K-ville is as important as the games themselves.
- **Post-Game Celebrations** — Rushing the court after major wins, the bonfire tradition on the quad.
- **The Rivalry Calendar** — Duke-UNC plays twice per regular season plus potential ACC Tournament and NCAA Tournament meetings. Each game has distinct energy.

### How This Maps to the Superfan Project

| Fan Culture Element | Project Integration Point |
|---|---|
| K-ville tenting rituals | Content pillars for Cameron Phantom scripts — "I've been in line since September" |
| Cheer sheet tradition | Cameron Phantom's encyclopedic knowledge of opponents |
| Fan blog ecosystem | Story sources for the `perplexity-fetch-stories` and `story-ideas` edge functions |
| Reddit communities | Data source for the `extract-fan-community` edge function (already scrapes Reddit) |
| Rivalry intensity | Rap battle system between Cameron Phantom and Franklin Street Frank |
| Cameron Indoor atmosphere | Scene-setting details in `scene-rules.md` — the arena, the noise, the proximity |

---

## 2. Trademark Safety Analysis

### What Duke University Has Trademarked

Duke University actively registers and enforces trademarks related to its athletics brand. The following are registered trademarks:

| Mark | Status | Risk Level for This Project |
|------|--------|----------------------------|
| DUKE | Registered | **Medium** — Can reference as a proper noun (nominative fair use) but cannot use as branding |
| BLUE DEVILS | Registered | **Medium** — Same as above |
| DUKIE | Registered | **Low** — Avoid using as character name or project branding |
| CAMERON CRAZIE (singular) | Registered | **High** — Do not use as product name, character name, or branding |
| CAMERON CRAZIES (plural) | Registered | **High** — Same as above |
| Blue Devil mascot design | Registered | **High** — Do not reproduce or create derivatives |
| All Duke logos and wordmarks | Registered | **High** — Do not reproduce |

### Duke's Enforcement Posture

Duke University is an aggressive trademark enforcer:
- **136 trademark oppositions and cancellation proceedings** filed between 2015-2018, which was 39% more than peer institutions combined during the same period
- **September 2025 lawsuit** against 78 sellers of counterfeit Duke merchandise
- Duke has a dedicated Office of Licensing & Trademarks that monitors unauthorized use
- The university targets both commercial products and digital/online uses

This means the project should take trademark compliance seriously, even as a non-commercial hackathon project.

### How the Project Already Handles This (Good News)

The project is already well-positioned:

1. **README.md disclaimer:** "This is an unofficial fan project. Not affiliated with, endorsed by, or sponsored by Duke University."
2. **Original character names:** "The Cameron Phantom" and "Franklin Street Frank" are original creations, not trademarked terms used as character names.
3. **Cameron Phantom's soul.md** explicitly states: "NOT affiliated with Duke University in any official capacity."
4. **Non-commercial context:** This is a hackathon/educational project, which strengthens fair use arguments.

### Safe Practices — What You CAN Do

**Nominative Fair Use** allows you to reference Duke by name when discussing Duke sports, provided:
1. The topic is not identifiable without using the name "Duke"
2. You use only as much of the mark as necessary (say "Duke" not "Duke Blue Devils presented by Cameron Crazies")
3. You do not suggest sponsorship, endorsement, or affiliation

**Specific safe actions:**
- Say "Duke basketball" in scripts and character dialogue
- Reference "the Duke-UNC rivalry"
- Mention Cameron Indoor Stadium by name (it is a building name, factual reference)
- Reference K-ville and tenting traditions (these are cultural practices, not trademarks)
- Use "Blue Devils" in character dialogue when referring to the team ("The Blue Devils dominated tonight")
- Create original character names, visual designs, and personas inspired by fan culture

### What to Avoid

| Do NOT | Do Instead |
|--------|------------|
| Name a character "The Cameron Crazy" or "Cameron Crazie" | Use original names like "The Cameron Phantom" |
| Use "Cameron Crazies" as a product/project name or branding | Use "HackDuke Superfan" as the project name |
| Reproduce the Blue Devil mascot logo | Create original character visual designs |
| Use Duke logos on project materials | Use original project branding |
| Imply Duke endorses or sponsors the project | Include clear non-affiliation disclaimers |
| Sell merchandise with Duke marks | Keep the project non-commercial |

### Recommendations for the Project

1. **Maintain existing disclaimers** — The README and soul.md disclaimers are good. Keep them.
2. **All new character `soul.md` files** should include a non-affiliation disclaimer for their respective school (this should be added to the TEMPLATE).
3. **When referencing "Cameron Crazies" in documentation** (like workflow.md content pillars), treat it as cultural commentary — describing the phenomenon, not using it as branding. This falls under nominative fair use.
4. **Never use trademarked terms in:** repository name, npm package name, domain name, social media handles, or marketing materials.
5. **Visual assets:** Do not use Duke's official colors in a way that reproduces their logo. Original character art with blue face paint (a generic fan activity) is fine; reproducing the interlocking "D" logo is not.
6. **Consider adding a `TRADEMARK-NOTICE.md`** to the repo root with consolidated attribution and disclaimer language that covers all schools as the project expands.

---

## 3. Long-Term Community & Mentorship Strategy

### The Opportunity

The HackDuke Superfan project has natural community-building advantages:

- **Low barrier to entry:** Creating a character requires no code — just four markdown/JSON files
- **School pride as motivation:** Every university's students want to see their school represented
- **Viral content potential:** AI-generated superfan videos are inherently shareable
- **Cross-school expansion:** Every new school is a new community of potential contributors
- **Rivalry system:** Rap battles between schools create natural engagement loops

### Workshop Model: "Build Your School's AI Superfan"

A repeatable 90-minute workshop format for university hackathons and tech meetups:

| Time | Activity | Details |
|------|----------|---------|
| 0-15 min | **Demo** | Show Cameron Phantom and Franklin Street Frank videos. Show a rap battle. Hook the audience. |
| 15-35 min | **How Characters Work** | Walk through soul.md, scene-rules.md, workflow.md, and traits.json. Explain what each file controls. |
| 35-65 min | **Build Your Character** | Participants research their school's fan culture (using this document's methodology) and create all four character files. |
| 65-80 min | **Generate a Test Video** | Use the platform to generate a short video with each participant's character. |
| 80-90 min | **Submit a PR** | Walk through forking, branching, and submitting a PR to the repo. First open-source contribution for many students. |

**Workshop materials should live in the repo** in a `workshops/` folder containing:
- Facilitator guide (how to run the workshop)
- Participant handout (step-by-step character creation)
- Slide deck template
- Fan culture research worksheet (what to look for: booster clubs, student sections, rivalries, traditions, chants, famous fans)

**Each workshop produces tangible open-source contributions** — new character PRs that can be merged into the project.

### Mentorship Pipeline: Hackathon to Contributor to Intern

A structured progression from first-time hackathon participant to ongoing collaborator:

**Tier 1 — Hackathon Participant**
- Build a character or workflow improvement during the event
- Submit a PR
- Get feedback from VIP Play mentors on-site
- Receive recognition in the project's contributor credits

**Tier 2 — Ongoing Contributor**
- Continue improving their character or building features after the hackathon
- Tackle issues tagged with `good-first-issue`
- Receive PR reviews and guidance from the VIP Play team
- Join a contributors Discord/Slack channel for async support

**Tier 3 — Community Mentor**
- Top contributors invited to mentor at future hackathons
- Review incoming PRs from new contributors
- Help shape the project roadmap
- Given write access to the repository

**Tier 4 — Intern / Collaborator**
- Per the existing challenge description: "Top performers will be invited to continue working with VIP Play after the hackathon"
- Formalized internship or collaboration opportunity
- Work on core platform features (edge functions, video pipeline, new AI integrations)

**Precedents:** This pipeline mirrors successful models like Harvard HSIL Hackathon's post-hackathon Venture Incubation Program and the APRU Tech Policy Hackathon's post-hackathon mentorship/internship pipeline.

### GitHub Community Activations

#### Immediate (Before HackDuke)

1. **Enable GitHub Discussions** on the repo with categories:
   - "Character Ideas" — Pitch a character before building it
   - "Show & Tell" — Share generated videos
   - "Technical Help" — Setup and contribution questions
   - "Feature Requests" — Platform improvement ideas

2. **Create issue templates:**
   - Character Proposal (school name, character concept, rivalry pairings)
   - Bug Report (standard template)
   - Feature Request (standard template)

3. **Create a PR template** that includes:
   - Character name and school
   - Character video link (if applicable)
   - Checklist: all 4 files included, disclaimer present, tested locally

4. **Tag existing issues with `good-first-issue`** to signal contribution opportunities

#### Medium-Term (After HackDuke)

5. **Contribution Leaderboard** — Use GitHub Actions to auto-generate a `CONTRIBUTORS.md` with:
   - Characters created per contributor
   - PRs merged
   - Schools covered
   - Updated automatically on merge to main

6. **Character Showcase** — A `gallery/` section in the README or a dedicated page featuring:
   - Best community-created characters with video links
   - Creator credit and GitHub profile links
   - "Character of the Month" highlight

7. **Monthly Character Challenge** — Post a monthly issue with a theme:
   - "Create a superfan for a Big 12 school"
   - "Create a rivalry pair — two characters that hate each other"
   - "Create a character for a non-basketball sport"
   - Winners get featured in the showcase

8. **GitHub Actions CI for Character Validation** — Automated checks on character PRs:
   - All 4 files present (soul.md, scene-rules.md, workflow.md, traits.json)
   - traits.json is valid JSON and matches expected schema
   - Non-affiliation disclaimer present in soul.md
   - Folder naming follows kebab-case convention

#### Long-Term (Ongoing)

9. **GitHub Campus Experts Integration** — Connect with Duke's GitHub Campus Expert (if one exists) or encourage a hackathon participant to apply. Campus Experts receive:
   - Event sponsorship and swag from GitHub
   - Training on community building
   - A network of student leaders at other universities
   - This creates a natural bridge to expand the project to other campuses

10. **Cross-School Expansion Strategy** — Each new school character submission requires:
    - Fan network research (using the methodology from Section 1 as a template)
    - Original character creation
    - Trademark review for that school's marks
    - This creates an educational loop: "learn the culture, build the character, contribute to open source"

11. **Hackathon Circuit** — Take the workshop format to other university hackathons:
    - HackNC (UNC), HackGT (Georgia Tech), VandyHacks (Vanderbilt), HackMIT, etc.
    - Each event adds that school's character to the project
    - Build a network of student contributors across the ACC and beyond

### Open Source Community Best Practices

The project's **CONTRIBUTING.md** is already solid with three clear contribution tracks (characters, prompts, features). Additional recommendations:

| Addition | Purpose |
|----------|---------|
| Issue templates | Lower the barrier to proposing characters and reporting bugs |
| PR template with video link field | Ensure character submissions include a demo |
| CI validation for character files | Automated quality checks on character PRs |
| `HALL_OF_FAME.md` | Recognize top contributors and hackathon winners |
| TEMPLATE disclaimer addition | Ensure all new characters include non-affiliation language |
| `CODEOWNERS` file | Route character PRs to character reviewers, code PRs to engineering reviewers |

---

## Summary

| Area | Key Finding |
|------|------------|
| **Fan Networks** | Duke has a rich ecosystem of official (Iron Dukes, K-ville) and independent (DBR, Ball Durham, Devils Den) fan infrastructure. The project can tap into these as content sources and community connectors. |
| **Trademark Safety** | "Cameron Crazies" is a registered trademark actively enforced by Duke. The project is already well-positioned with original character names and disclaimers. Maintain nominative fair use practices and never use trademarked terms as product branding. |
| **Community Strategy** | The character creation system is a natural on-ramp for open source contribution. A repeatable workshop format, structured mentorship pipeline, and GitHub community features can turn hackathon participants into long-term contributors. |

---

*This document is part of the HackDuke Superfan project. Not affiliated with, endorsed by, or sponsored by Duke University.*
