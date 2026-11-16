# Steward Request — Panoptes (GenLayer)

## 1) Steward request (quoted)

> “Please add a tracked app route or hook that invokes the existing community-creation contract method so users can create the guidelines required to start the moderation workflow, and link the corrected source so we can verify the complete flow.”

## 2) Technical solution (what was added)

The contract already implemented community/guideline creation; the gap was that the frontend exposed the client method but had **no tracked hook and no UI route/section** invoking it. This has been corrected so users can create the guidelines required to start the moderation workflow directly from the app.

### Contract method (existing, on-chain)
- **Method:** `create_community(community_id: str, name: str, rules: str) -> None`
- **Behavior:** registers a community with natural-language moderation guidelines (id/name/rules, creator, timestamps); enforces length/uniqueness constraints. Guidelines are immutable and required before `submit_content` can run in that community.
- **Source:** [`contracts/panoptes.py` (L367)](https://github.com/weels007/panoptes/blob/main/contracts/panoptes.py#L367)

### Frontend client binding (existing)
- **Client method:** `Panoptes.createCommunity(communityId, name, rules, level?)` → writes `create_community` with fee presets.
- **Source:** [`frontend/lib/contracts/Panoptes.ts` (L218, L224)](https://github.com/weels007/panoptes/blob/main/frontend/lib/contracts/Panoptes.ts#L218)

### Tracked hook (added)
- **Hook:** `useCreateCommunity()` — calls `contract.createCommunity(...)`, classifies receipt outcome, and **verifies on-chain state by readback** (`getCommunity`) confirming `id`, `name`, `rules`, and `creator` before reporting success; never claims success from receipt alone. Invalidates queries on completion and surfaces verified/accepted states via toasts.
- **Source:** [`frontend/lib/hooks/usePanoptes.ts` (L86)](https://github.com/weels007/panoptes/blob/main/frontend/lib/hooks/usePanoptes.ts#L86)

### Tracked app route / UI (added)
- **Route:** `/moderate` (tracked app route) — now includes a visible **“Create guidelines”** (Create community) section/form that invokes `useCreateCommunity` → `create_community`, enabling users to create the guidelines needed to start moderation.
- **UI component:** `CreateCommunityPanel` (community id, name, guidelines/rules, fee preset; client-side length validation aligned with contract caps; submits via wallet on GenLayer Studio chain).
- **Source:** [`frontend/app/moderate/page.tsx` (panel rendered L64, component L562, anchor `#create-community` L611)](https://github.com/weels007/panoptes/blob/main/frontend/app/moderate/page.tsx#L64)

### Supporting constants (added)
- Client-side caps aligned to contract: `MAX_COMMUNITY_ID_LEN (64)`, `MAX_COMMUNITY_NAME_LEN (128)`, `MAX_RULES_LEN (4000)`.
- **Source:** [`frontend/lib/contracts/types.ts` (L97-L99)](https://github.com/weels007/panoptes/blob/main/frontend/lib/contracts/types.ts#L97)

## 3) Corrected source (for verification)

- Repository: https://github.com/weels007/panoptes (branch `main`)
- Contract: https://github.com/weels007/panoptes/blob/main/contracts/panoptes.py
- Frontend contract client: https://github.com/weels007/panoptes/blob/main/frontend/lib/contracts/Panoptes.ts
- React hooks (incl. `useCreateCommunity`): https://github.com/weels007/panoptes/blob/main/frontend/lib/hooks/usePanoptes.ts
- Tracked moderation route/UI: https://github.com/weels007/panoptes/blob/main/frontend/app/moderate/page.tsx
- This document: https://github.com/weels007/panoptes/blob/main/steward-request.md

## 4) Real evidence & proof

### Canonical on-chain deployment (studionet)
- **Contract (Panoptes):** `0x7feE237eC31b90C2A3746437a920BfdFbf74457b` (GenLayer Studio / studionet, ACCEPTED / MAJORITY_AGREE)
- **Explorer/Studio link:** https://studio.genlayer.com/contracts/0x7feE237eC31b90C2A3746437a920BfdFbf74457b
- **Seeded demo data (verifiable via public reads):** community `panoptes-demo` (“Panoptes Demo Forum”), `case-0` (scam content, verdict **BLOCK**, confidence 95, status decided, history `#0 submit`), reviewer agent `Sentinel Reviewer` (`0x60356D0B40E3144d2AB69ec77E2E09600679af79`, 1 agreed review / 100% agreement).
- **Seeding script (reproducible):** [`scripts/seed_canonical.py`](https://github.com/weels007/panoptes/blob/main/scripts/seed_canonical.py) (`python scripts/seed_canonical.py 0x7feE237eC31b90C2A3746437a920BfdFbf74457b`)

### Automated verification (real)
- **Contract lint:** `genvm-lint check contracts/panoptes.py` — passed (17 methods: 10 view / 7 write).
- **Direct tests:** `python -m pytest tests/direct/ -q` — **35 passed** (thresholds, appeals, human review + mandatory note/history, reputation resync, anti-sybil, append-only history).
- **Integration tests (studionet, real LLM + full consensus):** `gltest tests/integration/test_panoptes.py -v -s --network studionet` — **3 passed** across 3 runs (101.55s, 91.28s, 90.58s), including `test_create_community`, `test_submit_content_full_consensus` (MAJORITY_AGREE, threshold-derived BLOCK for clear scam), and agent review/reputation.
- **Frontend (this change):** `cd frontend && npm run lint` (`tsc --noEmit`) — passed; `npm run build` (Next.js) — **passed** (compiled successfully, routes prerendered incl. `/moderate`).

### Commit history (public)
- `ae3bc7d` — Initial commit: Panoptes decentralized content moderation (GenLayer + Next.js)
- `aa5a599` — feat(frontend): update favicon and add pointer cursor for interactive elements
- `ffd6db9` — chore: translate project to full English (docs, contract, tests, frontend)
- *(current commit adding this steward fix + document — see `main` on the repo above)*

## 5) How to verify the complete flow

1. **Inspect corrected source:** open the linked files above — contract `create_community` (L367), client `createCommunity` (L218), hook `useCreateCommunity` with readback (L86), and `/moderate` UI `CreateCommunityPanel` (L64/L562) invoking the hook.
2. **On-chain (no wallet):** in the app’s `/audit` (or via contract reads) confirm canonical data on `0x7feE237eC31b90C2A3746437a920BfdFbf74457b`: `get_community('panoptes-demo')`, `get_case('case-0')` shows DECIDED/BLOCK with append-only `get_case_history`, and `get_stats`/agent data reflect recorded reviews.
3. **Create guidelines (wallet):** open `/moderate` → “Create guidelines” (section `#create-community`), connect MetaMask on **GenLayer Studio** (chain id `61999`), enter a unique community id/name/guidelines, and submit. The app waits for receipt/readback and only confirms once `getCommunity` verifies the created guidelines on-chain. After creation, the community appears in the selector and content can be submitted to start moderation in it.

**Note:** the canonical deployed instance’s on-chain revert/error strings predate a later English-text-only source edit (logic identical); redeploy is optional if English on-chain strings are desired. This steward fix addresses the requested tracked route/hook + verifiable source/proof for the complete guideline-creation flow.
