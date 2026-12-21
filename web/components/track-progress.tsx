import { useId, useState } from "react";
import type { PlaybackState } from "./media";

function timestamp(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

// A stylized waveform for the seek control. Only the elapsed portion is supplied by the player.
const bars = Array.from({ length: 112 }, (_, i) => {
  const envelope = 0.53 + Math.sin(i * 0.22) * 0.23 + Math.sin(i * 0.47) * 0.19;
  const height = Math.round(4 + envelope * (21 + 17 * Math.sin(i * 73)));
  return <rect key={i} x={i * 5} y={20 - height / 2} width="3" height={height} rx="1.5"/>;
});

export function TrackProgress({ snapshot, seek }: { snapshot: PlaybackState | null; seek?: (seconds: number) => void }) {
  const id = useId();
  const [pending, setPending] = useState<number | null>(null);
  const duration = snapshot?.duration ?? 0;
  const position = pending ?? snapshot?.position ?? 0;
  const elapsed = timestamp(position);
  const total = duration ? timestamp(duration) : "--:--";

  return (
    <div className="track-progress">
      <span>{elapsed}</span>
      <div className="waveform">
        <svg viewBox="0 0 558 40" preserveAspectRatio="none" aria-hidden="true"><g id={id}>{bars}</g></svg>
        <svg viewBox="0 0 558 40" preserveAspectRatio="none" aria-hidden="true"
          style={{ clipPath: `inset(0 ${duration ? Math.max(0, 100 - 100 * position / duration) : 100}% 0 0)` }}><use href={`#${id}`} /></svg>
        {duration > 0 && seek && (
          <input type="range" min="0" max={duration} step="0.1" value={position}
            aria-label="Seek" aria-valuetext={`${elapsed} of ${total}`}
            onPointerDown={() => setPending(position)}
            onPointerCancel={() => setPending(null)}
            onPointerUp={(event) => { seek(event.currentTarget.valueAsNumber); setPending(null); }}
            onChange={(event) => {
              if (pending !== null) setPending(event.currentTarget.valueAsNumber);
              else seek(event.currentTarget.valueAsNumber);
            }} />
        )}
      </div>
      <span>{total}</span>
    </div>
  );
}
