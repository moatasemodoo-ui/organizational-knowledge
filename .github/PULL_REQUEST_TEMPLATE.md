> **Only the repository owner, @AhmedAlasali, approves, rejects, or merges this Pull Request.**
> Team members may comment, but their approval does not count and they cannot merge.

## Team / area

<!-- backend or frontend — and the folder touched: backend/ or frontend/ -->

## What does this PR do?

<!-- One module / one requirement per PR. Link the issue: Closes #NN. If this is one half of a slice, link the matching PR from the other team. -->

## Requirement IDs

<!-- e.g. UA-02, KV-02, SE-01 -->

## How to test

<!-- Steps a reviewer can follow -->

## Checklist

- [ ] Tests added / updated and passing
- [ ] No secrets, `.env`, or real user data committed
- [ ] i18n strings added to `en` + `ar` (no hard-coded UI text)
- [ ] Authorization revalidated at request time (role + department + confidentiality + lifecycle)
- [ ] Docs updated if behaviour / API / setup changed
- [ ] API contract in `docs/api/openapi.yaml` updated first if any endpoint changed (backend), or followed exactly (frontend)
- [ ] Only my own team's folder changed (`backend/` or `frontend/`), unless the change was agreed with the other team
