/**
 * Omniop ends each chat reply with one line of suggested next questions after this marker
 * (ADR-061). The line is never shown as part of the answer; the app shows the questions as
 * buttons, and the model does not see the line again in later turns.
 */
export const FOLLOW_UPS_MARKER = '<<next>>';
const MAX_FOLLOW_UPS = 3;
const MAX_LENGTH = 90;

export function splitFollowUps(content: string): { text: string; followUps: string[] } {
  const at = content.lastIndexOf(FOLLOW_UPS_MARKER);
  if (at === -1) {
    // While streaming, a marker that has only partly arrived must not flash on screen.
    let text = content;
    for (let n = FOLLOW_UPS_MARKER.length - 1; n > 0; n--) {
      const head = FOLLOW_UPS_MARKER.slice(0, n);
      if (text.endsWith(head) && (n > 1 || /\n\s*<$/.test(text))) {
        text = text.slice(0, -n);
        break;
      }
    }
    return { text: text.trimEnd(), followUps: [] };
  }
  const followUps: string[] = [];
  for (const part of content.slice(at + FOLLOW_UPS_MARKER.length).split('|')) {
    const question = part.replace(/\s+/g, ' ').trim();
    if (!question || question.length > MAX_LENGTH || followUps.includes(question)) continue;
    followUps.push(question);
    if (followUps.length === MAX_FOLLOW_UPS) break;
  }
  return { text: content.slice(0, at).trimEnd(), followUps };
}
