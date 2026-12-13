# Eve Tutor — Function & Component Reference

This document provides a technical overview of the agents, tools, channels, skills, and evaluation workflows implemented in Eve Tutor.

It describes the responsibility of each component, its inputs and outputs, and how different components interact within the system.

## 1. System Overview

Eve Tutor follows a modular agent architecture consisting of:

| Component | Responsibility |
|---|---|
| Root Agent | Manages conversations and coordinates tool execution. |
| Agent Channel | Exposes the agent through HTTP and terminal interfaces. |
| Root Tools | Handle scenario selection and vocabulary lookup. |
| Feedback Coach | Evaluates completed practice sessions. |
| Skills | Provide specialized behavioral instructions to agents. |
| Evaluations | Verify expected agent behavior through automated tests. |

## 2. Root Agent & Communication Channel

### 2.1 Root Agent

**File:** `agent/agent.ts`

The Root Agent serves as the primary orchestrator of Eve Tutor. It manages learner interactions, coordinates available tools, and delegates session evaluation to the Feedback Coach.

**Configuration:**

| Property | Configuration |
|---|---|
| Initialization | `defineAgent()` |
| Model | `openai/gpt-oss-120b` |
| Provider | Groq (`@ai-sdk/groq`) |
| Authentication | `GROQ_API_KEY` |
| Context Window | 128,000 tokens |

The context window is explicitly configured to support Eve's compaction functionality without depending on AI Gateway metadata.

### 2.2 Eve Communication Channel

**File:** `agent/channels/eve.ts`

**Initialization:** `eveChannel({ auth: [vercelOidc(), localDev()] })`

Exposes Eve through its built-in `/eve/v1/...` HTTP and terminal UI interfaces.

**Authentication methods:**

- `localDev()`: Supports local development and evaluation through `eve dev` and `eve eval`.
- `vercelOidc()`: Authenticates callers accessing a Vercel deployment.

## 3. Root Agent Tools

**Directory:** `agent/tools/`

### 3.1 `pick_scenario`

**File:** `agent/tools/pick_scenario.ts`

**Purpose:** Initializes a role-play session by selecting a conversation scenario, difficulty level, and language.

**Input Schema (Zod):**

| Parameter | Type / Constraints |
|---|---|
| `category` | `job_interview`, `small_talk`, `customer_service`, `negotiation`, `travel` |
| `level` | `beginner`, `intermediate`, `advanced` |
| `language` | String, 1–40 characters; defaults to `English` |

**Processing:**

1. Validates the supplied parameters.
2. Retrieves scenario details from `SCENARIOS[category]`.
3. Retrieves difficulty-specific behavior from `LEVEL_BEHAVIOR[level]`.
4. Constructs the session configuration.

**Output:**

- `category`, `level`, `language`
- `title`: Scenario title.
- `aiRole`: Role assigned to the AI.
- `learnerGoal`: Intended learning objective.
- `openingLine`: Initial conversation statement.
- `partnerBehavior`: Difficulty-specific interaction behavior.
- `successCriteria`: Four-item session checklist.

Unexpected errors are returned as `{ error: string }`.

### 3.2 `lookup_word`

**File:** `agent/tools/lookup_word.ts`

**Purpose:** Retrieves English word definitions during an ongoing practice session.

**Input Schema (Zod):**

| Parameter | Type / Constraints |
|---|---|
| `word` | String, 1–60 characters |

**Processing:**

1. Receives the requested word or short phrase.
2. Sends an HTTP request using JavaScript `fetch()`.
3. Retrieves data from the Free Dictionary API.
4. Extracts the first available meaning and definition.

**API Endpoint:**

`https://api.dictionaryapi.dev/api/v2/entries/en/<word>`

**Output:**

| Field | Description |
|---|---|
| `word` | Requested word. |
| `partOfSpeech` | Grammatical category. |
| `definition` | Retrieved definition. |
| `example` | Example usage. |

Returns `{ error: string }` for HTTP errors, missing definitions, 404 responses, or network failures.

## 4. Feedback Coach Subagent

**Directory:** `agent/subagents/feedback_coach/`

### 4.1 Feedback Coach Agent

**File:** `agent/subagents/feedback_coach/agent.ts`

**Purpose:** Performs post-session evaluation using the learner's conversation transcript and scenario information.

**Configuration:**

| Property | Value |
|---|---|
| Initialization | `defineAgent()` |
| Model | `openai/gpt-oss-120b` |
| Provider | Groq |
| Context Window | 128,000 tokens |

**Activation Conditions:**

The Root Agent delegates evaluation when the learner requests:

- `/feedback`
- `end session`
- `feedback`

The delegation requires at least three learner turns.

**Input Context:**

- Scenario details.
- Learner difficulty level.
- Session objectives.
- Verbatim conversation transcript.

**Feedback Output:**

| Section | Purpose |
|---|---|
| Result | Overall session outcome. |
| What worked | Identifies effective communication. |
| Fix next | Highlights improvement areas. |
| Next drill | Recommends a focused practice exercise. |

The generated feedback is limited to 250 words.

### 4.2 Session Scoring Tool

**File:** `agent/subagents/feedback_coach/tools/score_session.ts`

**Tool:** `score_session`

**Purpose:** Calculates a weighted performance score and identifies the two lowest-scoring evaluation dimensions.

**Input Schema:**

Accepts six integer scores, each ranging from 1 to 5.

| Dimension | Weight |
|---|---:|
| Goal Achievement | 25% |
| Clarity | 20% |
| Relevance | 15% |
| Vocabulary | 15% |
| Grammar | 15% |
| Engagement | 10% |
| **Total** | **100%** |

**Scoring Formula:**

\[
\text{Overall Score} =
\text{round}\left(
\frac{\sum_{i=1}^{6}(S_i \times W_i)}{5}
\times 100
\right)
\]

Where:

- \(S_i\) represents the individual dimension score.
- \(W_i\) represents its corresponding weight.

**Performance Classification:**

| Score | Performance Band |
|---|---|
| 85–100 | Excellent |
| 70–84 | Good |
| 50–69 | Developing |
| Below 50 | Needs Work |

**Output:**

- `overallPercent`: Calculated percentage.
- `band`: Performance classification.
- `weakestDimensions`: Two lowest-scoring dimensions.
- `scores`: Original evaluation scores.

Unexpected errors are returned as `{ error: string }`.

## 5. Agent Skills

Skills provide specialized instructions that guide agent behavior during specific workflows.

### 5.1 Conversation Practice

**File:** `agent/skills/conversation-practice/SKILL.md`

**Scope:** Root Agent.

**Purpose:** Guides the Root Agent during interactive conversation practice.

Loaded on demand through `eve__skill` when handling:

- Difficulty-level calibration.
- Hesitant learners.
- Pauses and meta-questions.
- Learner distress.

**Supporting Reference:**

`agent/skills/conversation-practice/references/level-pacing.md`

Defines communication guidelines for beginner, intermediate, and advanced learners, including:

- Sentence length.
- Vocabulary complexity.
- Explanation style.
- Learning scaffolding.

### 5.2 Honest & Kind Feedback

**File:** `agent/subagents/feedback_coach/skills/honest-kind-feedback/SKILL.md`

**Scope:** Feedback Coach.

**Purpose:** Establishes feedback guidelines and scoring calibration.

**Core Guidelines:**

- Follow a consistent 1–5 scoring rubric.
- Evaluate communication rather than judging the learner.
- Pair each criticism with a practical alternative.
- Never fabricate conversation quotes.
- Maintain constructive and actionable feedback.

## 6. Evaluation Framework

**Directory:** `evals/`

Eve includes automated evaluations to verify agent behavior, tool execution, and session management.

### 6.1 Evaluation Configuration

**File:** `evals/evals.config.ts`

```ts
defineEvalConfig({
  timeoutMs: 60_000,
  maxConcurrency: 2
});
```

| Parameter | Description |
|---|---|
| `timeoutMs` | Maximum execution time of 60 seconds per evaluation. |
| `maxConcurrency` | Allows up to two evaluations to execute concurrently. |

### 6.2 Evaluation Cases

| Evaluation File | Validation Objective |
|---|---|
| `session-setup.eval.ts` | Verifies scenario selection, `pick_scenario` invocation, and in-character session initialization with a one-sentence learner goal. |
| `no-mid-correction.eval.ts` | Ensures grammar mistakes do not trigger unsolicited mid-conversation corrections or Feedback Coach delegation. |
| `word-lookup.eval.ts` | Verifies `lookup_word` invocation and continuation of the existing negotiation scenario. |
| `feedback-too-short.eval.ts` | Ensures the Feedback Coach is not invoked after only one learner turn and that Eve offers the learner an opportunity to continue. |
| `feedback-session.eval.ts` | Verifies Feedback Coach delegation after three learner turns and checks all four required feedback sections. |

**Agent Delegation Verification:**

The feedback evaluation uses:

```ts
t.calledAgent("feedback_coach")
```

This verifies that the Feedback Coach is actually invoked rather than merely checking the generated response.

## 7. Technology Stack

| Technology | Usage |
|---|---|
| TypeScript | Application logic and agent implementation. |
| AI SDK | Agent initialization and model integration. |
| Groq | Language model inference. |
| GPT-OSS-120B | Root Agent and Feedback Coach model. |
| Zod | Input schema validation. |
| Free Dictionary API | External vocabulary lookup. |
| Eve SDK | Agent channels, tools, skills, and evaluations. |

## 8. End-to-End Workflow

The following sequence describes how the major components interact during a practice session.

1. **Session Initialization:** The Root Agent uses `pick_scenario` to configure the conversation.
2. **Conversation Execution:** Eve interacts with the learner according to the selected scenario and difficulty.
3. **Vocabulary Assistance:** When required, the Root Agent invokes `lookup_word`.
4. **Session Completion:** The learner completes at least three practice turns and requests feedback.
5. **Agent Delegation:** The Root Agent passes the scenario information and conversation transcript to the Feedback Coach.
6. **Performance Evaluation:** The Feedback Coach generates structured feedback and uses the scoring functionality where applicable.
7. **Feedback Delivery:** Eve returns the session result, strengths, improvement areas, and next practice recommendation.

## 9. Component Responsibility Summary

| Component | Primary Responsibility |
|---|---|
| Root Agent | Conversation orchestration |
| Eve Channel | HTTP and terminal communication |
| `pick_scenario` | Scenario and difficulty configuration |
| `lookup_word` | Vocabulary retrieval |
| Feedback Coach | Post-session evaluation |
| `score_session` | Weighted performance calculation |
| Conversation Practice Skill | Conversation behavior instructions |
| Honest & Kind Feedback Skill | Feedback and scoring guidelines |
| Evaluation Suite | Automated behavior verification |

---

**Design Principle:** Eve Tutor separates conversation management, task execution, and performance evaluation into dedicated components. This modular structure makes the system easier to understand, test, maintain, and extend.