import type { LegalDocument } from '../lib/legal';

/** A plain, readable legal page. `contact` is the public contact address, when one is set. */
export function LegalPage({ doc, contact }: { doc: LegalDocument; contact?: string }) {
  return (
    <article className="page max-w-[47rem]" aria-labelledby="legal-title">
      <h1 id="legal-title" className="page-title">
        {doc.title}
      </h1>
      <p className="mt-2 text-muted text-sm">Last updated {doc.updated}</p>
      <p className="mt-8 text-lg leading-relaxed">{doc.intro}</p>
      {doc.sections.map((section) => (
        <section key={section.heading} className="mt-10">
          <h2 className="font-medium text-xl">{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-3 text-muted leading-relaxed">
              {paragraph}
            </p>
          ))}
          {section.list ? (
            <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
              {section.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
      <p className="mt-10 text-muted">
        Contact:{' '}
        {contact ? (
          <a href={`mailto:${contact}`} className="link text-fg">
            {contact}
          </a>
        ) : (
          'the Feedback button, once signed in'
        )}
      </p>
    </article>
  );
}
