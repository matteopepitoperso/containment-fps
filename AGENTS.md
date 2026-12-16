# AGENTS.md: rules for any agent

Personal project under GitHub `matteopepitoperso`. No Defacto work, data or
tooling here. These rules come from `matteopepitoperso/personal-agent-memory`
(`PERSONAL-AGENTS.md`) and apply to every agent or coding tool in this repo.
Keep them in sync with that file.

## 1. Read first

- Read this repo's learnings file (`docs/LEARNINGS.md` unless the Project
  section below names another path) and the project docs it points to.
- Cross-project memory: if you can read
  `matteopepitoperso/personal-agent-memory`, check `.claude/memory/MEMORY.md`
  first and open the files that fit the task. Extend an existing file before
  you create a new one.

## 2. Before you change code

- Say your assumptions. Ask when a guess would waste work.
- Choose the smallest change that meets the request.
- Keep the project's style. Do not touch code you were not asked to touch.
- Do not use em dashes or long dashes. Use a hyphen or rewrite the sentence.
- Define the check that proves the change works, then run it.

## 3. Learn from the session

When Matteo corrects you, when he types `/continuous-improvement`, or when a
mistake needs rework, run the continuous-improvement loop (full skill in
`matteopepitoperso/personal-agent-memory`, `skills/continuous-improvement/SKILL.md`):

1. List each miss in one line.
2. Find the root cause.
3. Turn it into a reusable check.
4. Save it: a project-specific lesson goes in this repo's learnings file; a
   general one goes in `personal-agent-memory/.claude/memory/`, in the house
   format, with one new line in `MEMORY.md`.
5. Report it in three lines or less.

## 4. Record learnings

- Before the final report of a session that taught something durable, update
  the learnings file (create `docs/LEARNINGS.md` if it is missing).
- Newest first, under today's date. One bullet per lesson: a rule, pitfall,
  fact or taste, with the command or error as evidence. No guesses.
- If a new fact contradicts the file, fix the old line. Do not duplicate.
- This file is the project's durable memory, not a diary.

## 5. Git

- Personal work lives on GitHub under `matteopepitoperso`; use HTTPS remotes.
- Work on a branch and open a PR. Do not push to main. Do not merge unless
  Matteo authorised it. Never force-push.
- Do not leave work only on disk, and not only in a cloud chat. Commit and push
  before the session ends.
- Never commit keys, `.env` files, or secrets.

## 6. Writing

- Reply in the language Matteo uses. Keep it short: active voice, one idea per
  sentence. Explain jargon he did not use.

---

## Project

CONTAINMENT: a fast browser first-person shooter (wave survival in a dockside
courtyard), Three.js and plain JavaScript, no build step.

- Serve `index.html` locally to test; check the browser console for errors.
- `docs/` holds design notes and media. Learnings file: `docs/LEARNINGS.md`
  (create it on the first durable lesson).
