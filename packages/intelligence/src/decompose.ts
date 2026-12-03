import type { CapabilityId, Component, ProjectBrief } from '@omniop/contracts';
import { CAPABILITIES } from './capabilities';

/** Brief facts that change a component's reasoning (never its facts about prices or models). */
function refine(id: CapabilityId, brief: ProjectBrief, reason: string): string {
  const languages = brief.languages?.value.length ?? 1;
  if ((id === 'classification' || id === 'extraction') && languages > 1) {
    return `${reason} With ${languages} languages, rules get hard to maintain, which favours a model.`;
  }
  if (id === 'semantic_search' && brief.capabilities.some((c) => c.id === 'chat_assistant')) {
    return `${reason} An assistant answering from your own documents usually needs it.`;
  }
  return reason;
}

/** The project's components, one per capability, each with a reasoned "Do I even need AI?" verdict. */
export function decompose(brief: ProjectBrief): Component[] {
  const seen = new Set<CapabilityId>();
  const components: Component[] = [];
  for (const { id } of brief.capabilities) {
    if (seen.has(id)) continue;
    seen.add(id);
    const rule = CAPABILITIES[id];
    components.push({
      id,
      capability: id,
      name: rule.name,
      purpose: rule.description,
      verdict: rule.verdict,
      reason: refine(id, brief, rule.reason),
      nonAiOption: rule.nonAiOption,
      aiOption: rule.aiOption,
      costDrivers: rule.costDrivers,
      risks: rule.risks,
    });
  }
  return components;
}
