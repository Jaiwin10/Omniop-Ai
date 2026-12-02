export type EntranceMode = 'full' | 'brief' | 'none';

export const ENTRANCE_STORAGE_KEY = 'omniop-visited';

/** The first-visit choreography, caret flight included, settles within this budget. */
export const FULL_ENTRANCE_MS = 1600;
/** When the mint point leaves the mark for the prompt, after it has popped in. */
export const CARET_FLIGHT_DELAY_MS = 1000;

/** Full choreography on the first visit, a short fade afterwards, none when motion is reduced. */
export function entranceMode(input: {
  visitedBefore: boolean;
  reducedMotion: boolean;
}): EntranceMode {
  if (input.reducedMotion) return 'none';
  return input.visitedBefore ? 'brief' : 'full';
}

/** Autofocus only with a precise pointer: on touch devices it would pop the keyboard unasked. */
export function shouldAutofocus(input: { finePointer: boolean }): boolean {
  return input.finePointer;
}

/** The mode chosen before first paint (see ENTRANCE_INIT_SCRIPT); "none" if it never ran. */
export function currentEntranceMode(): EntranceMode {
  const mode = document.documentElement.dataset.entrance;
  return mode === 'full' || mode === 'brief' ? mode : 'none';
}

/**
 * Inlined in <head>: picks the entrance mode before the first paint, mirroring entranceMode, and
 * remembers a visit to the welcome page. Without JavaScript no mode is set and nothing animates.
 */
export const ENTRANCE_INIT_SCRIPT = `(function(){var m='none';try{var r=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);var v=false;try{v=window.localStorage.getItem('${ENTRANCE_STORAGE_KEY}')==='1';if(window.location.pathname==='/'){window.localStorage.setItem('${ENTRANCE_STORAGE_KEY}','1');}}catch(e){}m=r?'none':(v?'brief':'full');}catch(e){}document.documentElement.dataset.entrance=m;})();`;
