# Eve Tutor: Architecture

This document explains how **Eve Tutor** is put together: what its parts are, how they talk to each other, and why it was built this way.

## 1. Overview

Eve Tutor runs on [Vercel Eve](https://eve.dev) (`v1.11.0`). In Eve, the files and folders inside `agent/` and `evals/` decide what the app does when it runs.

The app uses two agents, each with one job:

- **Root Agent:** picks a scenario and holds the practice conversation with the learner.
- **Feedback Coach:** reviews a finished practice session and writes structured feedback.

```mermaid
flowchart TD
    Client["Learner<br/>Terminal UI / HTTP Client"]
    Channel["Eve Channel<br/>agent/channels/eve.ts"]

    subgraph Root["Root Agent"]
        RConfig["agent.ts<br/>Groq Model · 128k Context"]
        RPrompt["instructions.md<br/>Practice & Delegation"]
        RSkill["conversation-practice<br/>Skill + Level Pacing"]
        T1["pick_scenario"]
        T2["lookup_word"]
    end

    subgraph Coach["Feedback Coach Subagent"]
        SConfig["agent.ts<br/>Groq Model · 128k Context"]
        SPrompt["instructions.md<br/>Assessment & Feedback"]
        SSkill["honest-kind-feedback Skill"]
        T3["score_session"]
    end

    subgraph External["External Services"]
        Groq["Groq API"]
        Dictionary["Free Dictionary API"]
    end

    Evals["Evaluation Suite<br/>evals/*.eval.ts"]

    Client <--> Channel
    Channel <--> Root

    Root -->|"Feedback request<br/>After at least 3 learner turns"| Coach

    RConfig <--> Groq
    SConfig <--> Groq
    T2 --> Dictionary

    Evals -->|"Scripted HTTP sessions"| Channel
```

## 2. Components

| Component | Where it lives | What it does |
|---|---|---|
| Root Agent | `agent/agent.ts` | Runs the practice conversation and uses tools. |
| Practice State & Hook | `agent/lib/practice-state.ts`, `agent/hooks/track-practice.ts` | Tracks real practice turns deterministically (excluding setup, pause, and vocab-help turns) and preserves the transcript. |
| Model Failover | `agent/lib/model.ts` | Fails over on retryable errors across Groq models and AI Gateway; fails fast on non-retryable client/auth errors. |
| Instructions | `agent/instructions.md` | Tells the agent how to role-play, how to start a session, when to pass the session to the Feedback Coach, and enforces scope/anti-injection guardrails. |
| Tools | `agent/tools/` | Picks a scenario and looks up word definitions. |
| Conversation Skill | `agent/skills/conversation-practice/` | Sets the pace for each difficulty level and how to help the learner. |
| Feedback Coach | `agent/subagents/feedback_coach/` | Reads the learner's transcript and writes structured feedback. |
| Feedback Tool | `agent/subagents/feedback_coach/tools/` | Calculates the session score. |
| Feedback Skill | `agent/subagents/feedback_coach/skills/` | Sets the scoring standards and the tone of the feedback. |
| Channel | `agent/channels/eve.ts` | Lets learners reach the agent through HTTP or the terminal. |
| Evaluations | `evals/` | Tests setup, conversation behaviour, tool use, and the hand-off between agents. |

## 3. Key Design Decisions

### 3.1 Practice and evaluation are kept separate

Two agents handle two different jobs.

**Root Agent**
- Picks the scenario and plays the role.
- Keeps track of the conversation.
- Does not interrupt to correct grammar.
- Hands the finished session to the Feedback Coach.

**Feedback Coach**
- Works as its own subagent.
- Receives the scenario details and the learner's exact words.
- Has its own instructions, skill, and scoring tool.
- Writes feedback that is structured and backed by evidence.

The Feedback Coach cannot see the Root Agent's message history. So when the Root Agent hands over a session, it must pass along the information the Coach needs.

### 3.2 Each skill belongs to one agent

Skills are loaded only when needed, and each skill belongs to the agent that declares it.

| Skill | Belongs to | Purpose |
|---|---|---|
| `conversation-practice` | Root Agent | Pacing, adjusting to difficulty, and helping the learner. |
| `honest-kind-feedback` | Feedback Coach | Scoring standards and guidelines for constructive feedback. |

This keeps each agent focused and avoids loading unrelated instructions into every conversation.

### 3.3 Direct connection to Groq with automatic failover

Both agents use `createResilientModel()` from `agent/lib/model.ts`, which tries:

```typescript
groq("openai/gpt-oss-120b") // primary, then groq("qwen/qwen3.8-27b"), groq("openai/gpt-oss-20b"), and AI Gateway if configured
```

Groq is connected through `@ai-sdk/groq`. The API key is provided in the `GROQ_API_KEY` environment variable.

**Failover & streaming note:** `createResilientModel()` retries on `404`, `408`, `429`, `5xx`, and network errors, skips duplicate same-provider calls on `401`/`403`, and fails fast on `400`/`413`/`422`/`AbortError`. Failover applies to initial stream creation (`doStream`); once a stream has started emitting chunks, mid-stream fallback cannot safely occur without duplicating partial output.

Both agents also declare this setting:

```typescript
modelContextWindowTokens: 128_000
```

Eve needs the context window size to manage long conversations (compaction). Declaring it here means Eve does not have to get it from AI Gateway model information.

### 3.4 The score is calculated by code

The Feedback Coach rates the learner from 1 to 5 on six dimensions. The `score_session.ts` tool then applies fixed weights to produce the overall percentage, the performance band, and the weakest dimensions.

| Dimension | Weight |
|---|---:|
| Goal Achievement | 25% |
| Clarity | 20% |
| Relevance | 15% |
| Vocabulary | 15% |
| Grammar | 15% |
| Engagement | 10% |
| **Total** | **100%** |

This way, the model judges quality and the code does the maths.

### 3.5 Tests that don't need an AI Gateway judge model

The project uses fixed checks instead of `t.judge()`:

- `t.succeeded()`
- `t.calledTool()`
- `t.calledAgent()`
- `messageIncludes()`
- `t.check()`

Because of this, the tests run on the project's Groq setup and need no separate AI Gateway judge model.

## 4. Dependencies

### Packages

| Package | Purpose |
|---|---|
| `eve` (`^1.11.0`) | Agent framework and runtime |
| `ai` (`^7.0.172`) | AI SDK |
| `@ai-sdk/groq` | Groq model provider |
| `zod` (`4.6.7`) | Input validation and schemas |
| `@vercel/connect` (`2.9.2`) | Authentication and connection utilities |

### External services

| Service | Endpoint | Used for |
|---|---|---|
| Groq API | `https://api.groq.com/openai/v1/chat/completions` | Runs the language model for the Root Agent and the Feedback Coach. |
| Free Dictionary API | `https://api.dictionaryapi.dev/api/v2/entries/en/<word>` | Gives English word definitions through `lookup_word`. |

The dictionary API is called only when a learner asks for a word definition.

## 5. Summary

Eve Tutor splits its work into clear parts:

- The **Root Agent** runs the practice conversation.
- The **Feedback Coach** reviews the session afterwards.
- **Tools** do specific tasks and calculations.
- **Skills** give each agent its own guidance.
- The **Channel** connects the learner to the agent.
- **Evaluations** check that the important behaviour works.

Because each part has one job, you can change conversation, scoring, or runtime setup without breaking the others.