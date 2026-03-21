# Character Definitions Guide

Characters are the heart of the Superfan platform. Each character is a fictional superfan persona that drives how AI-generated sports content looks, sounds, and feels — across videos, social posts, chatbots, audio, and every other fan engagement vertical. When a user selects a character and a sports story, the system uses the character's definition files to generate content that feels authentic to that character.

The starter character is **Trent Pole** — a Duke basketball super fan who got fully camerooned through K-Ville tenting season. He survived six weeks of 3am siren checks in January, passed the basketball trivia placement test cold, and came out the other side permanently changed. His character files demonstrate how to capture authentic fan culture — the rituals, the language, the earned loyalty — in a way that AI can reproduce consistently. Use him as your base, take him in a new direction, or build an entirely new character.

> **Disclaimer:** All characters in this project are fictional fan personas created for a student hackathon. They are not affiliated with, endorsed by, or representative of any university, athletic program, or real person.

## How Characters Work

A character is a directory containing four files that together define everything the AI needs to know:

```
characters/
  your-character-slug/
    soul.md            # WHO the character is
    scene-rules.md     # HOW scenes are filmed
    workflow.md        # WHAT content they cover
    traits.json        # Quick-reference personality data
```

These files are injected into AI prompts at different stages of the content pipeline. The more specific and vivid your writing, the better the output.

## The Four Files

### soul.md — Character Soul

This is the character's identity document. It tells the AI _who_ this person is.

**Controls:**
- Personality, backstory, and motivations
- On-camera appearance (what the character looks like in generated video)
- Speaking style and vocabulary
- Emotional range and energy level

The soul doc is used by the script generator (OpenAI GPT-4o) to write dialogue that sounds like this specific character, and by the content generation engines to create a consistent identity across all formats.

### scene-rules.md — Scene Rules

This is the technical direction document. It tells the AI _how_ to film this character.

**Controls:**
- Video engine settings (engine, segment duration)
- Dialogue constraints (word count per scene, delivery style)
- Default camera settings and environments
- Scene structure patterns

Scene rules ensure that generated video segments are the right length, have the right pacing, and match the character's energy.

### workflow.md — Content Workflow

This is the editorial strategy document. It tells the AI _what_ this character talks about.

**Controls:**
- Rival teams and how the character feels about them
- Content pillars (recurring themes and topics)
- Story sources and angles
- Seasonal content calendar (optional)

The workflow doc helps the script generator pick the right angle for a story and ensures the character stays on-brand.

### traits.json — Traits & Catchphrases

A structured JSON file containing arrays of personality traits and signature catchphrases.

**Controls:**
- `personality_traits` — short descriptors used in content generation prompts (e.g., "theatrical", "intense", "trash-talking")
- `catchphrases` — signature lines the character uses frequently, injected into scripts

These are pulled directly into prompts as arrays, so keep them concise and punchy.

## How Characters Flow Into the Content Pipeline

```
1. User selects a character + sports story
                    |
2. create-script-plan reads soul.md, scene-rules.md, workflow.md, traits.json
   and sends them to GPT-4o to generate a multi-scene script
                    |
3. generate-veo-video reads the script + traits + scene-rules
   and sends scene 1 to the video engine (Veo3)
                    |
4. poll-veo-status waits for the video to render
                    |
5. User reviews each scene, approves or requests a redo
                    |
6. advance-scene / redo-scene moves through remaining scenes
                    |
7. stitch-scenes combines all approved scenes into a final MP4
```

At every stage, the character's definition files influence the output. The soul shapes the dialogue, the scene rules shape the visuals and pacing, the workflow shapes the editorial angle, and the traits provide quick-hit personality markers. This same character system powers all output formats — video, audio, chat, social media, and beyond.

## Creating a New Character

### Step 1: Pick a concept

Come up with a fictional superfan persona. Think about:
- What team/school are they obsessed with?
- What makes them unique? (costume, speaking style, backstory)
- What's their relationship with rival fans?
- Are they funny? Intense? Wholesome? Unhinged?

### Step 2: Copy the template

```bash
cp -r characters/TEMPLATE characters/your-character-slug
```

Use a URL-friendly slug: lowercase, hyphens instead of spaces.

### Step 3: Fill in soul.md

Start here — this is the most important file. Write in vivid, specific language. Don't say "he's funny." Say "he laughs at his own jokes before the punchline lands, slapping his knee so hard his sunglasses fall off."

Key sections:
- **Who He/She Is** — bullet points covering backstory, personality, quirks
- **On Camera Look** — exactly what the character looks like (this becomes the video prompt)
- **Personality Traits** — 5-8 short descriptors
- **Catchphrases** — 4-6 signature lines

### Step 4: Fill in scene-rules.md

Unless you have a specific reason to change them, start with these defaults:
- Engine: `veo3`
- Segment duration: `6-10s`
- Dialogue: `18-22 words per scene`
- Delivery: `raw, loud, direct-to-camera`

Customize the default setting to match your character (arena, tailgate, living room, etc.).

### Step 5: Fill in workflow.md

Define:
- **Primary rival** — the one team they trash-talk the most
- **Secondary rivals** — other teams they have opinions about
- **Content pillars** — 4-6 recurring themes for their videos

### Step 6: Fill in traits.json

Pull your personality traits and catchphrases from soul.md into the structured JSON format. These should match exactly.

### Step 7: Test it

Generate content using your character and see how it feels. Iterate on the definition files based on the output. The most common issue is dialogue that doesn't sound distinct enough — make the soul doc more specific.

## Tips for Writing Good Character Definitions

1. **Be specific, not generic.** "Passionate sports fan" could be anyone. "A guy who painted his entire garage in school colors and named his dog 'Swish'" is a character.

2. **Write the on-camera look like a casting call.** The video engine needs concrete visual details: clothing, face paint patterns, accessories, body language.

3. **Give them a voice.** Read your catchphrases out loud. Do they sound like a real person yelling at a TV? Good. Do they sound like a marketing document? Rewrite them.

4. **Embrace the rivalry.** The best sports content comes from genuine rivalry dynamics. Make your character have strong opinions about specific opponents.

5. **Keep catchphrases short.** They need to fit in 6-10 second video clips. Three to eight words is ideal.

6. **Think about contrast.** The best character pairings have opposing personalities. If one character is loud and chaotic, their rival should be cool and calculated (or even louder and more chaotic).

7. **Avoid real people.** Don't reference real coaches, players, or public figures by name. Create fictional superfan personas, not impersonations.

8. **Have fun with it.** These are over-the-top fan characters for a hackathon project. Lean into the absurdity. The more personality you pack in, the better the content will be.
