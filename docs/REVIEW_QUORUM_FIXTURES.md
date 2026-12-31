# Portable review quorum fixtures (developer-only)

A small original, pure teaching fixture for exact card/ballot/receipt review.
It is intentionally not a replacement for Think Tank's existing governance,
not wired into any event kernel, UI, provider, scheduler, native Home,
Reality Gate, dossier sealing, build, or deployment. It cannot run a council,
invoke a model, sign an identity, grant permission, or promote output.

## Run the synthetic tests

From a checkout containing these three new files, using Node 22+:

    node --test scripts/review-quorum-fixture.node.mjs

No dependencies, networking, storage or command execution by the module.
The module exports pure functions; it has no CLI or automatic continuation.
A developer can construct an invented card with makeCard("FIXTURE-001", 1,
"Q-PAPER"), makeBallot(card, "A", "support"), evaluate(card, ballots), and
manually serialize makeReceipt(card, ballots) using canonical(receipt).
verifyReceipt accepts exact canonical JSON only and independently re-evaluates.
There is no saving, sending, execution or application import path.

## Model and limitations

Only three fixed invented question IDs and payloads are available. The card
ID must be FIXTURE-001 through FIXTURE-999; revision is an integer 1–999.
Cards and outcomes always say REVIEW_FIXTURE_ONLY and authority NONE.
Canonical object keys sort lexically, ballot rows normalize to A/B/C, arrays
otherwise retain order, and digests use distinct UTF-8 schema-specific domain
prefixes followed by a NUL byte and canonical JSON. No free text, private notes,
real seat identities, signatures or actual identity claims are accepted.

Each of the invented fixture seats A, B and C may submit one support,
object or abstain ballot bound to the exact card digest. The threshold is
two distinct supports. Any objection blocks regardless of threshold, and
dissent remains explicit. Without objection, an absent seat makes the
outcome INCOMPLETE even when the threshold is met. A complete review with
two or more supports is labeled THRESHOLD_REACHED, including when the
remaining seat explicitly abstains; a complete review below threshold is
UNRESOLVED. Supporting, dissenting, abstaining and missing seats and the
independent threshold/blocked/complete booleans remain visible in every
outcome. These are illustrative arithmetic labels only, never a release gate
or operational permission. A newly resealed coherent fictional record can
verify; a digest is not an authenticated voter, a signature or evidence of
the truth of the question, real consent or authorization.

The receipt checks exact schema, digest, canonical representation, revision
binding, normalized ballots and independently recomputed outcome. Duplicate
keys, altered facts, stale bindings, unknown fields and noncanonical ordering
are refused. The receipt is limited to 16 KiB of UTF-8 bytes.

## Relationship to public Think Tank

Reviewed public base: b0180823ba0c7ffe0842cb0c1999497226ba1d9d.

- [Event Kernel](EVENT_KERNEL.md) describes an ordered canonical event ledger
  and deterministic replay. This fixture is not an event or ledger projection.
  It illustrates a tiny standalone exact-input recomputation only.
- [Synthesis Decision Dossier](DECISION_DOSSIER.md) separates record of decision
  basis from authority. This fixture also separates evidence integrity from
  permission, but is not a dossier or compatible dossier schema.
- [Mode Governance](MODE_GOVERNANCE.md) governs real turn plans and active
  sessions. Fixture seats do not represent those roles or agents; no mode or
  scheduler is invoked and no parity is claimed.
- [Safe Vessie Draft Handoff](VESSIE_DRAFT_HANDOFF.md) documents explicit human
  review and a separate live-run boundary. This fixture supplies no directive,
  does not copy anything to operator input, and cannot authorize a run.

These three additive source files leave every existing public file unchanged.
They are an independently written teaching candidate for public developer
review, not a private-source recovery, production integration or new repository.
Independent review and exact owner approval are required before a public PR.
