# Findings

## Verified in the SDK types (0.1.27)
- `useAiChat` exposes `refusal`, a typed code. Limit-like codes used here: `account_limit`, `account_no_credit`, `plan_budget_spent`, `plan_inactive`, `site_daily_limit`. Free-answer codes: `free_used`, `free_week_used`.
- `client.answerWith('wallet' | 'web')` switches only between the wallet and a web account. `state.otherSource` says which one is available.
- Connected state reports `providerName` and optional `model`; the UI shows only these.
- Free answers apply only when nothing is connected, so they are a first-contact path, not a fallback step.

## Not verified yet (needs a real wallet and two accounts)
- Which `refusal` code each provider actually returns on a plan limit (ChatGPT, Claude, Gemini, OpenRouter).
- Whether the wallet itself can fail over between accounts. The page cannot choose an account inside the wallet.
- Whether `settledState()` always resolves before the retry, and how `model` appears per provider.

## Requests for TensorPass
1. An API to list the wallet's accounts for a site, their remaining allowance, and select one.
2. A documented limit-reached code with a reset time, per account.
3. A site-level "auto" mode like the Auto setting the TensorPass agents already have.
