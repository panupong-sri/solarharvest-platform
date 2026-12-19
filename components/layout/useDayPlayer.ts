"use client";

import { useEffect, useState } from "react";

const HOURS_PER_SECOND = 1;
const MIN_FRAME_MS = 50;

/** Hour of the day that can be set by hand or played in a loop. */
export function useDayPlayer(startHour: number) {
  const [hour, setHour] = useState(startHour);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = now - last;
      if (dt >= MIN_FRAME_MS) {
        last = now;
        // Capped so a tab coming back from the background doesn't jump ahead.
        setHour((h) => (h + (Math.min(dt, 250) / 1000) * HOURS_PER_SECOND) % 24);
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return { hour, setHour, playing, setPlaying };
}
