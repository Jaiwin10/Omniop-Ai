/** What a model in ProofLab's list needs: the catalogue's name and abilities. */
export type LabModel = {
  providerId: string;
  modelKey: string;
  displayName: string;
  inputModalities: string[];
  outputModalities: string[];
};

/**
 * Names of models that do something other than answer text with text: speech, embeddings,
 * live audio, image making, search agents, robotics. Used only when the catalogue does not say
 * what a model writes, and to catch listings that say "text" but are not chat models
 * (embedding models list text output in some sources).
 */
const NOT_CHAT =
  /(embed|tts|transcribe|realtime|audio|speech|whisper|search|deep-research|image|imagen|banana|genie|veo|lyria|moderation|live|translate|robotics|diarize|customtools|computer-use)/i;

/** A dated snapshot ("gpt-5.2-2025-12-11", "claude-haiku-4-5-20251001") and its plain name. */
const DATED = /^(.+?)-(\d{4}-\d{2}-\d{2}|\d{8})$/;

/**
 * The models a person can usefully try in ProofLab: ones that answer text with text. Leaves out
 * speech, embedding, live, image and search models, fine-tuned copies ("ft:…", one customer's
 * private models) and dated snapshots whose plain name is also listed, so the list shows each
 * model once (KI-110: OpenAI alone listed about 85, most of them not chat models).
 */
export function labModels<T extends LabModel>(models: T[]): T[] {
  const keys = new Set(models.map((m) => `${m.providerId}/${m.modelKey}`));
  return models.filter((m) => {
    if (m.modelKey.startsWith('ft:')) return false;
    if (NOT_CHAT.test(m.modelKey)) return false;
    const writes = m.outputModalities;
    if (writes.length > 0 && (!writes.includes('text') || writes.some((w) => w !== 'text'))) {
      return false;
    }
    if (m.inputModalities.length > 0 && !m.inputModalities.includes('text')) return false;
    const dated = DATED.exec(m.modelKey);
    return !(dated && keys.has(`${m.providerId}/${dated[1]}`));
  });
}
