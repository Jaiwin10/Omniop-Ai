'use client';

import { type BlueprintView, ProjectView } from '@omniop/contracts';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { BlueprintSection } from '../blueprint/options';
import { CheckSection } from '../check/section';
import { UnitEconomics } from '../economics/simulator';
import { GettingStarted } from '../feedback/getting-started';
import { BuildHandoff } from '../handoff/handoff';
import { ArrowLeftIcon } from '../icons';
import { MoneyProvider } from '../money-provider';
import { ProofLab } from '../prooflab/section';
import { TwinSection } from '../twin/section';
import { StackWatch } from '../watch/watch';
import { BriefView } from './brief-view';
import { ComponentsList } from './components-list';
import { PlanNav, type PlanSection } from './plan-nav';
import { PlanSummary } from './plan-summary';
import { Questions } from './questions';

type Section = PlanSection & { title: string; lede?: string; body: ReactNode };

/** One project: what Omniop understood, the open questions, and which parts need AI. */
export function ProjectPage({ id }: { id: string }) {
  const t = en.projects;
  const [view, setView] = useState<ProjectView | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blueprint, setBlueprint] = useState<BlueprintView | null>(null);
  // A plan redesigned by ProofLab, handed to the options section to show in place.
  const [redesigned, setRedesigned] = useState<BlueprintView | null>(null);
  const [optionId, setOptionId] = useState('');
  // Whether a plan exists already is known: until then a confirmed project stays hidden, so the
  // page does not jump when the plan arrives above everything else.
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => setReady(true), []);
  // A section to take the reader to as soon as it is on the page (the summary appears a moment
  // after the first design). Its heading takes focus, so a screen reader reads on from there.
  const [goTo, setGoTo] = useState<string | null>(null);
  const showAnswer = useCallback(() => setGoTo('project-summary'), []);

  useEffect(() => {
    const section = goTo ? document.getElementById(goTo) : null;
    if (!section) return;
    section.scrollIntoView?.();
    document.getElementById(`${goTo}-title`)?.focus({ preventScroll: true });
    setGoTo(null);
  });

  useEffect(() => {
    void apiRequest(`/v1/projects/${id}`, {}, ProjectView).then((result) => {
      if (result.ok) setView(result.data);
      else setMissing(true);
    });
  }, [id]);

  if (missing) return <p className="text-muted">{en.chat.notFound}</p>;
  if (!view) return null;

  async function confirm() {
    setBusy(true);
    const result = await apiRequest(
      `/v1/projects/${id}/confirm`,
      { method: 'POST', json: {} },
      ProjectView,
    );
    setBusy(false);
    if (!result.ok) return;
    setReady(true);
    setView(result.data);
    setGoTo('project-blueprint');
  }

  const n = en.planNav;
  const confirmed = view.project.status === 'confirmed';
  const choice = { id: optionId, choose: setOptionId };
  const sections: Section[] = [
    ...(blueprint
      ? [
          {
            id: 'project-summary',
            label: n.summary,
            title: en.planSummary.title,
            body: (
              <PlanSummary
                view={blueprint}
                components={view.components}
                openQuestions={view.questions.length}
                choice={choice}
              />
            ),
          },
        ]
      : []),
    {
      id: 'project-blueprint',
      label: n.blueprint,
      title: en.blueprint.title,
      lede: en.blueprint.lede,
      body: (
        <BlueprintSection
          projectId={view.project.id}
          confirmed={confirmed}
          onView={setBlueprint}
          onReady={markReady}
          onDesigned={showAnswer}
          latest={redesigned}
          choice={choice}
        />
      ),
    },
    ...(blueprint
      ? [
          {
            id: 'project-economics',
            label: n.economics,
            title: en.economics.title,
            lede: en.economics.lede,
            body: <UnitEconomics projectId={view.project.id} view={blueprint} choice={choice} />,
          },
          {
            id: 'project-twin',
            label: n.twin,
            title: en.twin.title,
            lede: en.twin.lede,
            body: <TwinSection projectId={view.project.id} view={blueprint} choice={choice} />,
          },
          {
            id: 'project-prooflab',
            label: n.prooflab,
            title: en.prooflab.title,
            lede: en.prooflab.lede,
            body: (
              <ProofLab projectId={view.project.id} view={blueprint} onPlanChange={setRedesigned} />
            ),
          },
          {
            id: 'project-watch',
            label: n.watch,
            title: en.watch.title,
            lede: en.watch.lede,
            body: <StackWatch projectId={view.project.id} view={blueprint} choice={choice} />,
          },
          {
            id: 'project-handoff',
            label: n.handoff,
            title: en.handoff.title,
            lede: en.handoff.lede,
            body: <BuildHandoff projectId={view.project.id} view={blueprint} choice={choice} />,
          },
          {
            id: 'project-check',
            label: n.check,
            title: en.check.title,
            lede: en.check.planLede,
            body: (
              <CheckSection
                projectId={view.project.id}
                title={view.project.title}
                view={blueprint}
                choice={choice}
              />
            ),
          },
        ]
      : []),
  ];
  const requirements: Section[] = [
    {
      id: 'project-understood',
      label: n.understood,
      title: t.understood,
      lede: t.understoodLede,
      body: <BriefView key={view.project.version} view={view} onSaved={setView} />,
    },
    ...(view.questions.length > 0
      ? [
          {
            id: 'project-questions',
            label: n.questions,
            title: t.questionsTitle,
            lede: t.questionsLede,
            body: (
              <Questions
                key={view.project.version}
                projectId={view.project.id}
                questions={view.questions}
                onSaved={setView}
              />
            ),
          },
        ]
      : []),
    {
      id: 'project-components',
      label: n.components,
      title: t.componentsTitle,
      lede: t.componentsLede,
      body: <ComponentsList components={view.components} />,
    },
  ];
  // Until they are confirmed, the requirements are the work; afterwards the plan comes first.
  const page = confirmed ? [...sections, ...requirements] : [...requirements, ...sections];

  const budget = view.brief.budget?.value.currency;
  return (
    <MoneyProvider budget={budget}>
      <header className="mb-8 max-w-3xl lg:ml-56">
        <a href="/projects" className="btn btn-quiet -ml-3">
          <ArrowLeftIcon />
          {t.title}
        </a>
        <h1 className="page-title">{view.project.title}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-4">
          <p className="text-muted text-sm">
            {t.statuses[view.project.status]} · v{view.project.version}
          </p>
          {view.project.conversationId ? (
            <a
              href={`/chat/${view.project.conversationId}`}
              className="link inline-flex min-h-11 items-center text-sm"
            >
              {t.discuss}
            </a>
          ) : null}
        </div>
      </header>
      <div
        className={`lg:grid lg:grid-cols-[12rem_minmax(0,48rem)] lg:gap-8 ${confirmed && !ready ? 'invisible' : ''}`}
      >
        <PlanNav sections={page} />
        <div className="min-w-0">
          {page.map((s) => (
            <section
              key={s.id}
              id={s.id}
              aria-labelledby={`${s.id}-title`}
              className="part scroll-mt-16 first:border-t-0 lg:scroll-mt-0 lg:first:pt-0"
            >
              <h2 id={`${s.id}-title`} tabIndex={-1} className="part-title focus:outline-none">
                {s.title}
              </h2>
              {s.lede ? <p className="part-lede">{s.lede}</p> : null}
              <div className="mt-6">{s.body}</div>
            </section>
          ))}
          {confirmed ? (
            <p role="status" className="part text-muted text-sm">
              {t.confirmed}
            </p>
          ) : (
            <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-line-strong bg-raised px-5 py-4 shadow-[var(--o-shadow-pop)]">
              <p className="min-w-0 flex-1 basis-64 text-sm">{t.confirmHint}</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void confirm()}
                className="btn btn-primary"
              >
                {t.confirm}
              </button>
            </div>
          )}
        </div>
      </div>
    </MoneyProvider>
  );
}

/** The project list with a form to describe a new one. */
export function ProjectsHome() {
  const t = en.projects;
  const [projects, setProjects] = useState<{ id: string; title: string; status: string }[] | null>(
    null,
  );
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void apiRequest<{ projects: { id: string; title: string; status: string }[] }>(
      '/v1/projects',
    ).then((result) => setProjects(result.ok ? result.data.projects : []));
  }, []);

  async function analyse() {
    if (!description.trim()) return;
    setBusy(true);
    setStatus(t.analysing);
    const result = await apiRequest<{ project: { id: string } }>('/v1/projects', {
      method: 'POST',
      json: { description: description.trim() },
    });
    setBusy(false);
    if (!result.ok) {
      setStatus(
        result.code === 'quota_reached'
          ? (serverMessage(result) ?? '')
          : (t.errors[result.code] ?? t.errors.generic ?? ''),
      );
      return;
    }
    window.location.assign(`/projects/${result.data.project.id}`);
  }

  return (
    <div className="space-y-14">
      {projects && projects.length === 0 ? <GettingStarted /> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void analyse();
        }}
      >
        <h2 className="part-title mb-5">{t.newTitle}</h2>
        <label htmlFor="project-description" className="field-label">
          {t.descriptionLabel}
        </label>
        <textarea
          id="project-description"
          rows={5}
          maxLength={20000}
          value={description}
          aria-describedby="project-description-help"
          onChange={(event) => setDescription(event.target.value)}
          className="field"
        />
        <p id="project-description-help" className="mt-2 max-w-[52ch] text-muted text-sm">
          {t.descriptionHelp}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy || !description.trim()} className="btn btn-primary">
            {t.analyse}
          </button>
          <p role="status" className="text-muted text-sm">
            {status}
          </p>
        </div>
      </form>
      <section aria-labelledby="projects-list">
        <h2 id="projects-list" className="part-title mb-4">
          {t.listTitle}
        </h2>
        {projects && projects.length === 0 ? <p className="text-muted">{t.none}</p> : null}
        <ul className="border-line border-b">
          {(projects ?? []).map((p) => (
            <li key={p.id}>
              <a
                href={`/projects/${p.id}`}
                className="group/p flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-0.5 border-line border-t py-3"
              >
                <span className="min-w-0 font-medium underline-offset-4 group-hover/p:underline">
                  {p.title}
                </span>
                <span className="text-muted text-sm">{t.statuses[p.status]}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
