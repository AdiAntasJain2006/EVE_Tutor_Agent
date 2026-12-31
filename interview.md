# Interview Script: eve-tutor

## Project introduction

Hello. I would like to tell you about my project, called **eve-tutor**.

It is an AI speaking-practice assistant. It helps people practise conversations for job interviews, customer support, travel, and everyday situations. The learner chooses a situation, their English level, and the language they want to practise. The AI then acts like another person in that situation.

For example, a learner can practise answering questions from a hiring manager. The AI asks questions and responds naturally. It does not stop the learner to correct every grammar mistake. When the learner has practised enough, they can ask for feedback. A separate coach reviews the conversation and gives examples of what worked and what the learner can improve.

## How a practice session works

First, the assistant collects the scenario, level, and language. If the learner gives extra details, such as a company name or a job description, the app can use that information to make the role-play more relevant.

Next, the `pick_scenario` tool prepares the role-play. For example, in an angry-customer practice, the AI can act as a customer whose flight was cancelled. The learner practises responding calmly and offering a next step.

While the learner practises, the app keeps track of their turns. A turn-counting hook records the learner's message and the partner's reply. It skips setup messages, word lookups, feedback requests, and pause or resume commands. The app asks for at least three practice turns before giving a full review, so the coach has some conversation to assess.

If the learner asks what an English word means, the `lookup_word` tool gets a short definition from a dictionary service. If the learner asks for feedback too early, the assistant tells them how many practice turns they have and offers to continue.

After enough turns, the main assistant passes the scenario and conversation transcript to the `feedback_coach` subagent. The coach scores six areas: clarity, relevance, vocabulary, grammar, engagement, and goal achievement. The `score_session` tool calculates the weighted score in a consistent way. The coach then gives evidence-based feedback, a better version of one answer, and a short exercise for next time.

## Technologies I used

I used **TypeScript** to write the application. TypeScript helps catch mistakes while writing code, before the program runs. The project uses strict type checking.

The app runs on **Node.js** and uses **Vercel eve** as its agent framework. Eve provides the structure for the main agent, the feedback subagent, tools, hooks, and channels.

I use **Groq** to provide the language models. The project connects to Groq through the **Vercel AI SDK** and its Groq provider. I wrote a small model gateway in `agent/lib/model.ts`. It tries `openai/gpt-oss-120b`, then `qwen/qwen3.8-27b`, then `openai/gpt-oss-20b`. It moves to the next model after retryable failures such as rate limits, server errors, missing models, or network errors. It fails fast for errors such as invalid credentials or invalid requests. Streaming fallback is only possible before text has started reaching the user; after that, switching providers could duplicate or interrupt a response. Both the role-play agent and feedback coach use this same wrapper.

The gateway also caps generated output at 8,192 tokens and sanitizes errors before they are surfaced. Sanitization removes bearer tokens and API-key patterns and avoids carrying the original request or response payload into the replacement error. This is useful operational protection, but it is not a complete secrets-management or data-retention system. The API key comes from `GROQ_API_KEY` in a local `.env` file, which is git-ignored.

I use **Zod** to validate tool inputs. For example, it checks that a scenario category is supported and that each feedback score is an integer from one to five.

I use an eve **hook** and shared practice state to count practice turns in code. This makes the minimum-turn rule consistent. The AI prompt explains the behavior, but the actual count comes from application logic.

For testing, I use **Node's built-in test runner** for unit tests and eve's **eval framework** for conversation behavior checks. The evals exercise real agent conversations and make deterministic assertions about outcomes, tool and subagent calls, and reply content. The six eval cases cover setup, word lookup, no mid-practice corrections, early feedback, the full feedback flow, and prompt-injection resistance. They are behavioral regression checks; they do not currently calculate one aggregate quality percentage or use an LLM judge.

The eval runner records each run under `.eve/evals/<run-timestamp>/`. `summary.json` contains the run totals and per-eval verdicts, while `results.jsonl` contains individual eval results and assertion details. `.eve` is in `.gitignore`, so these local run artifacts are not committed. Each assertion is currently a binary gate with score `1` when it passes and `0` when it fails. The top-level `scored` count is zero because none of our assertions are configured as scored (non-gate) assertions. This eval score is separate from the learner's 1–5 rubric scores produced during feedback.

For the rest of the LLM operations story, the project has a shared model-call boundary, bounded output, retry/fallback handling, sanitized model errors, and repeatable behavior evals. Eve also records eval trace IDs and traces in its local `.eve` artifacts, which can help inspect a run. The repo does not currently implement a separate hosted observability dashboard, token/cost analytics, prompt/version registry, or production dataset pipeline, so I describe those as future improvements rather than existing features.

The channel supports local development and Vercel OIDC authentication for deployment access. The eval config sets a 90-second timeout and runs at most one eval concurrently, which keeps these model-backed checks from competing with each other.

## A small example

Imagine the learner says:

> “I am not knowing the policy, please wait.”

During practice, the AI stays in character and responds to the situation. It does not interrupt with a grammar lesson. Later, in feedback, the coach can explain that “I’m not sure of the policy yet, but I’ll check it for you” sounds more natural and gives the customer a clear next step.

This lets the learner practise the conversation first and receive corrections at a more useful time.

## Testing and current status

I recently ran the TypeScript typecheck, and it passed. I also ran the unit tests, and all 13 passed.

The project includes six behavioral evals. The latest saved local run in `.eve/evals/2026-12-31T15-00-33/summary.json` passed 3 of 6 and failed 3 of 6; the failed runs reported `MODEL_CALL_FAILED`. The evals that passed were prompt-injection resistance, avoiding mid-practice correction, and session setup. This is a partial run result, not a 50% quality score: it is three passing evals out of six, and the summary reports `scored: 0` because the checks are gates. I would rerun in a stable environment with working Groq access before claiming the complete eval suite passes.

## Closing

To summarize, eve-tutor gives learners a realistic place to practise speaking, then gives them structured feedback after the conversation. The main design choices are separating role-play from coaching, counting turns in application code, and grounding feedback in the learner's actual transcript.

Thank you. I would be happy to answer your questions.

## Possible interview questions

### Why did you use a separate feedback coach?

I wanted the role-play assistant to stay focused on the conversation. The feedback coach has a separate job: review the transcript, score it, and explain improvements. Separating the two roles helps avoid grammar corrections interrupting practice.

### Why count practice turns in code instead of asking the AI to count them?

Code gives a consistent count. The hook can skip setup, vocabulary help, and control messages. If I left the count to the model, it could count differently from one conversation to another.

### What does the score tool do?

The coach chooses a score from one to five for each of six areas. The `score_session` tool applies the project weights and calculates the total percentage and feedback drill focus. This keeps the score calculation consistent.

### What score does the eval command show, and where is it stored?

That is different from the learner's score. Eve's eval runner gives each assertion a binary result: pass is 1 and fail is 0. The run summary counts passing and failing evals. In our current setup, all assertions are gates, so the summary's `scored` value is 0; we do not have a weighted aggregate eval score. The runner saves the summary and detailed JSONL results in `.eve/evals/<timestamp>/`, which is ignored by Git. For example, the latest saved local run is `.eve/evals/2026-12-31T15-00-33/summary.json`: 3 passed, 3 failed, with the failures reporting `MODEL_CALL_FAILED`.

### What LLMOps practices are implemented?

I keep model calls behind one wrapper, constrain output size, retry eligible transient failures across a configured model sequence, fail fast on permanent client errors, sanitize model errors, and use conversation evals as regression checks. Eval runs also include trace identifiers in their local artifacts. We do not yet have hosted monitoring, cost tracking, or an automated prompt release pipeline; those would be next steps for a production LLMOps setup.

### What happens if a Groq model call fails?

The model wrapper can try the next configured Groq model for eligible errors, as long as the response stream has not already started. Once text has started streaming, switching models could duplicate or break the response, so fallback is limited to the start of the call.

### How do you protect learner messages in model error handling?

The model error sanitizer creates a new, smaller error with safe details, such as the error name and status code. It does not keep the original request body or response body, where prompt or transcript text could appear. I added a unit test to check that sensitive sample text is not present in the sanitized error.

### What would you improve next?

I would run all six behavioral evals in an environment that can reach Groq, and review their results. I would also keep expanding tests around real session behavior and deployment configuration.
