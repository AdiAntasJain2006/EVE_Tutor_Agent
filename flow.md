# Eve Tutor — Architecture & Execution Flow

This document describes the internal architecture and execution lifecycle of Eve Tutor, from receiving a learner's message to conducting role-play practice and generating post-session feedback.

It explains how the Root Agent, tools, skills, and Feedback Coach interact throughout a practice session.

## 1. System Architecture

Eve Tutor follows a modular, agent-based architecture in which each component has a clearly defined responsibility.

The Root Agent manages the conversation, specialized tools handle specific operations, and the Feedback Coach evaluates the learner's performance after a practice session.

### High-Level Architecture

```mermaid
flowchart TD
    U["Learner Input<br/>Terminal / HTTP"] --> C["Eve Channel<br/>agent/channels/eve.ts"]
    C --> R["Root Agent<br/>agent/agent.ts"]

    R --> S{"Scenario & Level<br/>Provided?"}

    S -->|"No"| A["Request Session Details"]
    A --> R

    S -->|"Yes"| PS["pick_scenario"]
    PS --> P["Initialize Practice Session"]

    P --> PM["Practice Mode"]

    PM --> SK["conversation-practice Skill"]
    PM --> LW["lookup_word"]
    LW --> PM

    PM --> F{"Feedback Requested<br/>& 3+ Practice Turns?"}

    F -->|"No: Fewer than 3 turns"| CONT["Offer to Continue"]
    CONT --> PM

    F -->|"Yes"| FC["Feedback Coach"]

    FC --> HK["honest-kind-feedback Skill"]
    FC --> SS["score_session"]

    HK --> REP["Structured Feedback"]
    SS --> REP

    REP --> R
```

## 2. Execution Lifecycle

The execution lifecycle consists of three major phases:

1. Session Setup
2. Conversation Practice
3. Performance Evaluation

Each phase is managed by the Root Agent with support from specialized components.

### Entry Point — Channel Initialization

**File:** `agent/channels/eve.ts`

The learner's message first enters Eve through its communication channel.

The channel supports two authentication methods:

- `localDev()`: Handles local development and testing through `eve dev`.
- `vercelOidc()`: Authenticates callers accessing a deployed Vercel instance.

After authentication, the message is passed to the Root Agent for processing.

### Root Agent Initialization

**Files:**
- `agent/agent.ts`
- `agent/instructions.md`

The Root Agent initializes the language model using Groq.

**Model Configuration:**

| Property | Value |
|---|---|
| Provider | Groq |
| Model | `openai/gpt-oss-120b` |
| API Key | `GROQ_API_KEY` |
| Context Window | 128,000 tokens |

The Root Agent uses its instructions and available tools to determine the next action based on the learner's message.

---

## 3. Phase 1 — Session Setup

**Primary Tool:** `pick_scenario`

Before starting a role-play session, Eve needs to understand the learner's practice preferences.

### Required Session Details

| Parameter | Available Options |
|---|---|
| Scenario | `job_interview`, `small_talk`, `customer_service`, `negotiation`, `travel` |
| Difficulty | `beginner`, `intermediate`, `advanced` |
| Language | English by default; configurable |

### Execution Flow

1. The Root Agent checks whether the learner has provided the required scenario and difficulty.
2. If either is missing, Eve asks a short setup question.
3. Once the required details are available, the Root Agent invokes `pick_scenario`.
4. The tool retrieves the scenario configuration and difficulty-specific behavior.
5. Eve communicates the learner's goal in one sentence.
6. The role-play session begins using the scenario's `openingLine`.

**Output:** A configured practice session containing the AI's role, learner objective, opening statement, and interaction behavior.

---

## 4. Phase 2 — Conversation Practice

**Primary Components:**
- Root Agent
- `conversation-practice` Skill
- `lookup_word` Tool

Once the session starts, Eve enters Practice Mode.

The Root Agent maintains the selected role-play scenario and adapts its responses according to the learner's difficulty level.

### Conversation Behavior

During practice:

- Eve stays in character throughout the conversation.
- Responses are generally limited to 1–3 sentences.
- Interaction difficulty follows the selected `partnerBehavior`.
- Grammar mistakes are not corrected during normal conversation turns.
- The learner is encouraged to communicate naturally.

### Skill Activation

**File:** `agent/skills/conversation-practice/SKILL.md`

The Conversation Practice skill is loaded on demand when additional guidance is needed.

Typical situations include:

- Learner hesitation.
- Requests to pause.
- Questions about the practice session.
- Difficulty-level adjustments.
- Situations requiring additional learning support.

Its supporting reference, `references/level-pacing.md`, defines communication guidelines for different proficiency levels.

### Vocabulary Assistance

**Tool:** `lookup_word`

When the learner asks for the meaning of an unfamiliar English word:

1. The Root Agent invokes `lookup_word`.
2. The tool queries the Free Dictionary API.
3. The first available definition and example are extracted.
4. Eve explains the meaning.
5. The existing role-play conversation resumes.

This allows vocabulary assistance without requiring the learner to leave the practice session.

---

## 5. Phase 3 — Feedback & Performance Evaluation

**Primary Components:**
- Feedback Coach Subagent
- `honest-kind-feedback` Skill
- `score_session` Tool

Feedback Mode is initiated when the learner requests:

- `/feedback`
- `feedback`
- `end session`

### Feedback Eligibility Check

Before delegating the evaluation, the Root Agent checks the number of completed learner practice turns.

| Practice Turns | Expected Behavior |
|---|---|
| Fewer than 3 | Do not invoke the Feedback Coach; offer to continue practicing. |
| 3 or more | Delegate the session for evaluation. |

### Subagent Delegation

Once the minimum practice requirement is satisfied, the Root Agent passes the following information to the Feedback Coach:

- Selected scenario details.
- Learner difficulty level.
- Session objectives.
- Verbatim conversation transcript.

The Feedback Coach then performs the post-session evaluation.

### Evaluation Process

**Skill:** `honest-kind-feedback`

Defines the evaluation guidelines, scoring calibration, and feedback principles.

**Tool:** `score_session`

Calculates the weighted performance score across six dimensions:

| Evaluation Dimension | Weight |
|---|---:|
| Goal Achievement | 25% |
| Clarity | 20% |
| Relevance | 15% |
| Vocabulary | 15% |
| Grammar | 15% |
| Engagement | 10% |

The tool returns the overall percentage, performance category, original scores, and two weakest dimensions.

### Final Feedback Generation

The Feedback Coach produces a structured review containing:

| Section | Description |
|---|---|
| Result | Overall session performance. |
| What worked | Communication strengths. |
| Fix next | Areas requiring improvement. |
| Next drill | Recommended practice exercise. |

The complete feedback is limited to 250 words and is returned to the Root Agent for delivery to the learner.

---

## 6. Complete Execution Summary

The following table summarizes the execution sequence and the components involved.

| Stage | Component | Responsibility |
|---|---|---|
| 1 | Eve Channel | Receives and authenticates incoming requests. |
| 2 | Root Agent | Processes learner input and determines the next action. |
| 3 | `pick_scenario` | Configures the role-play session. |
| 4 | Practice Mode | Manages the interactive conversation. |
| 5 | `conversation-practice` | Provides conversation-specific behavioral guidance. |
| 6 | `lookup_word` | Retrieves English word definitions. |
| 7 | Feedback Eligibility Check | Checks the minimum practice-turn requirement. |
| 8 | Feedback Coach | Analyzes the completed session. |
| 9 | `score_session` | Calculates the weighted performance score. |
| 10 | `honest-kind-feedback` | Guides constructive feedback generation. |
| 11 | Root Agent | Delivers the final feedback to the learner. |

## 7. Architecture Design Principles

Eve Tutor follows four core architectural principles:

**Separation of Responsibilities**

Conversation management, vocabulary retrieval, and performance evaluation are handled by dedicated components.

**Controlled Agent Delegation**

The Feedback Coach is invoked only when the minimum session requirement is satisfied.

**Skill-Based Behavior**

Specialized skills provide additional instructions without mixing behavioral guidelines into individual tool implementations.

**Testable Execution Flow**

Automated evaluations verify important behaviors, including session initialization, tool invocation, conversation continuity, and feedback delegation.

---

**Overall Workflow:** Eve receives a learner's request, configures a role-play session, facilitates natural conversation, and delegates post-session evaluation to a specialized Feedback Coach. This creates a structured practice-and-feedback cycle while keeping individual responsibilities modular.