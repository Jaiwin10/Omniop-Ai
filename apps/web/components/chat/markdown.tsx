import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';

/**
 * The languages replies are highlighted in (KI-36), with their usual aliases (ts, js, py, sh,
 * html, yml). Only a block that names one is highlighted: guessing the language is skipped, so a
 * block without a name stays plain and nothing is mislabelled.
 */
const LANGUAGES = {
  bash,
  css,
  diff,
  go,
  java,
  javascript,
  json,
  python,
  rust,
  sql,
  typescript,
  xml,
  yaml,
};
const highlight: [typeof rehypeHighlight, Parameters<typeof rehypeHighlight>[0]] = [
  rehypeHighlight,
  { languages: LANGUAGES, detect: false },
];

const SAFE_URL = /^(https?:|mailto:)/i;
/** A project's own plan page, or the home page to start a new plan: the only places inside Omniop a reply may link to (KI-101, KI-103). */
const PLAN_PAGE = /^(\/|\/projects\/[0-9a-f-]{36})$/i;

/** Only web and email links and plan pages survive; anything else (javascript:, data:) is dropped. */
const urlTransform = (url: string) =>
  SAFE_URL.test(url.trim()) || PLAN_PAGE.test(url.trim()) ? url : '';

const components: Components = {
  a: ({ href, children }) =>
    href && PLAN_PAGE.test(href) ? (
      <a href={href} className="underline underline-offset-4">
        {children}
      </a>
    ) : href ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4"
      >
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-line border-b px-3 py-2 text-left font-medium">{children}</th>
  ),
  td: ({ children }) => <td className="border-line border-b px-3 py-2 align-top">{children}</td>,
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto rounded-xl border border-line bg-raised p-4 font-mono text-sm">
      {children}
    </pre>
  ),
  code: ({ children, className }) =>
    className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.9em]">{children}</code>
    ),
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-6">{children}</ol>,
  p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
};

/**
 * A model's reply as Markdown with GitHub tables. Replies are untrusted: raw HTML is skipped and
 * only http(s) and mailto links are kept.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[highlight]}
      skipHtml
      urlTransform={urlTransform}
      components={components}
    >
      {text}
    </ReactMarkdown>
  );
}
