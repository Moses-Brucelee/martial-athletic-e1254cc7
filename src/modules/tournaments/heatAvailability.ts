interface Heat { id: string; workout_id?: string | null }
interface Assignment { heat_id: string; team_id?: string | null; athlete_registration_id?: string | null }
interface Registration { id: string; team_id?: string | null }

/** Preserve one entry per workout across all heats, including legacy athlete links. */
export function assignedParticipants(heatId: string, heats: Heat[], assignments: Assignment[], registrations: Registration[]) {
  const workoutId = heats.find((heat) => heat.id === heatId)?.workout_id;
  const relevantHeatIds = new Set(heats.filter((heat) => workoutId ? heat.workout_id === workoutId : heat.id === heatId).map((heat) => heat.id));
  relevantHeatIds.add(heatId);
  const teamIds = new Set<string>();
  const athleteIds = new Set<string>();
  for (const assignment of assignments) {
    if (!relevantHeatIds.has(assignment.heat_id)) continue;
    if (assignment.team_id) teamIds.add(assignment.team_id);
    if (assignment.athlete_registration_id) {
      athleteIds.add(assignment.athlete_registration_id);
      const linkedTeam = registrations.find((registration) => registration.id === assignment.athlete_registration_id)?.team_id;
      if (linkedTeam) teamIds.add(linkedTeam);
    }
  }
  for (const registration of registrations) {
    if (registration.team_id && teamIds.has(registration.team_id)) athleteIds.add(registration.id);
  }
  return { teamIds, athleteIds };
}
