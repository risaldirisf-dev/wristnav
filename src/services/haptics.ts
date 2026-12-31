let audioCtx: AudioContext | null = null;

function playTick(frequency = 140, durationMs = 75): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio context autoplay restrictions gracefully
  }
}

export function buildVibrationPattern(pulses: number): number[] {
  const safePulses = Math.max(1, Math.min(5, pulses));
  const pattern: number[] = [];
  for (let i = 0; i < safePulses; i++) {
    pattern.push(safePulses === 1 ? 140 : safePulses === 2 ? 110 : 85);
    if (i < safePulses - 1) pattern.push(95);
  }
  return pattern;
}

export function triggerHapticPulse(
  pulses: number,
  onVisualPulse?: (active: boolean) => void
): void {
  const pattern = buildVibrationPattern(pulses);
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Some browsers restrict vibrate without gesture
    }
  }

  let delay = 0;
  for (let i = 0; i < pattern.length; i++) {
    const dur = pattern[i];
    if (i % 2 === 0) {
      const start = delay;
      window.setTimeout(() => {
        onVisualPulse?.(true);
        playTick(pulses >= 3 ? 190 : pulses === 2 ? 160 : 125, dur);
      }, start);
      window.setTimeout(() => {
        onVisualPulse?.(false);
      }, start + dur);
    }
    delay += dur;
  }
}
