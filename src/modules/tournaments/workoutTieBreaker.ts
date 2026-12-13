import { z } from "zod";

export const workoutTieBreakerSchema = z.enum(["none", "time"]);
export type WorkoutTieBreaker = z.infer<typeof workoutTieBreakerSchema>;
export const DEFAULT_WORKOUT_TIE_BREAKER: WorkoutTieBreaker = "none";

export function workoutTieBreakerFields(value: WorkoutTieBreaker) {
  return { tie_breaker_type: workoutTieBreakerSchema.parse(value) };
}
