# Version 1 finalisation report

## Implemented and tested
- Overview no longer embeds the command centre, leaderboard or validation queue.
- Competition Progress reuses existing competitor, workout, score, validation and heat data. Its heat schedule is chronological and includes saved start times.
- Configuration order is Details, Divisions, Scoring & Tiebreakers, Poster/Sponsors, Danger Zone.
- Draft guidance starts with divisions when none exist, then workouts; all tabs remain directly accessible.
- Workout creation and editing share the same tiebreaker control and validated saved field. It starts disabled, hides the method when disabled, and preserves the enabled method when reopened.
- Removed the large repeated heat judge section. Per-lane controls remain; a compact heat-judge row preserves existing heat-wide assignment capabilities.
- Existing same-workout participant filtering now also resolves legacy athlete links. Already-assigned competitors appear in a separate disabled group, not as available options.
- Removing a lane assignment refreshes both heat and competition assignment data.

## Files changed
- `src/pages/CompetitionDashboard.tsx`
- `src/modules/tournaments/competitionWorkflow.ts`
- `src/modules/tournaments/components/CommandCenter.tsx`
- `src/modules/tournaments/components/CompetitionSettingsPanel.tsx`
- `src/modules/tournaments/components/QuickWorkoutsPanel.tsx`
- `src/modules/tournaments/components/WorkoutTieBreakerFields.tsx`
- `src/modules/tournaments/workoutTieBreaker.ts`
- `src/modules/tournaments/components/HeatLaneAssigner.tsx`
- `src/modules/tournaments/components/HeatManagementPanel.tsx`
- `src/modules/tournaments/heatAvailability.ts`
- `src/test/v1Finalisation.test.ts`
- `src/lib/posterAssets.test.ts` (updated an outdated query mock; no sponsorship production changes)
- `AGENTS.md`, `roadmap.md`, this report.

## Database and data integrity
- Verified the current workout tiebreaker, settings and heat-assignment fields by a read-only schema query.
- No migrations or relationship changes.
- Browser checks used a separate authenticated test account and private competitions. Each test competition was removed by its returned ID; existing competitions were not modified.
- Poster uploads, linked shops and sponsor display implementations remain untouched.

## Validation results
- All 82 tests across 10 test files pass, including scoring engine, tiebreakers, date scheduling, status validation and sponsor listing.
- Current preview build log reports `build OK`.
- Signed-in Chromium check: Overview and Progress tabs, no duplicated queue, creation with tiebreaker enabled, database readback, reopening the saved workout, disabling the tiebreaker, second database readback.
- Signed-in Chromium heat check: assign Heat 2 before Heat 1, save individual competitor-unit and team assignments in different divisions, verify the already-assigned individual is disabled in Heat 1, save a manual lane judge, and read both assignments back.
- Mobile check at 390 × 844: no horizontal page overflow; screenshot inspected. Desktop screenshots inspected.
- No browser runtime errors in the successful run.

## Implemented but not fully tested
- The individual heat browser check used an existing-style competitor unit, not a new athlete registration. Linked-registration and legacy-assignment resolution are covered by automated tests.
- Poster upload, shop selection, score capture, score validation, publishing, athlete/team management, registration and whiteboard export were not all exercised end-to-end in a browser. Their code was preserved; scoring, scheduling, publishing validation and sponsor behaviour have automated coverage.
- Mobile Safari and Chrome on physical devices were not checked.

## Not implemented
- Version 2 separation of solo and team participant management: explicitly deferred, with current competitor relationships retained.
- No new scoring algorithms, judge accounts, unrelated redesign, mock statistics or billing changes.
