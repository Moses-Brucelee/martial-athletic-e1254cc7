# Architecture rules
- The owner dashboard has no Overview tab: Progress shows monitoring first, then competition setup, so configuration lives in one place.
- Share workout tiebreaker controls and field validation between creation and editing to preserve saved semantics.
- Derive heat availability from all assignments for the same workout, resolving existing registration links; retain current competitor relationships.
- Reuse the existing competition settings component with section selection so deletion permissions and confirmation remain unchanged.

- Sponsors come only from shop profiles via competition_sponsorship_requests; the DB trigger creates/removes the sponsor listing on approve/cancel/decline, so the client never inserts sponsor rows directly.
- Dashboard featured products come from active promotional_placements pointing at a shop's featured_products index; activation is admin-only until a payment entitlement exists.
