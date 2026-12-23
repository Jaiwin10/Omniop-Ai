'use client';

import { type BlueprintView, TwinView } from '@omniop/contracts';
import { useMemo } from 'react';
import { apiRequest } from '../../lib/api';
import { type OptionChoice, useOption } from '../../lib/use-option';
import { CodeCheck } from './code-check';

/** The code check of a project: held against the chosen option and the saved limits. */
export function CheckSection({
  projectId,
  title,
  view,
  choice,
}: {
  projectId: string;
  title: string;
  view: BlueprintView;
  choice?: OptionChoice;
}) {
  const { option } = useOption(view, choice);
  const against = useMemo(
    () =>
      option
        ? {
            title: `${title}: ${option.title}`,
            option,
            guards: async () => {
              const twin = await apiRequest(`/v1/projects/${projectId}/twin`, {}, TwinView);
              // Limits nobody chose are not part of the plan.
              return twin.ok && twin.data.saved ? twin.data.inputs.guards : {};
            },
          }
        : null,
    [option, title, projectId],
  );
  return <CodeCheck against={against} />;
}
