import { describe, expect, it } from "vitest";
import { assignedParticipants } from "@/modules/tournaments/heatAvailability";
import { DEFAULT_WORKOUT_TIE_BREAKER, workoutTieBreakerFields, workoutTieBreakerSchema } from "@/modules/tournaments/workoutTieBreaker";
import { getCompetitionWorkflowRecommendation } from "@/modules/tournaments/competitionWorkflow";

const heats = [{ id: "heat1", workout_id: "w1" }, { id: "heat2", workout_id: "w1" }, { id: "heat3", workout_id: "w2" }];
describe("Version 1 assignment regression", () => {
  it("excludes a linked solo athlete assigned to Heat 2 when filling Heat 1", () => {
    const result = assignedParticipants("heat1", heats, [{ heat_id: "heat2", team_id: "solo-unit" }], [{ id: "solo", team_id: "solo-unit" }]);
    expect([...result.teamIds]).toEqual(["solo-unit"]);
    expect([...result.athleteIds]).toEqual(["solo"]);
  });
  it("does not depend on heat population order", () => {
    const rows = [{ heat_id: "heat2", team_id: "team2" }, { heat_id: "heat1", team_id: "team1" }];
    expect(assignedParticipants("heat1", heats, rows, []).teamIds).toEqual(assignedParticipants("heat2", [...heats].reverse(), [...rows].reverse(), []).teamIds);
  });
  it("allows the same team in a different workout", () => {
    expect(assignedParticipants("heat3", heats, [{ heat_id: "heat2", team_id: "team" }], []).teamIds.has("team")).toBe(false);
  });
  it("resolves legacy athlete assignment to its linked unit without a second entry", () => {
    const result = assignedParticipants("heat1", heats, [{ heat_id: "heat2", athlete_registration_id: "solo" }], [{ id: "solo", team_id: "unit" }]);
    expect(result.teamIds.has("unit")).toBe(true);
    expect(result.athleteIds.has("solo")).toBe(true);
  });
  it("releases a removed assignment for reuse", () => {
    expect(assignedParticipants("heat1", heats, [], [{ id: "solo", team_id: "unit" }]).teamIds.size).toBe(0);
  });
});
describe("workout tiebreaker persistence", () => {
  it("is disabled by default", () => expect(workoutTieBreakerFields(DEFAULT_WORKOUT_TIE_BREAKER)).toEqual({ tie_breaker_type: "none" }));
  it("saves the enabled configuration in the existing field", () => expect(workoutTieBreakerFields("time")).toEqual({ tie_breaker_type: "time" }));
  it("rejects unsupported scoring rules", () => expect(workoutTieBreakerSchema.safeParse("new-scoring-rule").success).toBe(false));
});
describe("setup guidance", () => {
  it("guides new competitions to divisions before workouts", () => {
    expect(getCompetitionWorkflowRecommendation({ status: "draft", divisionCount: 0, workoutCount: 0, eligibleEntrantCount: 0, heatCount: 0, completedScoreCount: 0 })).toMatchObject({ section: "progress", actionLabel: "Configure Divisions", action: "navigate" });
  });
  it("moves to workouts once divisions exist", () => {
    expect(getCompetitionWorkflowRecommendation({ status: "draft", divisionCount: 1, workoutCount: 0, eligibleEntrantCount: 0, heatCount: 0, completedScoreCount: 0 }).section).toBe("workouts");
  });
});
