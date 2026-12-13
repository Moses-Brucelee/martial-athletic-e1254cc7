import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useId } from "react";
import type { WorkoutTieBreaker } from "../workoutTieBreaker";

export function WorkoutTieBreakerFields({ value, onChange, disabled = false }: {
  value: WorkoutTieBreaker;
  onChange: (value: WorkoutTieBreaker) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id}>Workout tiebreaker</Label>
      <Switch id={id} checked={value !== "none"} onCheckedChange={(checked) => onChange(checked ? "time" : "none")} disabled={disabled} />
    </div>
    {value !== "none" && <div className="space-y-2">
      <Select value={value} onValueChange={() => onChange("time")} disabled={disabled}>
        <SelectTrigger aria-label="Tiebreaker method"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="time">Time to checkpoint</SelectItem></SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">When primary scores tie, the quickest checkpoint time wins.</p>
    </div>}
  </div>;
}
