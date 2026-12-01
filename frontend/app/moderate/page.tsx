"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ThresholdRuler } from "@/components/ThresholdRuler";
import { StatusBadge, VerdictBadge } from "@/components/VerdictBadge";
import { shortAddress } from "@/components/CaseLedger";
import { useWallet } from "@/lib/genlayer/wallet";
import type { FeePresetLevel } from "@/lib/genlayer/fees";
import type { Case, Community, Decision } from "@/lib/contracts/types";
import {
  MAX_APPEALS,
  MAX_ARGUMENT_LEN,
  MAX_COMMUNITY_ID_LEN,
  MAX_COMMUNITY_NAME_LEN,
  MAX_CONTENT_LEN,
  MAX_EVIDENCE_URI_LEN,
  MAX_NOTE_LEN,
  MAX_RULE_NOTE_LEN,
  MAX_RULES_LEN,
} from "@/lib/contracts/types";
import {
  useAppealCase,
  useAllCases,
  useCommunities,
  useCreateCommunity,
  useFlagForHumanReview,
  useResolveHumanReview,
  useSubmitContent,
  useUpdateCommunityRules,
  useCase,
} from "@/lib/hooks/usePanoptes";

const FEE_LEVELS: { value: FeePresetLevel; label: string; hint: string }[] = [
  { value: "low", label: "low", hint: "0 appeal rounds" },
  { value: "standard", label: "standard", hint: "1 appeal round" },
  { value: "high", label: "high", hint: "2 appeal rounds" },
];

export default function ModeratePage() {
  const { address, isConnected } = useWallet();
  const { data: communities } = useCommunities();
  // All ledger pages — older cases remain reachable for appeals.
  const { data: cases } = useAllCases();

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="pt-32 md:pt-36 mx-auto max-w-7xl px-5 sm:px-8">
        <header className="border-b border-hairline pb-6">
          <p className="label-mono">moderation desk</p>
          <h1 className="mt-3 text-5xl md:text-6xl">
            Submit, appeal, overrule.
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            Content is classified by the validator set under consensus. The
            verdict is derived from fixed thresholds — 40 and 70 — written into
            the contract. Everything below writes to the public ledger.
          </p>
        </header>

        <div className="grid lg:grid-cols-[1.05fr_1fr] gap-8 mt-10 items-start">
          <div className="grid gap-8">
            <CreateCommunityPanel isConnected={isConnected} />
            <SubmitPanel
              communities={communities ?? []}
              isConnected={isConnected}
            />
          </div>
          <YourRecord
            address={address}
            isConnected={isConnected}
            cases={cases ?? []}
          />
        </div>

        <CreatorDesk
          address={address}
          isConnected={isConnected}
          communities={communities ?? []}
          cases={cases ?? []}
        />

        <UpdateRulesPanel
          address={address}
          isConnected={isConnected}
          communities={communities ?? []}
        />
      </main>

      <Footer />
    </div>
  );
}

/* ========================================================================= */
/* Submit                                                                     */
/* ========================================================================= */

function SubmitPanel({
  communities,
  isConnected,
}: {
  communities: Community[];
  isConnected: boolean;
}) {
  const [communityId, setCommunityId] = useState("");
  const [content, setContent] = useState("");
  const [evidenceUri, setEvidenceUri] = useState("");
  const [feeLevel, setFeeLevel] = useState<FeePresetLevel>("standard");
  const [lastCaseId, setLastCaseId] = useState<string | null>(null);

  const { data: lastCase } = useCase(lastCaseId);
  const submit = useSubmitContent();

  const selected =
    communities.find((c) => c.id === communityId) ?? communities[0];
  const effectiveId = selected?.id ?? "";

  const canSubmit =
    isConnected && !!effectiveId && content.trim().length > 0 && !submit.isSubmitting;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    submit.mutate(
      {
        communityId: effectiveId,
        content,
        evidenceUri: evidenceUri.trim(),
        feePresetLevel: feeLevel,
      },
      {
        onSuccess: ({ caseId }) => {
          setLastCaseId(caseId);
          setContent("");
          setEvidenceUri("");
        },
        // Fallback: receipt had no case id — the ledger still refreshes.
        onError: () => setLastCaseId(null),
      }
    );
  };

  return (
    <div className="sheet p-6 md:p-7">
      <div className="flex items-center justify-between">
        <span className="label-mono">01 · submit content</span>
        <span className="label-mono">write · consensus required</span>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        {/* Community */}
        <div>
          <label htmlFor="community" className="label-mono block mb-2">
            community
          </label>
          <select
            id="community"
            className="field field-mono"
            value={effectiveId}
            onChange={(e) => setCommunityId(e.target.value)}
            disabled={communities.length === 0}
          >
            {communities.length === 0 && (
              <option value="">no communities yet</option>
            )}
            {communities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.id}
              </option>
            ))}
          </select>
          {selected && (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground border-l-2 border-bronze pl-3">
              {selected.rules}
            </p>
          )}
        </div>

        {/* Content */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <label htmlFor="content" className="label-mono">
              content
            </label>
            <span className="data-mono text-[11px] text-muted-foreground">
              {content.length}/{MAX_CONTENT_LEN}
            </span>
          </div>
          <textarea
            id="content"
            className="field min-h-40 resize-y"
            placeholder="Paste the post, message, or caption you want adjudicated…"
            value={content}
            maxLength={MAX_CONTENT_LEN}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>

        {/* Evidence URI */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <label htmlFor="evidence-uri" className="label-mono">
              evidence uri (optional)
            </label>
            <span className="data-mono text-[11px] text-muted-foreground">
              {evidenceUri.length}/{MAX_EVIDENCE_URI_LEN}
            </span>
          </div>
          <input
            id="evidence-uri"
            className="field"
            placeholder="https://... or ipfs://..."
            value={evidenceUri}
            maxLength={MAX_EVIDENCE_URI_LEN}
            onChange={(e) => setEvidenceUri(e.target.value)}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Stored on-chain as reference metadata; the contract does not fetch it.
          </p>
        </div>

        {/* Fee policy */}
        <div>
          <span className="label-mono block mb-2">fee policy</span>
          <div className="flex gap-2">
            {FEE_LEVELS.map((level) => (
              <button
                type="button"
                key={level.value}
                onClick={() => setFeeLevel(level.value)}
                className={`flex-1 px-3 py-2.5 border text-left transition-colors ${
                  feeLevel === level.value
                    ? "border-ink bg-secondary"
                    : "border-hairline hover:border-muted-foreground"
                }`}
              >
                <span className="data-mono text-xs block uppercase tracking-wider">
                  {level.label}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {level.hint}
                </span>
              </button>
            ))}
          </div>
        </div>

        <button type="submit" className="btn-ink w-full" disabled={!canSubmit}>
          {submit.isSubmitting
            ? "awaiting consensus…"
            : isConnected
              ? "submit to consensus"
              : "connect wallet to submit"}
        </button>

        {!isConnected && (
          <p className="data-mono text-[11px] text-muted-foreground text-center">
            reads are public; writes need a wallet
          </p>
        )}
      </form>

      {/* Result — the measurement that produced the verdict */}
      {lastCase && (
        <div className="mt-6 pt-6 border-t border-hairline animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="label-mono">your latest submission</span>
            <span className="data-mono text-xs">{lastCase.id}</span>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <VerdictBadge decision={lastCase.decision} />
            <StatusBadge status={lastCase.status} />
            <span className="data-mono text-xs text-muted-foreground ml-auto">
              {lastCase.primary_category}
            </span>
          </div>

          <div className="mt-4">
            <ThresholdRuler
              confidence={lastCase.confidence}
              decision={lastCase.decision}
              size="lg"
            />
          </div>

          <p className="mt-4 text-sm leading-relaxed text-muted-foreground italic border-l-2 border-bronze pl-3">
            {lastCase.reasoning}
          </p>

          <Link href="/audit" className="btn-ghost mt-5 w-full">
            inspect in audit log
          </Link>
        </div>
      )}
    </div>
  );
}

/* ========================================================================= */
/* Your record — appeals                                                      */
/* ========================================================================= */

function YourRecord({
  address,
  isConnected,
  cases,
}: {
  address: string | null;
  isConnected: boolean;
  cases: Case[];
}) {
  const mine = useMemo(
    () =>
      cases
        .filter(
          (c) =>
            address && c.submitter.toLowerCase() === address.toLowerCase()
        )
        .slice()
        .reverse(),
    [cases, address]
  );

  return (
    <div className="sheet p-6 md:p-7">
      <div className="flex items-center justify-between">
        <span className="label-mono">02 · your submissions</span>
        <span className="label-mono">appeal · max {MAX_APPEALS}</span>
      </div>

      {!isConnected && (
        <p className="mt-5 text-sm text-muted-foreground">
          Connect a wallet to see the cases you submitted and appeal any verdict
          you disagree with.
        </p>
      )}

      {isConnected && mine.length === 0 && (
        <p className="mt-5 text-sm text-muted-foreground">
          Nothing submitted from this address yet. Your cases and their appeal
          buttons will appear here.
        </p>
      )}

      <ul className="mt-5 space-y-4">
        {mine.map((c) => (
          <AppealCard key={c.id} case={c} />
        ))}
      </ul>
    </div>
  );
}

function AppealCard({ case: c }: { case: Case }) {
  const [open, setOpen] = useState(false);
  const [argument, setArgument] = useState("");
  const [evidenceUri, setEvidenceUri] = useState("");
  const appeal = useAppealCase();

  const eligible =
    c.status !== "human_review" && c.appeals < MAX_APPEALS;

  return (
    <li className="border border-hairline p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="data-mono text-xs text-muted-foreground">{c.id}</span>
        <VerdictBadge decision={c.decision} />
        <StatusBadge status={c.status} />
        <span className="data-mono text-[11px] text-muted-foreground ml-auto">
          appeals {c.appeals}/{MAX_APPEALS}
        </span>
      </div>

      <p className="mt-2.5 text-sm leading-snug line-clamp-2">{c.content}</p>

      {eligible ? (
        <>
          <button
            className="btn-ghost mt-3"
            onClick={() => setOpen((v) => !v)}
            disabled={appeal.isPending}
          >
            {open ? "cancel" : "appeal this verdict"}
          </button>

          {open && (
            <div className="mt-3 space-y-3 animate-fade-in">
              <div>
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="label-mono">your argument</span>
                  <span className="data-mono text-[11px] text-muted-foreground">
                    {argument.length}/{MAX_ARGUMENT_LEN}
                  </span>
                </div>
                <textarea
                  className="field min-h-24 text-sm"
                  placeholder="Explain why the classification is wrong. It is re-run with your argument in context…"
                  value={argument}
                  maxLength={MAX_ARGUMENT_LEN}
                  onChange={(e) => setArgument(e.target.value)}
                />
              </div>
              <div>
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="label-mono">evidence uri (optional)</span>
                  <span className="data-mono text-[11px] text-muted-foreground">
                    {evidenceUri.length}/{MAX_EVIDENCE_URI_LEN}
                  </span>
                </div>
                <input
                  className="field text-sm"
                  placeholder="https://... or ipfs://..."
                  value={evidenceUri}
                  maxLength={MAX_EVIDENCE_URI_LEN}
                  onChange={(e) => setEvidenceUri(e.target.value)}
                />
              </div>
              <button
                className="btn-bronze w-full"
                disabled={appeal.isPending || argument.trim().length === 0}
                onClick={() =>
                  appeal.mutate(
                    { caseId: c.id, argument, evidenceUri: evidenceUri.trim() },
                    {
                      onSuccess: () => {
                        setOpen(false);
                        setArgument("");
                        setEvidenceUri("");
                      },
                    }
                  )
                }
              >
                {appeal.isPending ? "re-classifying…" : "file appeal"}
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="mt-3 label-mono">
          {c.status === "human_review"
            ? "under human review"
            : "appeal limit reached"}
        </p>
      )}
    </li>
  );
}

/* ========================================================================= */
/* Creator desk — human-in-the-loop                                           */
/* ========================================================================= */

function CreatorDesk({
  address,
  isConnected,
  communities,
  cases,
}: {
  address: string | null;
  isConnected: boolean;
  communities: Community[];
  cases: Case[];
}) {
  const mine = useMemo(() => {
    if (!address) return [];
    return communities.filter(
      (c) => c.creator.toLowerCase() === address.toLowerCase()
    );
  }, [communities, address]);

  if (!isConnected) return null;

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between border-b border-hairline pb-3">
        <h2 className="text-3xl">Creator review desk</h2>
        <span className="label-mono">human-in-the-loop</span>
      </div>

      {mine.length === 0 ? (
        <p className="mt-5 text-sm text-muted-foreground">
          This wallet has not created a community, so there is no manual review
          authority here. Appeals still work above — anyone can appeal their
          own case.
        </p>
      ) : (
        <div className="mt-6 space-y-8">
          {mine.map((community) => {
            const communityCases = cases
              .filter((c) => c.community_id === community.id)
              .slice()
              .reverse();
            return (
              <div key={community.id} className="sheet">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 rule-b bg-secondary/50">
                  <div>
                    <span className="text-lg" style={{ fontFamily: "var(--font-display)" }}>
                      {community.name}
                    </span>
                    <span className="data-mono text-xs text-muted-foreground ml-3">
                      {community.id}
                    </span>
                  </div>
                  <span className="label-mono">
                    {communityCases.length} cases
                  </span>
                </div>

                <ul>
                  {communityCases.length === 0 && (
                    <li className="px-5 py-5 label-mono">no cases yet</li>
                  )}
                  {communityCases.map((c) => (
                    <ReviewRow key={c.id} case={c} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ReviewRow({ case: c }: { case: Case }) {
  const flag = useFlagForHumanReview();
  const resolve = useResolveHumanReview();
  const [note, setNote] = useState("");

  const needsNote = c.status === "human_review";
  const canResolve = note.trim().length > 0 && note.length <= MAX_NOTE_LEN;

  return (
    <li className="px-5 py-4 rule-b last:border-b-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="data-mono text-xs text-muted-foreground w-[84px]">
          {c.id}
        </span>
        <span className="flex-1 min-w-[180px] text-sm line-clamp-1">
          {c.content}
        </span>
        <VerdictBadge decision={c.decision} />
        <StatusBadge status={c.status} />

        {!needsNote && (
          <div className="ml-auto">
            <button
              className="btn-ghost"
              disabled={flag.isPending}
              onClick={() => flag.mutate(c.id)}
            >
              {flag.isPending ? "flagging…" : "flag for human review"}
            </button>
          </div>
        )}
      </div>

      {needsNote && (
        <div className="mt-3 space-y-3 animate-fade-in">
          {/* A third-party decision must store its justification (on-chain). */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="label-mono">resolution note (required)</span>
              <span className="data-mono text-[11px] text-muted-foreground">
                {note.length}/{MAX_NOTE_LEN}
              </span>
            </div>
            <textarea
              className="field min-h-20 text-sm"
              placeholder="Why this final decision? Stored on the public ledger with your override…"
              value={note}
              maxLength={MAX_NOTE_LEN}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {(["ALLOW", "FLAG", "BLOCK"] as Decision[]).map((d) => (
              <button
                key={d}
                className="btn-ink"
                style={
                  d === "ALLOW"
                    ? { background: "var(--allow)", borderColor: "var(--allow)" }
                    : d === "FLAG"
                      ? { background: "var(--flag)", borderColor: "var(--flag)" }
                      : { background: "var(--block)", borderColor: "var(--block)" }
                }
                disabled={resolve.isPending || !canResolve}
                onClick={() =>
                  resolve.mutate(
                    { caseId: c.id, finalDecision: d, note: note.trim() },
                    { onSuccess: () => setNote("") }
                  )
                }
              >
                {resolve.isPending ? "resolving…" : `resolve ${d}`}
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

/* ========================================================================= */
/* Create community / guidelines                                            */
/* ========================================================================= */

function CreateCommunityPanel({ isConnected }: { isConnected: boolean }) {
  const [communityId, setCommunityId] = useState("");
  const [name, setName] = useState("");
  const [rules, setRules] = useState("");
  const [feeLevel, setFeeLevel] = useState<FeePresetLevel>("standard");

  const create = useCreateCommunity();

  const trimmedId = communityId.trim();
  const trimmedName = name.trim();
  const trimmedRules = rules.trim();

  const idOk =
    trimmedId.length > 0 && trimmedId.length <= MAX_COMMUNITY_ID_LEN;
  const nameOk =
    trimmedName.length > 0 && trimmedName.length <= MAX_COMMUNITY_NAME_LEN;
  const rulesOk =
    trimmedRules.length > 0 && trimmedRules.length <= MAX_RULES_LEN;

  const canCreate =
    isConnected &&
    idOk &&
    nameOk &&
    rulesOk &&
    !create.isPending;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    create.mutate(
      {
        communityId: trimmedId,
        name: trimmedName,
        rules,
        feePresetLevel: feeLevel,
      },
      {
        onSuccess: ({ verified }) => {
          if (verified) {
            setCommunityId("");
            setName("");
            setRules("");
          }
        },
      }
    );
  };

  return (
    <section className="glass-card p-6 md:p-7" id="create-community">
      <p className="label-mono">community</p>
      <h2 className="mt-2 text-2xl">Create guidelines</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Register a community with natural-language moderation guidelines. This
        writes the on-chain rules required before anyone can submit content for
        consensus moderation in this community.
      </p>

      <form onSubmit={handleCreate} className="mt-6 grid gap-5">
        {/* Community ID */}
        <div>
          <label htmlFor="new-community-id" className="label-mono block mb-2">
            community id
          </label>
          <input
            id="new-community-id"
            className="field"
            placeholder="e.g. forum-rules"
            value={communityId}
            onChange={(e) => setCommunityId(e.target.value)}
            maxLength={MAX_COMMUNITY_ID_LEN}
          />
          <div className="mt-1 flex justify-between text-[11px] font-mono text-muted-foreground">
            <span>Immutable identifier used by submitters.</span>
            <span className={communityId.length > MAX_COMMUNITY_ID_LEN ? "text-[var(--block)]" : ""}>
              {communityId.length}/{MAX_COMMUNITY_ID_LEN}
            </span>
          </div>
        </div>

        {/* Name */}
        <div>
          <label htmlFor="new-community-name" className="label-mono block mb-2">
            name
          </label>
          <input
            id="new-community-name"
            className="field"
            placeholder="e.g. Panoptes Demo Forum"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_COMMUNITY_NAME_LEN}
          />
          <div className="mt-1 flex justify-end text-[11px] font-mono text-muted-foreground">
            <span className={name.length > MAX_COMMUNITY_NAME_LEN ? "text-[var(--block)]" : ""}>
              {name.length}/{MAX_COMMUNITY_NAME_LEN}
            </span>
          </div>
        </div>

        {/* Rules */}
        <div>
          <label htmlFor="new-community-rules" className="label-mono block mb-2">
            guidelines (rules)
          </label>
          <textarea
            id="new-community-rules"
            className="field min-h-[160px] resize-y"
            placeholder="Describe what is allowed and what is not (e.g. No spam, no hate speech, no scams, no harassment)."
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            maxLength={MAX_RULES_LEN}
          />
          <div className="mt-1 flex justify-between text-[11px] font-mono text-muted-foreground">
            <span>Natural-language rules evaluated by validators in consensus.</span>
            <span className={rules.length > MAX_RULES_LEN ? "text-[var(--block)]" : ""}>
              {rules.length}/{MAX_RULES_LEN}
            </span>
          </div>
        </div>

        {/* Fee preset */}
        <div>
          <p className="label-mono mb-2">fee preset</p>
          <div className="flex flex-wrap gap-2">
            {FEE_LEVELS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFeeLevel(f.value)}
                className="rounded-lg border px-3 py-2 text-left transition-colors"
                style={
                  feeLevel === f.value
                    ? {
                        borderColor: "var(--primary)",
                        background: "color-mix(in srgb, var(--primary) 10%, transparent)",
                      }
                    : { borderColor: "var(--hairline)" }
                }
              >
                <span className="block font-mono text-[11px] uppercase tracking-[0.12em]">
                  {f.label}
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {f.hint}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <p className="text-xs text-muted-foreground">
            {isConnected
              ? "Creates a community via the on-chain create_community method; verified by readback."
              : "Connect a wallet to create a community."}
          </p>
          <button type="submit" className="btn-ink shrink-0" disabled={!canCreate}>
            {create.isPending ? "creating." : "create community"}
          </button>
        </div>
      </form>
    </section>
  );
}


/* ========================================================================= */
/* Update community rules (creator-only, append-only version history)         */
/* ========================================================================= */

function UpdateRulesPanel({
  address,
  isConnected,
  communities,
}: {
  address: string | null;
  isConnected: boolean;
  communities: Community[];
}) {
  const mine = useMemo(
    () =>
      communities.filter(
        (c) => !!address && c.creator.toLowerCase() === address.toLowerCase()
      ),
    [communities, address]
  );
  const [communityId, setCommunityId] = useState("");
  const [rules, setRules] = useState("");
  const [note, setNote] = useState("");
  const update = useUpdateCommunityRules();

  const selected = mine.find((c) => c.id === communityId) ?? mine[0];
  const effectiveId = selected?.id ?? "";

  const canUpdate =
    isConnected &&
    !!effectiveId &&
    rules.trim().length > 0 &&
    rules.length <= MAX_RULES_LEN &&
    note.trim().length > 0 &&
    note.length <= MAX_RULE_NOTE_LEN &&
    !update.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdate) return;
    update.mutate(
      { communityId: effectiveId, newRules: rules, note: note.trim() },
      {
        onSuccess: ({ verified }) => {
          if (verified) {
            setRules("");
            setNote("");
          }
        },
      }
    );
  };

  return (
    <section className="mt-12 border border-hairline p-6 md:p-7" id="update-rules">
      <p className="label-mono">guideline governance</p>
      <h2 className="mt-2 text-2xl">Update community rules</h2>
      <p className="mt-2 text-sm text-muted-foreground max-w-3xl">
        Community creators can publish new guideline versions. Each update is
        append-only in on-chain rule history with a mandatory change note; future
        classifications use the latest rules.
      </p>

      {!isConnected ? (
        <p className="mt-6 text-sm text-muted-foreground border-l-2 border-bronze pl-4">
          Connect the creator wallet to update guidelines.
        </p>
      ) : mine.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground border-l-2 border-bronze pl-4">
          This wallet has not created a community.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 grid gap-5 max-w-3xl">
          <div>
            <label htmlFor="update-community" className="label-mono block mb-2">
              community
            </label>
            <select
              id="update-community"
              className="field"
              value={effectiveId}
              onChange={(e) => setCommunityId(e.target.value)}
            >
              {mine.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.id}) · v{c.rules_version}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-2">
              <label htmlFor="update-rules-text" className="label-mono">
                new rules
              </label>
              <span className="data-mono text-[11px] text-muted-foreground">
                {rules.length}/{MAX_RULES_LEN}
              </span>
            </div>
            <textarea
              id="update-rules-text"
              className="field min-h-[140px] resize-y"
              placeholder="Enter the updated natural-language guidelines."
              value={rules}
              maxLength={MAX_RULES_LEN}
              onChange={(e) => setRules(e.target.value)}
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-2">
              <label htmlFor="update-rules-note" className="label-mono">
                change note (required)
              </label>
              <span className="data-mono text-[11px] text-muted-foreground">
                {note.length}/{MAX_RULE_NOTE_LEN}
              </span>
            </div>
            <input
              id="update-rules-note"
              className="field"
              placeholder="Why are these guidelines changing?"
              value={note}
              maxLength={MAX_RULE_NOTE_LEN}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <p className="text-xs text-muted-foreground">
              Verified by on-chain readback (rules version increment).
            </p>
            <button type="submit" className="btn-ink shrink-0" disabled={!canUpdate}>
              {update.isPending ? "updating." : "update rules"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
