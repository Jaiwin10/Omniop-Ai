const KEY = 'omniop.counter.sound';
let context: AudioContext | undefined;

export function soundWanted(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function keepSound(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Storage is blocked: the choice lasts for this page only.
  }
}

/** A small counter bell, made in the browser. Only ever follows something the person pressed. */
export function ding(frequency = 1760, volume = 0.12): void {
  try {
    context ??= new AudioContext();
    const start = context.currentTime;
    for (const [i, multiple] of [1, 2.76].entries()) {
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.frequency.value = frequency * multiple;
      gain.gain.setValueAtTime(volume / (i * 3 + 1), start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + 1.2);
    }
  } catch {
    // No sound here: the page works the same without it.
  }
}
