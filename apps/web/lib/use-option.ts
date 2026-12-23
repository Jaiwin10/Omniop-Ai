import type { BlueprintView } from '@omniop/contracts';
import { useState } from 'react';

type Option = BlueprintView['options'][number];

/** One option chosen for the whole plan page, shared by its sections. */
export type OptionChoice = { id: string; choose: (id: string) => void };

/**
 * The option a section is about: the page's shared choice, or its own when it stands alone. A
 * choice from an older design (the options were designed again) falls back to the first option.
 */
export function useOption(
  view: BlueprintView,
  shared?: OptionChoice,
): { option: Option | undefined; choose: (id: string) => void } {
  const [own, setOwn] = useState('');
  const id = shared ? shared.id : own;
  return {
    option: view.options.find((o) => o.id === id) ?? view.options[0],
    choose: shared ? shared.choose : setOwn,
  };
}
