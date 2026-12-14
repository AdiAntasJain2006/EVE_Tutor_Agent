# eve-tutor: The Speaking Practice Gap

eve-tutor is a conversation practice partner for job seekers and language learners. It is built on [Vercel eve](https://eve.dev) (`v1.11.0`).

**How it works:**
1. The learner practises a realistic conversation, such as a job interview, a call with an upset customer, or an everyday chat. The agent plays the other person and never interrupts mid-turn.
2. When the learner asks for feedback, a specialist `feedback_coach` subagent takes over. It gives honest, kind feedback based on evidence from the conversation, including a **Before & After** rewrite.

## Which eve features are used, and why

| Feature | Files | Why it fits |
| --- | --- | --- |
| **Instructions** | `agent/instructions.md` | Keeps the non-judgemental role-play strictly apart from the coaching afterwards. Also contains guardrails against prompt injection. |
| **Tools** | `pick_scenario.ts`, `lookup_word.ts`, `score_session.ts` | Builds scenarios (including the job description in `customContext`), looks up English definitions on request, and calculates weighted scores the same way every time. |
| **Skills** | `conversation-practice/SKILL.md`, `honest-kind-feedback/SKILL.md` | Keeps the base prompts short. Level pacing, Hindi and first-language code-switching bridges, and Indian English sensitivity load only when needed. |
| **Subagents** | `agent/subagents/feedback_coach/` | Gives grading to a dedicated coach with its own rubric and its own `score_session` tool, so the role-play stays clean. |
| **Channels** | `agent/channels/eve.ts` | Provides the built-in `/eve/v1/...` HTTP channel and terminal UI (`localDev` + `vercelOidc`). |
| **Evals** | `evals/*.eval.ts` (6 cases) | Checks setup, no corrections mid-turn, word lookup, the guard against early feedback, full delegation to `feedback_coach`, and resistance to prompt injection. |

## Environment variables

Create a `.env` file in the project root with:

- `GROQ_API_KEY`: a free-tier Groq API key (no credit card needed) from [console.groq.com/keys](https://console.groq.com/keys).

Never commit `.env` or share your key. `.gitignore` already excludes `.env` and `.env.*`.

## How to run

```bash
# 1. Install dependencies
npm install

# 2. Add GROQ_API_KEY to .env

# 3. Start the interactive terminal UI
npm exec -- eve dev

# 4. Run the TypeScript typecheck and the automated evals
npm run typecheck
npm exec -- eve eval
```

## Example conversations

### Example 1: Pooja Yadav, customer support interview and angry customer (English, intermediate)

- **Learner:** `job_interview, intermediate, English. Company: Skyline Holidays customer support ("Handle customer queries over chat and phone. Rebook flights and hotels. Stay calm with upset customers.").`
- **Agent:** Calls `pick_scenario`, states her goal in one sentence, and opens in character: *"Thanks for joining today. To start, could you tell me a bit about yourself and why you'd like to work in customer support at Skyline Holidays?"*
- **Learner:** *"Myself Pooja Yadav, I am from Indore, I have done B.Com, I am very hardworking person."*
- **Agent (stays in character, no correction):** *"Thanks, Pooja. Imagine a customer calls saying their flight was cancelled and nobody is helping them. How would you respond?"*
- **Learner:** *"Sorry sir, actually what happened is... I am not knowing the policy, please wait."*
- **Learner:** `/feedback`
- **Agent (`feedback_coach`):** Returns these sections:
  - **Result**
  - **What worked** (with an exact quote)
  - **Fix next** (up to 3 high-impact fixes, such as *"Myself Pooja"* → *"I'm Pooja"*, and a calm fallback for *"I am not knowing the policy"*)
  - **Before & After**
  - **Next drill**

### Example 2: Ritesh, ordering food in German (German, beginner / A1)

- **Learner:** `daily_life, beginner, German. Topic: ordering food at a cafe.`
- **Agent:** Calls `pick_scenario`, states his goal, and opens in simple A1 German: *"Hallo! Willkommen. Was möchten Sie heute bestellen?"*
- **Learner:** *"Ich möchte ein Kaffee, bitte. Und... uh, bill please?"*
- **Agent (gently bridges the code-switching, stays in character):** *(Auf Deutsch: "Die Rechnung, bitte.")* *"Gerne! Ein Kaffee. Möchten Sie auch etwas essen?"*
- **Learner:** `/feedback`. He receives honest, kind feedback suited to A1 level, plus a short speaking drill.

### Example 3: Salary negotiation (English, advanced)

- **Learner:** `negotiation, advanced, English. Topic: negotiating a 15% higher base salary after a job offer.`
- **Agent:** Calls `pick_scenario`, states the goal, and opens with realistic pressure: *"We're happy to offer you the position at the terms we discussed. How do you feel about it?"*
- **Learner:** *"I'm excited about the role, but based on my 3 years of support experience, I was hoping for 15% higher."*
- **Agent (pushes back respectfully):** *"We have a tight band for this level—what makes 15% the right number compared to our current offer?"*
- **Learner:** Gives 2 more turns justifying impact, then types `end session`. `feedback_coach` scores persuasiveness and gives a **Before & After** for a firmer counter-offer.

### Example 4: Hotel check-in problem and word lookup (English, intermediate)

- **Learner:** `travel, intermediate, English`
- **Agent:** Calls `pick_scenario` and opens: *"Good evening, welcome. Do you have a reservation with us?"*
- **Learner:** *"Yes, under Sharma, but wait—what does 'complimentary' mean?"*
- **Agent:** Calls `lookup_word` (English only), answers in one line (*"'Complimentary' means given free of charge, like a complimentary breakfast."*), and returns to the scene: *"I see your booking here, Mr. Sharma—it looks like we only have a twin room left instead of a king. How would you like to proceed?"*
- **Learner:** Completes 3+ practice turns, then types `/feedback` for targeted feedback and a next drill.

## Production capabilities

- **Real-time streaming:** eve streams each turn over SSE through `GET /eve/v1/session/:id/stream` (`text.delta`, `tool.started`, `turn.ended`).
- **Durable sessions:** sessions run on durable workflows keyed by `sessionId`, so they survive process restarts.
- **Model failover and gateway fallback (`agent/lib/model.ts`):** `createResilientModel()` switches automatically if the active model or provider goes down. It tries these in order:
  1. `groq("openai/gpt-oss-120b")`
  2. `groq("qwen/qwen3.8-27b")`
  3. `groq("openai/gpt-oss-20b")`
  4. Vercel AI Gateway, using `gateway("openai/gpt-6-luna-fast")` when `AI_GATEWAY_API_KEY` is set