# Eve Tutor

An AI-powered conversation practice partner built with [Vercel Eve](https://eve.dev) (`v1.11.0`).

Eve Tutor helps learners practise realistic everyday and professional conversations through scenario-based role-play. It stays in character during practice instead of interrupting with corrections, then delegates the session transcript to a specialist `feedback_coach` subagent for honest, kind, and evidence-based feedback.

## Documentation

| Document | Description |
|---|---|
| [flow.md](flow.md) | End-to-end execution flow and architecture diagram |
| [functions.md](functions.md) | Reference for tools, subagents, skills, channels, and evaluations |

## Prerequisites

- Node.js 24+ (or 26.x)
- npm
- A Groq API key from [Groq Console](https://console.groq.com/keys)

The project uses Groq's `openai/gpt-oss-120b` model through the `@ai-sdk/groq` provider. A Groq API key is required; the project does not use an OpenAI API key.

## Installation & Configuration

Clone the repository and install its dependencies:

```bash
npm install
```

Create a `.env` file in the project root and add your Groq API key:

```env
GROQ_API_KEY=gsk_...
```

The root agent (`agent/agent.ts`), feedback subagent (`agent/subagents/feedback_coach/agent.ts`), and evaluation judge (`evals/evals.config.ts`) use the same Groq model configuration.

## Running Eve Tutor

Start the interactive terminal interface:

```bash
npm exec -- eve dev
```

### Practice Workflow

**1. Configure a session**

Choose a scenario, difficulty level, and language.

Supported scenarios:

- `job_interview`
- `small_talk`
- `customer_service`
- `negotiation`
- `travel`

Supported levels: `beginner`, `intermediate`, and `advanced`.

Language defaults to `English`.

Example:

```text
job_interview, intermediate, English
```

**2. Practise the conversation**

- Respond naturally and stay engaged in the role-play.
- Eve remains in character and avoids interrupting the conversation with grammar corrections.
- Ask for a word definition whenever needed.
- Type `pause` to temporarily step out of the scenario.

**3. Get session feedback**

After at least three learner turns, request feedback using:

```text
/feedback
```

You can also use `feedback` or `end session`.

The `feedback_coach` subagent evaluates the conversation across six dimensions and returns four sections:

- **Result** — Overall performance assessment.
- **What worked** — Effective parts of the conversation.
- **Fix next** — Areas that need improvement.
- **Next drill** — A focused exercise for further practice.

## Running Evaluations

The project includes automated evaluations under `evals/`.

These evaluations run scripted scenarios against a temporary server. They are separate from an interactive `eve dev` session.

Run all evaluations:

```bash
npm exec -- eve eval
```

Run a specific evaluation:

```bash
npm exec -- eve eval session-setup
```

List discovered evaluations:

```bash
npm exec -- eve eval --list
```

Enable detailed logs:

```bash
npm exec -- eve eval --verbose
```

## Typecheck & Build

Run the TypeScript type checker:

```bash
npm run typecheck
```

Build the project:

```bash
npm run build
```

## Project Structure

```text
eve-tutor/
├── package.json
├── tsconfig.json
├── .env
├── .env.example
├── README.md
├── flow.md
├── functions.md
│
├── agent/
│   ├── agent.ts
│   ├── instructions.md
│   │
│   ├── channels/
│   │   └── eve.ts
│   │
│   ├── tools/
│   │   ├── pick_scenario.ts
│   │   └── lookup_word.ts
│   │
│   ├── skills/
│   │   └── conversation-practice/
│   │       ├── SKILL.md
│   │       └── references/
│   │           └── level-pacing.md
│   │
│   └── subagents/
│       └── feedback_coach/
│           ├── agent.ts
│           ├── instructions.md
│           ├── tools/
│           │   └── score_session.ts
│           └── skills/
│               └── honest-kind-feedback/
│                   └── SKILL.md
│
└── evals/
    ├── evals.config.ts
    ├── session-setup.eval.ts
    ├── no-mid-correction.eval.ts
    ├── word-lookup.eval.ts
    ├── feedback-too-short.eval.ts
    └── feedback-session.eval.ts
```

## Architecture Overview

Eve Tutor uses a root agent to manage conversation practice and delegates session evaluation to a dedicated feedback subagent.

- **Root Agent:** Manages scenario selection, role-play, and learner interaction.
- **Tools:** Handle scenario configuration and dictionary lookups.
- **Conversation Practice Skill:** Guides difficulty-level pacing and learner support.
- **Feedback Coach:** Evaluates the completed conversation using a weighted scoring system.
- **Evaluations:** Test important conversation and delegation behaviours.

For implementation details, refer to [flow.md](flow.md) and [functions.md](functions.md).