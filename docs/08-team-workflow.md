# 8. Team workflow — 5 people, one repo

> Detailed step-by-step version of the rules in [`CONTRIBUTING.md`](../CONTRIBUTING.md).
> If the two files disagree, `CONTRIBUTING.md` wins.

## 1. The rule in one sentence

**Nobody pushes or merges directly to `main`. Every change goes through a branch → Pull Request → review by the owner → merge by the owner only.**

**The repository owner, Ahmed Alasali (@AhmedAlasali) — the creator of this repository — is the ONLY person who approves, rejects, or merges a Pull Request. Team members may comment, but they cannot approve or merge any Pull Request.**

## 2. Get the project

### 2.1 Clone (team members added as collaborators)

```bash
git clone https://github.com/ahmedsaeedalasali-a11y/organizational-knowledge-platform.git
cd organizational-knowledge-platform
```

### 2.2 Fork (when the team works by forks)

1. On GitHub, open the repository and click **Fork** (top right). Your copy is at `https://github.com/<your-username>/organizational-knowledge-platform`.
2. Clone your fork:
   ```bash
   git clone https://github.com/<your-username>/organizational-knowledge-platform.git
   cd organizational-knowledge-platform
   ```
3. Add the original repository as `upstream`:
   ```bash
   git remote add upstream https://github.com/ahmedsaeedalasali-a11y/organizational-knowledge-platform.git
   git remote -v
   # origin    = your fork
   # upstream  = the original repository
   ```

**When to use which?** Agree it once as a team. Cloning directly is simpler for the 5 members; forking is the safe option for outside contributors. Do not mix both without agreeing first.

## 3. Branches

- `main` — protected. Always the latest agreed state. No direct pushes, no direct merges, no force-push.
- `feat/<module>-<name>` — new feature / module part, e.g. `feat/auth-login`
- `fix/<name>` — bug fix, e.g. `fix/search-snippet`
- `docs/<name>` — documentation only, e.g. `docs/team-workflow`

Team ownership (Term 2, see [`09-two-team-organization.md`](09-two-team-organization.md)): **backend team (2 students)** — Laravel API + database, folder `backend/`; **frontend team (2 students)** — React + TypeScript, folder `frontend/`; **lead / owner (Ahmed Alasali)** — API contract, review, merging. Each team works only in its own folder. Branch names: `backend/<module>-<name>` and `frontend/<module>-<name>` (same slice name for the same slice), plus `feat/`, `fix/`, `docs/` as before. No long-lived team branches.

```bash
git checkout main
git pull origin main        # or: git pull upstream main   (if you forked)
git checkout -b feat/<module>-<name>
```

## 4. Work, commit, push

```bash
git add <changed files>
git status                  # verify: no secrets, no .env, no real data
git commit -m "feat(auth): add login form"
git push origin feat/<module>-<name>
```

Commit format: `feat(scope): ...`, `fix(scope): ...`, `docs: ...`, `chore: ...`.
Name the Requirement ID(s) in the commit or Pull Request, e.g. `UA-02`, `KV-02`.

Keep your branch up to date:

```bash
git checkout main
git pull origin main        # or: git pull upstream main
git checkout feat/<module>-<name>
git merge main              # resolve conflicts on YOUR branch
```

## 5. Pull Requests

- Small, one module / one requirement. Link the Issue and the Requirement IDs.
- Use the Pull Request template (`.github/PULL_REQUEST_TEMPLATE.md`).
- Request review from **the repository owner only: @AhmedAlasali**. Ask a teammate from your own team (backend or frontend) to comment as well.
- Fix the owner's review comments on the same branch and push again — the Pull Request updates automatically.
- **The author never merges their own Pull Request.**
- **Only the owner approves, rejects, or merges a Pull Request.** A teammate's approval does not count and a teammate cannot merge.
- Merge only after the **owner's approval** — and the merge is done by the owner himself.
- After merging, delete the branch on GitHub, then locally:
  ```bash
  git checkout main
  git pull origin main
  git branch -d feat/<module>-<name>
  ```

## 6. Issues

One issue per requirement slice, split into a backend Issue and a frontend Issue, labelled `backend` / `frontend` (plus `api`, `database`, `ui`, `bug`, `docs` as needed) and added to the **Term 2 — Implementation** milestone. Use the issue templates in `.github/ISSUE_TEMPLATE/`. Every Pull Request links its Issue. The board (GitHub Projects: To do / In progress / In review / Done) tracks Term 2.

## 7. Daily progress — `PROGRESS.md`

- One dated entry at the top, newest first, for every work day.
- Each entry: date, who, what was done, module / Requirement IDs, files changed, Pull Request / commit, tests, next step, blockers.
- Never delete old entries. This is how the supervisors follow the work almost daily.

## 8. What nobody can do

| Action | Allowed? |
|---|---|
| Push directly to `main` | ❌ No — blocked by branch protection |
| Merge your own Pull Request | ❌ No |
| A team member approves or merges a Pull Request | ❌ No — only the owner (@AhmedAlasali) approves, rejects, or merges |
| Merge to `main` without the owner's review | ❌ No — the owner's approval is required |
| Force-push to `main` | ❌ No |
| Commit secrets / `.env` / real user data | ❌ No, ever |
| Edit the approved Simplified Requirements in place | ❌ No — new version instead |

## 9. Decisions

Choices the Simplified Requirements leave open are recorded as decisions in the docs (one short note per decision: context → decision → consequences). If a decision and the Simplified Requirements disagree, the Simplified Requirements win.
