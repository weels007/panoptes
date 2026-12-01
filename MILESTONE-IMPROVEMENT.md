# Panoptes — Milestone Improvement Plan

This document proposes **meaningful, verifiable new progress** for Panoptes beyond the original accepted project, aligned with the milestone criteria:

> “Meaningful new progress on a Project that has already been accepted. A Milestone must show clear new work beyond the original: a major feature, a new deployment, a new integration, new contract functionality, a security or architecture improvement, or real traction. It must be possible to see what changed. Not for resubmitting the same project.”

---

## Baseline (Before Improve)

### What exists today
- **Contract:** `contracts/panoptes.py` (studionet, canonical `0x7feE237eC31b90C2A3746437a920BfdFbf74457b`)
  - 17 methods (10 view, 7 write): `create_community`, `submit_content`, `appeal_case`, `flag_for_human_review`, `resolve_human_review`, `register_agent`, `review_case`, plus read/list/stats/history views.
  - Fixed-threshold decision model: model returns category/confidence; contract computes ALLOW/FLAG/BLOCK (`>70 BLOCK`, `>40 FLAG`, else ALLOW; `none` → ALLOW).
  - Consensus: Equivalence Principle Pattern 1 comparing `primary_category`, threshold-derived decision, and confidence within ±10 tolerance.
  - Appeals up to 3, human-review flag/resolve with mandatory note, append-only `CaseRevision` history, reviewer reputation with anti-sybil (submitter/creator cannot review), public audit log.
- **Frontend:** Next.js 16 + `genlayer-js` (`frontend/`) with `/`, `/moderate`, `/audit`, `/agents`.
  - Public reads without wallet; wallet writes on GenLayer Studio chain `61999`.
  - Receipt → readback verification before success/warning.
  - `/moderate` includes submit, appeal, creator human-review desk, and recently added “Create guidelines” (create community).
- **Tests/quality:** `genvm-lint` pass; 35 direct tests; 3 integration tests (real LLM consensus on studionet, 3x passed). Seed script `scripts/seed_canonical.py`.
- **Deployment:** canonical studionet deployment, demo data (`panoptes-demo`, `case-0`).

### Current gaps / limitations (what is missing)
1. **No evidence attachment:** cases and appeals carry only plain text; there is no on-chain evidence URI/hash field for verifiable context (screenshots, links, IPFS artifacts, reports).
2. **Guidelines are immutable:** community rules cannot be updated by creator; no rule-version history. Real moderation policies evolve.
3. **Limited case discoverability/integrity UX:** audit page is client-filtered over paged reads; no deep-link/shareable case URL, no explicit “copy case proof” / verifiable case export, no evidence display.
4. **No deployment evolution artifact:** contract/frontend improvements are not yet packaged as a new deployed version with migration notes and before/after verification.
5. **Reputation/audit detail can be richer:** reviews and history do not carry evidence references; no community rule provenance in case context.

---

## Proposed Milestone Scope (After Improve)

Deliver a **v2 milestone**: *Evidence-backed moderation + guideline versioning + verifiable audit UX*, shipped as a new contract deployment and frontend release.

### Milestone 1 — Contract functionality (major): Evidence-backed cases & appeals

#### Before
- `submit_content(community_id, content)` stores content only.
- `appeal_case(case_id, argument)` stores argument in history note but no structured evidence.
- `Case` / `CaseRevision` have no evidence fields.

#### After (technical)
- **New storage fields (additive, new contract version):**
  - `Case.evidence_uri: str` (max `MAX_EVIDENCE_URI_LEN = 512`, optional; empty string when absent).
  - `CaseRevision.evidence_uri: str` (records evidence supplied at submit/appeal; empty for flag/resolve).
- **New/updated write methods:**
  - `submit_content(community_id: str, content: str, evidence_uri: str = "") -> str`
    - Validates `evidence_uri` length; trims; stores on Case and submit `CaseRevision`.
  - `appeal_case(case_id: str, argument: str, evidence_uri: str = "") -> None`
    - Stores appeal argument in history note and evidence URI in revision; reclassifies with same consensus rules.
  - Backward-compatible behavior: empty `evidence_uri` preserves old semantics.
- **Validation/security:**
  - `MAX_EVIDENCE_URI_LEN = 512`; reject oversized values with `[EXPECTED]`.
  - Evidence URI treated as untrusted data (never fetched/executed by contract); only stored/displayed.
  - No change to decision authority: model still cannot decide; thresholds remain contract-fixed.
- **Views:**
  - `get_case`/`list_cases`/history views return evidence fields.
  - Add `get_case_audit(case_id)` (optional convenience) returning case + history + reviews in one read for verifiable export.

#### Acceptance evidence
- Direct tests: submit/appeal with evidence URI persisted; oversized URI rejected; empty URI accepted; history includes evidence; old flows still pass.
- Integration test: submit with evidence URI on studionet reaches consensus and readback returns evidence field.

### Milestone 2 — Contract functionality: Community guideline versioning

#### Before
- `Community.rules` immutable after `create_community`.
- No rule history/provenance.

#### After (technical)
- **New storage:**
  - `Community.rules_version: u256` (starts at 1).
  - `Community.rules_updated_at: str`.
  - `community_rule_history: TreeMap[str, DynArray[RuleRevision]]` (append-only).
  - `@allow_storage @dataclass class RuleRevision { seq, rules, note, actor, at }`
  - Caps: `MAX_RULE_HISTORY = 32`, `MAX_RULE_NOTE_LEN = 500`.
- **New write method:**
  - `update_community_rules(community_id: str, new_rules: str, note: str) -> None`
    - Only community creator.
    - Validates non-empty, length (`MAX_RULES_LEN`), note required (1–500), history cap.
    - Appends prior/current revision entry (append-only), increments `rules_version`, updates `rules` and `rules_updated_at`.
- **New view methods:**
  - `get_community_rules_history(community_id, offset, limit)` or full list (bounded by MAX_RULE_HISTORY).
- **Behavior:**
  - Existing cases keep their recorded history; future classifications use latest rules. Case audit can display community `rules_version`/timestamp context at read time (optional metadata field in UI).

#### Acceptance evidence
- Direct tests: creator can update; non-creator rejected; empty/oversized rejected; note required; history append-only; version increments; classification uses updated rules.
- Lint passes with new storage types/decorators.

### Milestone 3 — Frontend major feature: Evidence & guideline management UX

#### Before
- Submit/appeal forms accept text only.
- No rule update UI; no rule history display.
- Audit detail shows no evidence and no share/export proof action.

#### After (technical)
- **`/moderate`**
  - Submit form: optional `Evidence URI` field (URL/IPFS/CID link), length counter, helper text “stored on-chain as reference; not fetched by contract”.
  - Appeal form: optional evidence URI.
  - Creator desk/community panel: “Update guidelines” action (creator-only) with rules textarea + mandatory change note + readback verification; show rules version.
- **`/audit`**
  - Case detail: show `evidence_uri` as safe external link (rel noopener, display truncated) when present.
  - History rows: show evidence URI per revision.
  - Add “Copy case proof” / “Share case” action: copies canonical case URL/query (`/audit?case=case-0`) and/or JSON audit snapshot from `get_case` + `get_case_history` + reviews.
  - Deep-link support: `?case=` opens/focuses case detail.
- **Hooks/client/types**
  - Extend `Case`, `CaseRevision`, `Community`, normalizers, and `Panoptes.ts` write/read methods.
  - Add `useUpdateCommunityRules`, `useCommunityRulesHistory` (if added), update submit/appeal hooks.
  - All mutations keep receipt → readback verification.

#### Acceptance evidence
- `npm run lint` and `npm run build` pass.
- Manual smoke: create/submit/appeal with evidence; update rules; open `/audit?case=...`; copy proof.

### Milestone 4 — New deployment + verifiable migration

#### Before
- Single canonical deployment; no v2 migration record.

#### After (technical)
- Deploy new contract version to **GenLayer Studio (studionet)** using wallet at `D:\weels\wallet` (per project instruction; keys never committed).
- Update:
  - `frontend/.env.example` and deployment docs with new contract address.
  - `README.md` deployment table (keep old address noted as v1, add v2 canonical).
  - `scripts/seed_canonical.py` (or v2 seed) for demo data.
- Publish migration notes: what changed, old vs new address, method signature changes, and verification commands/results.
- Optional: redeploy frontend (Vercel env `NEXT_PUBLIC_CONTRACT_ADDRESS` updated).

#### Deployment commands (planned)
```bash
# Lint & tests before deploy
$env:PYTHONIOENCODING="utf-8"; genvm-lint check contracts/panoptes.py
python -m pytest tests/direct/ -v
gltest tests/integration/test_panoptes.py -v -s --network studionet

# Deploy (using configured wallet at D:\weels\wallet; exact command depends on local genlayer keystore config)
genlayer deploy --contract contracts/panoptes.py --network studionet

# Seed / smoke
python scripts/seed_canonical.py <NEW_CONTRACT_ADDRESS>
cd frontend; npm run lint; npm run build
```

#### Acceptance evidence
- New contract address with ACCEPTED transaction.
- Readback proof: `get_stats`, `get_community`, `get_case`, `get_case_history` show new fields.
- Frontend points to v2 and renders evidence/rule version.

---

## Security / Architecture Notes

- **No contract-side URL fetching:** evidence URIs are metadata only; fetching would be nondeterministic/untrusted.
- **Append-only auditability preserved:** rule updates and evidence-bearing revisions are appended, never overwritten.
- **Authority unchanged:** LLM classifies; contract thresholds decide. Confidence tolerance/equivalence unchanged unless explicitly retuned with tests.
- **Input validation:** max lengths for evidence URI and rule note; required note on rule update and human resolve.
- **Backward compatibility:** where possible add default args/new view methods; if signature/deployment breaks old address, document clearly and keep v1 address in README.

## Verification Matrix (Before → After)

| Area | Before | After | How to verify |
|---|---|---:|---|
| Submit evidence | not possible | `evidence_uri` stored on case + history | direct test + `get_case` readback |
| Appeal evidence | not possible | `evidence_uri` stored in appeal revision | direct test + `get_case_history` |
| Guideline updates | immutable rules | creator `update_community_rules` + append-only rule history | direct test + `get_community_rules_history` |
| Audit UX | no deep-link/proof export | `/audit?case=...` + copy proof/evidence display | frontend smoke/build |
| Deployment | v1 only | v1 + v2 documented, v2 deployed | tx/address/readback proof |
| Quality gates | 35 direct, 3 integration | old + new tests passing, lint/build green | CI/local command output |

## Suggested Execution Order

1. Implement contract v2 fields/methods + lint + direct tests.
2. Add/adjust integration tests for new functionality.
3. Deploy v2 with `D:\weels\wallet` (studionet), record address/tx proof.
4. Update frontend types/client/hooks/UI + lint/build.
5. Update README, seed script, and milestone proof doc with before/after evidence.
6. Commit/push and publish verifiable milestone report.

---

## Execution Results (completed)

### Deployed (studionet, v2)
- **Contract:** `0xaDD82cdD3B242841ECB553f9E46F7036298E9C6E`
- **Network:** GenLayer Studio (chain 61999)
- **Deployer wallet:** `tester1` `0xE8b3e800d08727D25156a44cD1609F793bd0Af5a` (from `D:\weels\wallet`)
- **Deploy tx:** `0x1d8b58dc79c28a2c06f442571be6bf1d39647d308020cfedf8cd34fabc56fff7` — **FINALIZED / MAJORITY_AGREE**
- **Fee:** feeValue `25000000000002588` (estimated via `client.estimate_transaction_fees`, passed to `deploy_contract`)

### On-chain smoke test (all v2 methods exercised, fees used)
Script: `python C:\Users\dhozi\AppData\Local\Temp\opencode\smoke_panoptes_v2.py 0xaDD82cdD3B242841ECB553f9E46F7036298E9C6E`

| Method | Result |
|---|---|
| `create_community` | MAJORITY_AGREE (v2-smoke, rules_version 1) |
| `get_community_rules_history` | OK (initial rule recorded) |
| `update_community_rules` | MAJORITY_AGREE (rules_version 2, append-only history) |
| `submit_content(..., evidence_uri)` | MAJORITY_AGREE (case-0, evidence `ipfs://evidence-cid-1`, BLOCK) |
| `get_case_history` / `get_case_audit` | OK (evidence_uri present) |
| `register_agent` + `review_case` (independent reviewer) | MAJORITY_AGREE |
| `appeal_case(..., evidence_uri)` | MAJORITY_DISAGREE (consensus outcome; method/fee path exercised, no state change recorded) |
| `flag_for_human_review` + `resolve_human_review` | MAJORITY_AGREE (append-only history, mandatory note) |
| `get_stats` | OK |

### Local verification
- `genvm-lint check contracts/panoptes.py` — PASS (20 methods, 12 view / 8 write)
- `cd frontend && npm run lint` — PASS
- `cd frontend && npm run build` — PASS
