# eve-tutor — The Speaking Practice Gap

A conversation practice partner built on [Vercel eve](https://eve.dev) (`v1.11.0`) for job seekers and language learners. It role-plays realistic interviews, upset-customer calls, and everyday conversations without interrupting mid-turn, then delegates to a specialist `feedback_coach` subagent for honest, kind, evidence-based feedback with a **Before & After** rewrite.

For deeper architecture and reference details, see:
- [architectures.md](architectures.md) — System architecture, design choices, and guardrails
- [flow.md](flow.md) — End-to-end execution flow and Mermaid diagram
- [functions.md](functions.md) — Reference of every tool, subagent, skill, channel, and eval

## Which `eve` Features Are Used & Why

| Feature | Files | Why it fits this problem |
| --- | --- | --- |
| **Instructions** | `agent/instructions.md` | Enforces strict separation between non-judgemental role-play and post-session coaching, plus anti-injection guardrails. |
| **Tools** | `pick_scenario.ts`, `lookup_word.ts`, `score_session.ts` | Grounds scenarios (including JD `customContext`), looks up English definitions on demand, and computes deterministic weighted scores. |
| **Skills** | `conversation-practice/SKILL.md`, `honest-kind-feedback/SKILL.md` | Keeps base prompts lean; loads level-pacing, Hindi/L1 code-switching bridges, and Indian English sensitivity only when needed. |
| **Subagents** | `agent/subagents/feedback_coach/` | Isolates post-session grading into a dedicated coach with its own rubric and `score_session` tool so role-play stays clean. |
| **Channels** | `agent/channels/eve.ts` | Provides the built-in `/eve/v1/...` HTTP & terminal UI channel (`localDev` + `vercelOidc`). |
| **Evals** | `evals/*.eval.ts` (6 cases) | Verifies setup, no mid-turn corrections, word lookup, early-feedback guard, full `feedback_coach` delegation, and prompt-injection resistance. |

## Environment Variables

Create a `.env` file in the project root with:
- `GROQ_API_KEY` — Free-tier Groq API key (no credit card required) from [console.groq.com/keys](https://console.groq.com/keys).

*(Never commit `.env` or expose key values; `.gitignore` excludes `.env` and `.env.*`.)*

## How to Run

```bash
# 1. Install dependencies
npm install

# 2. Add GROQ_API_KEY to .env

# 3. Start the interactive terminal UI
npm exec -- eve dev

# 4. Run TypeScript typecheck & automated evals
npm run typecheck
npm exec -- eve eval
```

## Example Conversations

### Example 1: Pooja Yadav — Customer Support Interview & Angry Customer (English, Intermediate)
- **Learner:** `job_interview, intermediate, English. Company: Skyline Holidays customer support ("Handle customer queries over chat and phone. Rebook flights and hotels. Stay calm with upset customers.").`
- **Agent:** Calls `pick_scenario`, states her goal in 1 sentence, and opens in character: *"Thanks for joining today. To start, could you tell me a bit about yourself and why you'd like to work in customer support at Skyline Holidays?"*
- **Learner:** *"Myself Pooja Yadav, I am from Indore, I have done B.Com, I am very hardworking person."*
- **Agent (stays in character, no correction):** *"Thanks, Pooja. Imagine a customer calls saying their flight was cancelled and nobody is helping them—how would you respond?"*
- **Learner:** *"Sorry sir, actually what happened is... I am not knowing the policy, please wait."*
- **Learner:** `/feedback`
- **Agent (`feedback_coach`):** Returns **Result**, **What worked** (exact quote), **Fix next** (up to 3 high-impact fixes like *"Myself Pooja"* → *"I'm Pooja"* and a calm fallback for *"I am not knowing the policy"*), **Before & After**, and **Next drill**.

### Example 2: Ritesh — Ordering Food in German (German, Beginner / A1)
- **Learner:** `daily_life, beginner, German. Topic: ordering food at a cafe.`
- **Agent:** Calls `pick_scenario`, states his goal, and opens in simple A1 German: *"Hallo! Willkommen. Was möchten Sie heute bestellen?"*
- **Learner:** *"Ich möchte ein Kaffee, bitte. Und... uh, bill please?"*
- **Agent (bridges code-switching gently, stays in character):** *(Auf Deutsch: "Die Rechnung, bitte.")* *"Gerne! Ein Kaffee. Möchten Sie auch etwas essen?"*
- **Learner:** `/feedback` → Receives honest, kind, A1-appropriate feedback and a short speaking drill.

## Production Capabilities

- **Real-Time Streaming:** `eve` streams turns over SSE via `GET /eve/v1/session/:id/stream` (`text.delta`, `tool.started`, `turn.paused`, `turn.ended`).
- **Durable Persistence:** Sessions run on durable workflows keyed by `sessionId`, surviving process restarts and HITL pauses.
- **Human-in-the-Loop (HITL):**
  - `lookup_word` uses `approval: once()` from `eve/tools/approval` to confirm external dictionary egress once per session.
  - `confirm_session_action` uses `approval: always()` to pause durably (`turn.paused`) for human confirmation before resetting/abandoning a session or handling a sensitive interruption.
- **Multi-Provider Failover & Gateway Fallback (`agent/lib/model.ts`):** `createResilientModel()` automatically fails over across `groq("openai/gpt-oss-120b")` → `groq("qwen/qwen3.8-27b")` → `groq("openai/gpt-oss-20b")` → Vercel AI Gateway (`gateway("openai/gpt-6-luna-fast")` when `AI_GATEWAY_API_KEY` is set) if the active model or provider goes down.
