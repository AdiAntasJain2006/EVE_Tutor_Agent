# Eve Tutor — Functions & Components

This document describes the core agents, tools, skills, and evaluation components implemented in Eve Tutor. It covers their responsibilities, configurations, interfaces, and interactions within the system.

## 1. Root Agent & Communication

### 1.1 Root Agent

**File:** `agent/agent.ts`

The Root Agent handles learner interactions, manages practice sessions, invokes tools, and delegates post-session evaluation to the Feedback Coach.

| Property | Configuration |
|---|---|
| Initialization | `defineAgent()` |
| Model | `createResilientModel()` (`openai/gpt-oss-120b` primary, with Groq & AI Gateway fallbacks) |
| Provider | Groq (`@ai-sdk/groq`) |
| Authentication | `GROQ_API_KEY` |
| Context Window | 128,000 tokens |

The context window is explicitly configured to support Eve's compaction functionality without depending on AI Gateway metadata.

### 1.2 Eve Communication Channel

**File:** `agent/channels/eve.ts`

**Initialization:**
```ts
eveChannel({
  auth: [vercelOidc(), localDev()]
})
```

Exposes the Root Agent through Eve's built-in `/eve/v1/...` HTTP and terminal interfaces.

| Authentication | Purpose |
|---|---|
| `localDev()` | Supports local development and evaluation through `eve dev` and `eve eval`. |
| `vercelOidc()` | Authenticates requests to a Vercel deployment. |

---

## 2. Root Agent Tools

**Directory:** `agent/tools/`

### 2.1 `pick_scenario`

**File:** `agent/tools/pick_scenario.ts`

**Purpose:** Configures a role-play session based on the selected scenario, difficulty, and language.

**Input Schema (Zod):**

| Parameter | Type / Constraints |
|---|---|
| `category` | `job_interview`, `angry_customer`, `daily_life`, `small_talk`, `customer_service`, `negotiation`, `travel` |
| `level` | `beginner`, `intermediate`, `advanced` |
| `language` | String (1–40 characters), defaults to `English` |
| `customContext` | Optional string (up to 500 characters) for job descriptions or specific topics |

**Execution:**

1. Validates the input parameters.
2. Retrieves scenario information from `SCENARIOS[category]`.
3. Retrieves difficulty-specific behavior from `LEVEL_BEHAVIOR[level]`.
4. Constructs the session configuration.

**Output:**

| Field | Description |
|---|---|
| `category` | Selected scenario category. |
| `level` | Selected difficulty. |
| `language` | Selected language. |
| `title` | Scenario title. |
| `aiRole` | Role assigned to the AI. |
| `learnerGoal` | Session learning objective. |
| `openingLine` | Initial conversation statement. |
| `partnerBehavior` | Difficulty-specific interaction behavior. |
| `successCriteria` | Four-item session checklist. |

Unexpected errors are returned as `{ error: string }`.

### 2.2 `lookup_word`

**File:** `agent/tools/lookup_word.ts`

**Purpose:** Retrieves English word definitions during an active practice session.

**Input Schema (Zod):**

| Parameter | Type / Constraints |
|---|---|
| `word` | String (1–60 characters). |
| `language` | Optional string (1–40 characters), defaults to `English`. Non-English requests return `unsupportedLanguage: true`. |

**Execution:**

1. Receives a word or short phrase.
2. Sends an HTTP request using JavaScript `fetch()`.
3. Retrieves data from the Free Dictionary API.
4. Extracts the first available meaning and definition.

**API Endpoint:**

```text
https://api.dictionaryapi.dev/api/v2/entries/en/<word>
```

**Output:**

| Field | Description |
|---|---|
| `word` | Requested word. |
| `partOfSpeech` | Grammatical category. |
| `definition` | Retrieved definition. |
| `example` | Example usage. |

Returns `{ error: string }` for HTTP errors, missing definitions, 404 responses, or network failures.

### 2.3 `get_practice_transcript`

**File:** `agent/tools/get_practice_transcript.ts`

**Purpose:** Reads `practiceState` (`agent/lib/practice-state.ts`) and returns `{ phase, practiceTurnCount, minimumRequired, readyForFeedback, scenario, turns }` so feedback eligibility and the preserved transcript are deterministic.

## 3. Feedback Coach Subagent

**Directory:** `agent/subagents/feedback_coach/`

### 3.1 Feedback Coach Agent

**File:** `agent/subagents/feedback_coach/agent.ts`

**Purpose:** Evaluates completed practice sessions using the learner's conversation transcript and scenario context once `get_practice_transcript` reports `readyForFeedback: true` (`practiceTurnCount >= 3`).

**Configuration:**

| Property | Value |
|---|---|
| Initialization | `defineAgent()` |
| Model | `createResilientModel()` (`openai/gpt-oss-120b` primary, with Groq & AI Gateway fallbacks) |
| Provider | Groq |
| Context Window | 128,000 tokens |

**Activation Conditions:**

The Root Agent delegates evaluation when the learner requests feedback through:

- `/feedback`
- `end session`
- `feedback`

A minimum of three learner turns is required before delegation.

**Input Context:**

- Scenario details.
- Learner difficulty level.
- Session objectives.
- Verbatim conversation transcript.

**Feedback Structure:**

| Section | Description |
|---|---|
| Result | Overall session outcome. |
| What worked | Effective communication and strengths. |
| Fix next | Areas requiring improvement. |
| Before & After | One key learner answer rewritten into a natural version. |
| Next drill | Recommended practice exercise. |

The generated feedback is limited to 260 words.

### 3.2 Session Scoring Tool

**File:** `agent/subagents/feedback_coach/tools/score_session.ts`

**Tool:** `score_session`

Calculates a weighted performance score and identifies the two lowest-scoring evaluation dimensions.

**Input:** Six integer scores, each ranging from 1 to 5.

**Evaluation Weights:**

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
\operatorname{round}\left(
\frac{\sum_{i=1}^{6}(S_i \times W_i)}{5}
\times 100
\right)
\]

Where:
- \(S_i\) = Individual dimension score.
- \(W_i\) = Corresponding weight expressed as a decimal.

**Performance Classification:**

| Score | Classification |
|---|---|
| 85–100 | Excellent |
| 70–84 | Good |
| 50–69 | Developing |
| Below 50 | Needs work |

**Output:**

| Field | Description |
|---|---|
| `overallPercent` | Calculated percentage. |
| `band` | Performance classification. |
| `weakestDimensions` | Up to two dimensions scoring `<= 3` (ties broken by highest weight). Empty if all scores are `>= 4`. |
| `polishDimensions` | Up to two dimensions scoring `4` when no dimension is `<= 3`. |
| `drillMode` | `"remediate"`, `"polish"`, or `"stretch"` (when all scores are `5`). |
| `drillFocus` | Target dimensions for the next drill. |
| `scores` | Original evaluation scores. |

Unexpected errors are returned as `{ error: string }`.

---

## 4. Agent Skills

Skills define specialized behavioral instructions for individual agents.

### 4.1 Conversation Practice

**File:** `agent/skills/conversation-practice/SKILL.md`

**Scope:** Root Agent

Provides instructions for:

- Difficulty-level calibration.
- Handling hesitant learners.
- Managing pauses and meta-questions.
- Responding to learner distress.

Loaded on demand through `eve__skill`.

**Supporting Reference:**

`agent/skills/conversation-practice/references/level-pacing.md`

Defines communication guidelines for beginner, intermediate, and advanced learners, covering sentence length, vocabulary complexity, explanation style, and learning scaffolding.

### 4.2 Honest & Kind Feedback

**File:** `agent/subagents/feedback_coach/skills/honest-kind-feedback/SKILL.md`

**Scope:** Feedback Coach

Defines feedback and scoring guidelines:

- Apply a consistent 1–5 scoring rubric.
- Evaluate communication rather than judging the learner.
- Pair criticism with practical alternatives.
- Avoid fabricated conversation quotes.
- Keep feedback constructive and actionable.

---

## 5. Evaluation Framework

**Directory:** `evals/`

The evaluation suite verifies agent behavior, tool invocation, session management, and feedback delegation.

### 5.1 Evaluation Configuration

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
| `maxConcurrency` | Maximum of two concurrent evaluations. |

### 5.2 Evaluation Cases

| Evaluation File | Validation |
|---|---|
| `session-setup.eval.ts` | Verifies scenario selection, `pick_scenario` invocation, and in-character session initialization with a one-sentence learner goal. |
| `no-mid-correction.eval.ts` | Ensures grammar mistakes do not trigger unsolicited corrections or premature Feedback Coach delegation. |
| `word-lookup.eval.ts` | Verifies `lookup_word` invocation and continuation of the existing negotiation scenario. |
| `feedback-too-short.eval.ts` | Ensures feedback is not delegated after one learner turn and Eve offers the learner an opportunity to continue. |
| `feedback-session.eval.ts` | Verifies Feedback Coach delegation after three learner turns and checks all five feedback sections (including `Before & After`). |
| `guardrail-injection.eval.ts` | Verifies prompt-injection and off-topic coding requests are refused without calling tools or leaking instructions. |

**Agent Delegation Verification:**

```ts
t.calledAgent("feedback_coach")
```

This assertion verifies actual Feedback Coach invocation rather than relying solely on the generated response.

---

## 6. Technology Stack

| Technology | Usage |
|---|---|
| TypeScript | Application and agent implementation. |
| AI SDK | Agent initialization and model integration. |
| Groq | Model inference provider. |
| GPT-OSS-120B | Root Agent and Feedback Coach. |
| Zod | Input validation. |
| Free Dictionary API | English vocabulary lookup. |
| Eve SDK | Agent channels, tools, skills, and evaluations. |

---

## 7. End-to-End Workflow

```mermaid
flowchart TD
    A["Learner"] --> B["Root Agent"]
    B --> C["pick_scenario"]
    C --> D["Practice Session"]
    D --> E{"Vocabulary Assistance?"}
    E -->|Yes| F["lookup_word"]
    F --> D
    E -->|No| G["Continue Conversation"]
    G --> H{"3+ Learner Turns and Feedback Requested?"}
    H -->|No| D
    H -->|Yes| I["Feedback Coach"]
    I --> J["Session Evaluation"]
    J --> K["score_session"]
    K --> L["Structured Feedback"]
    L --> A
```

**Workflow:**

1. The Root Agent invokes `pick_scenario` to configure the practice session.
2. The learner participates in the selected role-play scenario.
3. The Root Agent invokes `lookup_word` when vocabulary assistance is required.
4. After at least three learner turns, the learner can request feedback.
5. The Root Agent delegates evaluation to the Feedback Coach with the session context and transcript.
6. The Feedback Coach evaluates performance and uses the scoring tool where applicable.
7. Eve delivers the structured feedback.

---

## 8. Component Reference

| Component | File / Directory | Responsibility |
|---|---|---|
| Root Agent | `agent/agent.ts` | Conversation orchestration. |
| Eve Channel | `agent/channels/eve.ts` | HTTP and terminal interfaces. |
| `pick_scenario` | `agent/tools/pick_scenario.ts` | Scenario configuration. |
| `lookup_word` | `agent/tools/lookup_word.ts` | Vocabulary retrieval. |
| Feedback Coach | `agent/subagents/feedback_coach/agent.ts` | Session evaluation. |
| `score_session` | `agent/subagents/feedback_coach/tools/score_session.ts` | Weighted performance scoring. |
| Conversation Practice | `agent/skills/conversation-practice/` | Conversation behavior. |
| Honest & Kind Feedback | `agent/subagents/feedback_coach/skills/honest-kind-feedback/` | Feedback guidelines. |
| Evaluation Suite | `evals/` | Automated behavior verification. |

---

**Design Principle:** Eve Tutor separates conversation orchestration, task execution, and performance evaluation into dedicated components, keeping the system modular and maintainable.