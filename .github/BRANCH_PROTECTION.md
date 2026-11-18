# Branch protection — `main` (apply on GitHub after the first push)

> This file records the settings the owner applies on GitHub.
> GitHub branch protection is a **repository setting**, not a file — it cannot be turned on from inside the repository. Apply it once, on the website, after the first push.

## Settings to apply — Settings → Branches → Add branch protection rule → `main`

| Setting | Value |
|---|---|
| Branch name pattern | `main` |
| Require a pull request before merging | ✅ On |
| Required approvals | **1** |
| Require review from Code Owners | ✅ On — Code Owner is `@AhmedAlasali` (see `CODEOWNERS`) |
| Dismiss stale pull request approvals when new commits are pushed | ✅ On |
| Require status checks to pass before merging | On, once CI exists (not yet) |
| Require branches to be up to date before merging | On, once CI exists |
| Restrict who can push to matching branches | ✅ On — **only @AhmedAlasali** |
| Restrict who can dismiss pull request reviews | ✅ On — **only @AhmedAlasali** |
| Allow force pushes | ❌ Off |
| Allow deletions | ❌ Off |
| Do not allow bypassing the above settings | ✅ On — **including for the owner** (the owner also merges only through a Pull Request) |

## What this means in practice

- Nobody can push directly to `main` — every change arrives as a Pull Request.
- A Pull Request cannot be merged without the Code Owner's approval.
- **Only the repository owner, Ahmed Alasali (@AhmedAlasali), approves, rejects, or merges a Pull Request.** Team members may comment, but they cannot approve or merge.
- The author of a Pull Request can never merge their own Pull Request.
- Supervisors have read access only — they do not approve or merge.

## How the owner applies it (after the first push)

1. Open https://github.com/AhmedAlasali/organizational-knowledge-platform/settings/branches
2. Click **Add branch protection rule**, enter `main`.
3. Tick the settings in the table above, then **Create**.
