import { Slider as Sl } from "radix-ui";

export function Slider({ value, onChange, onStart, min = 0, max = 1, step = 0.01, label }) {
  return (
    <Sl.Root className="ui-slider" value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} onPointerDown={onStart} aria-label={label}>
      <Sl.Track className="ui-slider-track"><Sl.Range className="ui-slider-range" /></Sl.Track>
      <Sl.Thumb className="ui-slider-thumb" aria-label={label} />
    </Sl.Root>
  );
}
