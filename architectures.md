# Eve Tutor — Architecture

This document describes the system architecture, component boundaries, runtime interactions, and key design decisions behind **Eve Tutor**.

## 1. Architectural Overview

Eve Tutor is built on [Vercel Eve](https://eve.dev) (`v1.11.0`), a filesystem-first agent framework in which files and directories under `agent/` and `evals/` define the application's runtime components.

The architecture follows a two-agent design:

- **Root Agent:** Manages scenario selection and conversation practice.
- **Feedback Coach:** Evaluates completed practice sessions and generates structured feedback.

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

## 2. Architectural Components

| Component | Location | Responsibility |
|---|---|---|
| Root Agent | `agent/agent.ts` | Manages conversation practice and tool execution. |
| Instructions | `agent/instructions.md` | Defines role-play behaviour, session setup, and delegation rules. |
| Tools | `agent/tools/` | Provides scenario selection and dictionary lookup. |
| Conversation Skill | `agent/skills/conversation-practice/` | Defines difficulty-based pacing and learner support. |
| Feedback Coach | `agent/subagents/feedback_coach/` | Evaluates the learner's transcript and generates structured feedback. |
| Feedback Tool | `agent/subagents/feedback_coach/tools/` | Computes deterministic session scores. |
| Feedback Skill | `agent/subagents/feedback_coach/skills/` | Defines scoring calibration and feedback tone. |
| Channel | `agent/channels/eve.ts` | Exposes the agent through HTTP and terminal interfaces. |
| Evaluations | `evals/` | Tests setup, conversation behaviour, tool usage, and agent delegation. |

## 3. Key Design Decisions

### 3.1 Separation of Practice and Evaluation

Eve Tutor separates conversation practice from performance evaluation using two agents.

**Root Agent**
- Handles scenario selection and role-play.
- Maintains the conversational context.
- Avoids interrupting practice with grammar corrections.
- Delegates completed sessions to the feedback specialist.

**Feedback Coach**
- Operates as an independent subagent.
- Receives scenario metadata and the verbatim learner transcript.
- Uses a dedicated instruction set, skill, and scoring tool.
- Produces structured, evidence-based feedback.

Since the subagent does not inherit the root agent's message history, the root agent explicitly passes the relevant session information during delegation.

### 3.2 Agent-Scoped Skills

Skills are scoped to the agent that declares them and loaded on demand.

| Skill | Assigned Agent | Purpose |
|---|---|---|
| `conversation-practice` | Root Agent | Conversation pacing, difficulty adaptation, and learner support. |
| `honest-kind-feedback` | Feedback Coach | Scoring calibration and constructive feedback guidelines. |

This keeps agent responsibilities isolated and avoids loading unrelated instructions into every interaction.

### 3.3 Direct Groq Provider Integration

Both agents use:

```typescript
groq("openai/gpt-oss-120b")
```

The provider is configured through `@ai-sdk/groq`, with `GROQ_API_KEY` supplied through environment variables.

The agents explicitly declare:

```typescript
modelContextWindowTokens: 128_000
```

This provides Eve with the context-window information required for its compaction configuration without relying on AI Gateway model metadata.

### 3.4 Deterministic Session Scoring

Session scoring is implemented in `score_session.ts` rather than delegated entirely to the language model.

The Feedback Coach produces six integer scores on a scale of 1–5. The scoring tool applies predefined weights to calculate the overall percentage, performance band, and weakest dimensions.

| Dimension | Weight |
|---|---:|
| Goal Achievement | 25% |
| Clarity | 20% |
| Relevance | 15% |
| Vocabulary | 15% |
| Grammar | 15% |
| Engagement | 10% |
| **Total** | **100%** |

This separates qualitative assessment from deterministic score calculation.

### 3.5 Gateway-Free Evaluation

The project uses deterministic evaluation assertions instead of `t.judge()`.

The evaluation suite uses assertions such as:

- `t.succeeded()`
- `t.calledTool()`
- `t.calledAgent()`
- `messageIncludes()`
- `t.check()`

This allows the evaluation suite to run without a separate AI Gateway judge-model configuration, using the project's Groq provider setup.

## 4. Runtime Dependencies

The project uses the following core packages:

| Package | Purpose |
|---|---|
| `eve` (`^1.11.0`) | Agent framework and runtime |
| `ai` (`^7.0.172`) | AI SDK |
| `@ai-sdk/groq` | Groq model provider |
| `zod` (`4.6.7`) | Input validation and schemas |
| `@vercel/connect` (`2.9.2`) | Authentication and connection utilities |

### External Services

| Service | Endpoint | Usage |
|---|---|---|
| Groq API | `https://api.groq.com/openai/v1/chat/completions` | LLM inference for the root agent and feedback coach. |
| Free Dictionary API | `https://api.dictionaryapi.dev/api/v2/entries/en/<word>` | English word definitions through `lookup_word`. |

The dictionary API is called only when a learner requests a word definition.

## 5. Architectural Summary

Eve Tutor uses a modular, filesystem-first architecture with clearly separated responsibilities:

- The **Root Agent** manages interactive conversation practice.
- The **Feedback Coach** handles post-session evaluation.
- **Tools** perform structured operations and deterministic calculations.
- **Skills** provide agent-specific behavioural guidance.
- **Channels** expose the system through supported interfaces.
- **Evaluations** verify important runtime behaviours.

This separation keeps conversation management, assessment logic, and runtime integration independently maintainable.