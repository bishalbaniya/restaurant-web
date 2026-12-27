import { useEffect, useRef, useState } from "react";
const modes = ["Vibrate", "Sound", "Mute"] as const;
let audio: AudioContext | undefined;
function signal(mode: string) {
  if (mode === "Vibrate") navigator.vibrate?.([220, 100, 220]);
  if (mode === "Sound" && window.AudioContext) {
    const ctx = (audio ??= new AudioContext());
    void ctx.resume();
    const tone = ctx.createOscillator(),
      gain = ctx.createGain();
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    tone.connect(gain).connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + 0.46);
  }
}
export function Alerts({ ids }: { ids?: string[] }) {
  const [mode, set] = useState(
    () => localStorage.getItem("alerts") || "Vibrate",
  );
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!ids) return;
    if (seen.current && ids.some((id) => !seen.current!.has(id))) signal(mode);
    seen.current = new Set(ids);
  }, [ids, mode]);
  return (
    <button
      className="alert-mode"
      onClick={() => {
        const next = modes[(modes.findIndex((m) => m === mode) + 1) % 3];
        set(next);
        localStorage.setItem("alerts", next);
        signal(next);
      }}
    >
      Alerts · {mode}
    </button>
  );
}
