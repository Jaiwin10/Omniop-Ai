'use client';

import { type BlueprintView, ProjectView } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { BlueprintSection } from '../blueprint/options';
import { UnitEconomics } from '../economics/simulator';
import { GettingStarted } from '../feedback/getting-started';
import { BuildHandoff } from '../handoff/handoff';
import { ProofLab } from '../prooflab/section';
import { StackWatch } from '../watch/watch';
import { BriefView } from './brief-view';
import { ComponentsList } from './components-list';
import { Questions } from './questions';

const card = 'rounded-2xl border border-line bg-surface p-5 sm:p-6';

/** One project: what Omniop understood, the open questions, and which parts need AI. */
export function ProjectPage({ id }: { id: string }) {
  const t = en.projects;
  const [view, setView] = useState<ProjectView | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blueprint, setBlueprint] = useState<BlueprintView | null>(null);
  // A plan redesigned by ProofLab, handed to the options section to show in place.
  const [redesigned, setRedesigned] = useState<BlueprintView | null>(null);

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
    if (result.ok) setView(result.data);
  }

  return (
    <div className="space-y-6">
      <div>
        <a
          href="/projects"
          className="inline-flex min-h-11 items-center text-muted text-sm hover:underline"
        >
          ← {t.title}
        </a>
        <h1 className="font-medium text-3xl tracking-[-0.03em]">{view.project.title}</h1>
        <p className="mt-1 text-muted text-sm">
          {t.statuses[view.project.status]} · v{view.project.version}
        </p>
      </div>
      <section aria-labelledby="project-understood" className={card}>
        <h2 id="project-understood" className="font-medium text-lg">
          {t.understood}
        </h2>
        <p className="mb-4 text-muted text-sm">{t.understoodLede}</p>
        <BriefView key={view.project.version} view={view} onSaved={setView} />
      </section>
      {view.questions.length > 0 ? (
        <section aria-labelledby="project-questions" className={card}>
          <h2 id="project-questions" className="font-medium text-lg">
            {t.questionsTitle}
          </h2>
          <p className="mb-4 text-muted text-sm">{t.questionsLede}</p>
          <Questions
            key={view.project.version}
            projectId={view.project.id}
            questions={view.questions}
            onSaved={setView}
          />
        </section>
      ) : null}
      <section aria-labelledby="project-components" className={card}>
        <h2 id="project-components" className="font-medium text-lg">
          {t.componentsTitle}
        </h2>
        <p className="mb-4 text-muted text-sm">{t.componentsLede}</p>
        <ComponentsList components={view.components} />
      </section>
      <section aria-labelledby="project-blueprint" className={card}>
        <h2 id="project-blueprint" className="font-medium text-lg">
          {en.blueprint.title}
        </h2>
        <p className="mb-4 text-muted text-sm">{en.blueprint.lede}</p>
        <BlueprintSection
          projectId={view.project.id}
          confirmed={view.project.status === 'confirmed'}
          onView={setBlueprint}
          latest={redesigned}
        />
      </section>
      {blueprint ? (
        <section aria-labelledby="project-watch" className={card}>
          <h2 id="project-watch" className="font-medium text-lg">
            {en.watch.title}
          </h2>
          <p className="mb-4 text-muted text-sm">{en.watch.lede}</p>
          <StackWatch projectId={view.project.id} view={blueprint} />
        </section>
      ) : null}
      {blueprint ? (
        <section aria-labelledby="project-economics" className={card}>
          <h2 id="project-economics" className="font-medium text-lg">
            {en.economics.title}
          </h2>
          <p className="mb-4 text-muted text-sm">{en.economics.lede}</p>
          <UnitEconomics projectId={view.project.id} view={blueprint} />
        </section>
      ) : null}
      {blueprint ? (
        <section aria-labelledby="project-prooflab" className={card}>
          <h2 id="project-prooflab" className="font-medium text-lg">
            {en.prooflab.title}
          </h2>
          <p className="mb-4 text-muted text-sm">{en.prooflab.lede}</p>
          <ProofLab projectId={view.project.id} view={blueprint} onPlanChange={setRedesigned} />
        </section>
      ) : null}
      {blueprint ? (
        <section aria-labelledby="project-handoff" className={card}>
          <h2 id="project-handoff" className="font-medium text-lg">
            {en.handoff.title}
          </h2>
          <p className="mb-4 text-muted text-sm">{en.handoff.lede}</p>
          <BuildHandoff projectId={view.project.id} view={blueprint} />
        </section>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        {view.project.status === 'confirmed' ? (
          <p role="status" className="text-sm">
            {t.confirmed}
          </p>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
          >
            {t.confirm}
          </button>
        )}
        {view.project.conversationId ? (
          <a
            href={`/chat/${view.project.conversationId}`}
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised"
          >
            {t.discuss}
          </a>
        ) : null}
      </div>
    </div>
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
    <div className="space-y-8">
      {projects && projects.length === 0 ? <GettingStarted /> : null}
      <form
        className="space-y-3 rounded-2xl border border-line bg-surface p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void analyse();
        }}
      >
        <h2 className="font-medium text-lg">{t.newTitle}</h2>
        <label htmlFor="project-description" className="block font-medium text-sm">
          {t.descriptionLabel}
        </label>
        <textarea
          id="project-description"
          rows={5}
          maxLength={20000}
          value={description}
          aria-describedby="project-description-help"
          onChange={(event) => setDescription(event.target.value)}
          className="block w-full rounded-xl border border-line-strong bg-surface px-4 py-3 text-fg focus-visible:border-focus"
        />
        <p id="project-description-help" className="text-muted text-sm">
          {t.descriptionHelp}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy || !description.trim()}
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60"
          >
            {t.analyse}
          </button>
          <p role="status" className="text-muted text-sm">
            {status}
          </p>
        </div>
      </form>
      <section aria-labelledby="projects-list">
        <h2 id="projects-list" className="mb-3 font-medium text-lg">
          {t.title}
        </h2>
        {projects && projects.length === 0 ? <p className="text-muted">{t.none}</p> : null}
        <ul className="space-y-2">
          {(projects ?? []).map((p) => (
            <li key={p.id}>
              <a
                href={`/projects/${p.id}`}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line px-4 py-2 hover:bg-raised"
              >
                <span className="font-medium">{p.title}</span>
                <span className="text-muted text-sm">{t.statuses[p.status]}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
