import { TwinGuards } from '@omniop/contracts';
import { z } from 'zod';

/** What was approved, reduced to what code can be held against. */
export type PlanModel = {
  part: string;
  providerId: string;
  modelKey: string;
  displayName: string;
  inputPerM: string;
  outputPerM: string;
  tokensIn: number;
  tokensOut: number;
};
export type Plan = { title: string; models: PlanModel[]; guards: TwinGuards };

const Option = z.object({
  choices: z.array(
    z.object({
      componentName: z.string(),
      model: z
        .object({
          providerId: z.string(),
          modelKey: z.string(),
          displayName: z.string(),
          inputPerM: z.string(),
          outputPerM: z.string(),
        })
        .nullable(),
      tokensInPerCall: z.number().nullish(),
      tokensOutPerCall: z.number().nullish(),
    }),
  ),
});

/** The parts of `omniop-decision.json` the check needs; packages of any version have them. */
const Decision = z.object({
  project: z.object({ title: z.string() }),
  design: z.object({ option: Option }),
  stress: z.object({ inputs: z.object({ guards: TwinGuards }) }).nullish(),
});

export function planOf(
  title: string,
  option: z.input<typeof Option>,
  guards: TwinGuards = {},
): Plan {
  return {
    title,
    guards,
    models: option.choices.flatMap((c) =>
      c.model
        ? [
            {
              part: c.componentName,
              providerId: c.model.providerId,
              modelKey: c.model.modelKey,
              displayName: c.model.displayName,
              inputPerM: c.model.inputPerM,
              outputPerM: c.model.outputPerM,
              tokensIn: c.tokensInPerCall ?? 0,
              tokensOut: c.tokensOutPerCall ?? 0,
            },
          ]
        : [],
    ),
  };
}

/** Reads `omniop-decision.json`; null when it is something else. */
export function readPlan(text: string): Plan | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const decision = Decision.safeParse(data);
  if (!decision.success) return null;
  const { project, design, stress } = decision.data;
  return planOf(project.title, design.option, stress?.inputs.guards ?? {});
}
