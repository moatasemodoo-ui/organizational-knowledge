# Contributing — How the team works on this project

> **Read this whole file before your first change.**
> This is a Sana'a University graduation project built by a team of 5, supervised by a main supervisor (doctor) and an assistant supervisor.
> These rules keep 5 people working on one project without overwriting each other — and let the supervisors follow the work every day.

---

## 1. The two teams

Term 2 implementation is done by two sub-teams in one repository (see [`docs/09-two-team-organization.md`](docs/09-two-team-organization.md)):

| Team | Who | Folder |
|---|---|---|
| **Backend** | 2 students — Laravel REST API + database | `backend/` |
| **Frontend** | 2 students — React + TypeScript | `frontend/` |
| **Lead / owner** | Ahmed Alasali (@AhmedAlasali) — API contract, review, merging | whole repo |

Each team works only in its own folder. Shared files — the API contract in `docs/api/`, docs, settings — change only by agreement. Before every slice, both teams agree the API contract in `docs/api/openapi.yaml`; the frontend may build against mock data that follows the contract while the backend builds the real endpoints.

## 2. The golden rule — no direct changes to `main`, and only the owner controls Pull Requests

- **`main` is protected. Nobody can push, commit, or merge directly to `main` — including the owner.**
- Every change goes through a **branch → Pull Request → owner review → owner merge**.
- **The repository owner, Ahmed Alasali (@AhmedAlasali) — the creator of this repository — is the ONLY person who approves, rejects, or merges a Pull Request.**
- Team members may **comment** on a Pull Request, but their approval does not count, and **they cannot merge any Pull Request** — not their own, and not anyone else's.
- **You never merge your own Pull Request.**
- If GitHub blocks a direct push to `main`, that is the rule working, not a bug. Do not try to work around it.

Supervisors have read access only. They follow the work, they do not approve or merge code.

---

## 2. Get the project — Clone or Fork?

There are two ways to get a copy. The team uses **one** of them — agree it together first, then everyone uses the same way.

### Option A — Clone directly (recommended for the 5 team members)

Use this when you are added as a collaborator on the main repository.

```bash
git clone https://github.com/ahmedsaeedalasali-a11y/organizational-knowledge-platform.git
cd organizational-knowledge-platform
git status
```

You now have a local copy. You still **cannot** push to `main` — you push only your own branch (step 3).

### Option B — Fork, then clone your fork

Use this when you are **not** a collaborator, or when the team agrees to work by forks.

```bash
# 1. On GitHub, open the repository page and click Fork (top right).
#    Your copy will be at https://github.com/<your-username>/organizational-knowledge-platform
# 2. Clone YOUR fork:
git clone https://github.com/<your-username>/organizational-knowledge-platform.git
cd organizational-knowledge-platform

# 3. Add the original repository as "upstream" so you can stay up to date:
git remote add upstream https://github.com/ahmedsaeedalasali-a11y/organizational-knowledge-platform.git
git remote -v
```

**Fork means:** your own copy on GitHub, under your username. Your Pull Request goes from your fork back to the original repository.

---

## 3. Work on a branch — never on `main`

```bash
# Always start from the latest main:
git checkout main
git pull origin main        # or: git pull upstream main   (if you forked)

# Create your branch — one branch, one task:
git checkout -b feat/auth-login
```

Branch names:

| Prefix | Use for | Example |
|---|---|---|
| `backend/` | Backend work (Laravel API + database) | `backend/auth-login` |
| `frontend/` | Frontend work (React) | `frontend/auth-login` |
| `feat/` | A new feature / module part (shared / other) | `feat/auth-login` |
| `fix/` | A bug fix | `fix/search-snippet` |
| `docs/` | Documentation only | `docs/team-workflow` |

Backend and frontend branches for the same slice share the slice name (e.g. `backend/auth-login` + `frontend/auth-login`) and link the same Issue. No long-lived team branches — short branches, one slice, merge fast (see `docs/09-two-team-organization.md`).

- One branch = one module / one requirement. Do not mix unrelated work in one branch.
- Keep the branch short-lived: open the Pull Request as soon as the work is reviewable.

---

## 4. Commit your work

```bash
git add <files you changed>
git status                 # check what will be committed — never commit secrets
git commit -m "feat(auth): add login form"
```

Commit message format (Conventional Commits):

```
feat(auth): add login form
fix(search): hide unauthorized results from counts
docs: explain fork workflow
```

- Never commit secrets, `.env` files, passwords, tokens, real user data, or uploaded files.
- Write the Requirement ID(s) in the commit or Pull Request description, e.g. `UA-02`, `KV-02`.

---

## 5. Upload your work — push your branch only

```bash
# If you cloned directly:
git push origin feat/auth-login

# If you forked:
git push origin feat/auth-login     # "origin" is YOUR fork
```

**Never run `git push origin main`.** It will be rejected — that is intentional.

### Stay up to date while you work

```bash
git checkout main
git pull origin main        # or: git pull upstream main   (if you forked)
git checkout feat/auth-login
git merge main              # resolve conflicts on YOUR branch, never on main
```

---

## 6. Open a Pull Request

1. On GitHub, open the repository → **Pull requests** → **New pull request**.
2. Base: `main` (in `ahmedsaeedalasali-a11y/organizational-knowledge-platform`). Compare: your branch.
   - If you forked: base is the original repository, compare is your fork's branch.
3. Fill in the Pull Request template: what you did, the Requirement ID(s), how to test it, and the linked Issue number.
4. Request review from **the repository owner only: @AhmedAlasali**. Ask a teammate from your own team (backend or frontend) to comment as well — a teammate's approval does not count, and a teammate cannot merge.
5. Wait for the owner's decision. Fix the owner's review comments **on the same branch** and push again — the Pull Request updates automatically. Do not open a second Pull Request for the same work.

### Review rules

- The owner checks: does it match the Requirements Document? Is anything unauthorized leaked? Are secrets absent?
- Only the owner **approves, rejects, or merges** a Pull Request. A teammate may leave a comment, but cannot approve or merge.
- The author **never merges their own Pull Request**.
- Merge only after the **owner's approval** — and the merge is done by the owner himself.
- After merging, delete the branch on GitHub (there is a button for it after merge).

---

## 7. After your work is merged

1. Update your local copy:
   ```bash
   git checkout main
   git pull origin main
   ```
2. Add one entry to [`PROGRESS.md`](PROGRESS.md) — at the top, newest first — with the date, what was done, the module / Requirement IDs, the files changed, and the Pull Request number.
3. Delete your local branch:
   ```bash
   git branch -d feat/auth-login
   ```

---

## 8. Before you start — checklist

- [ ] I read `docs/08-team-workflow.md` and this file.
- [ ] I read the module I am touching in `docs/05-modules.md` and its Requirement IDs.
- [ ] I created an Issue (or picked one) — every Pull Request links an Issue.
- [ ] I am on a branch, not on `main`.
- [ ] No secrets or real data in my changes.

## Definition of done

- [ ] Requirement ID(s) named in the Pull Request description
- [ ] No secrets, `.env`, or real user data committed
- [ ] Docs updated if behaviour or setup changed
- [ ] Reviewed and approved by the owner (@AhmedAlasali) — and merged by the owner himself
- [ ] `PROGRESS.md` updated for that day
