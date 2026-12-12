import type { BlueprintOption, GraphNode } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';

const COLUMNS: GraphNode['kind'][] = ['app', 'component', 'model', 'provider'];
const COL_W = 200;
const ROW_H = 56;
const BOX_W = 168;
const BOX_H = 40;

const clip = (label: string) => (label.length > 22 ? `${label.slice(0, 21)}…` : label);

/** App → parts → models → who bills, drawn in code, with a text list of every connection. */
export function Diagram({ option }: { option: BlueprintOption }) {
  const t = en.blueprint;
  const { nodes, edges } = option.graph;
  const place = new Map<string, { x: number; y: number }>();
  let rows = 1;
  COLUMNS.forEach((kind, col) => {
    const inColumn = nodes.filter((n) => n.kind === kind);
    rows = Math.max(rows, inColumn.length);
    inColumn.forEach((n, row) => {
      place.set(n.key, { x: col * COL_W + 8, y: row * ROW_H + 8 });
    });
  });
  const label = new Map(nodes.map((n) => [n.key, n.label]));
  const width = COLUMNS.length * COL_W;
  const height = rows * ROW_H + 8;

  return (
    <div>
      {/* Safari otherwise lets the drawing widen the page past this scroll box (KI-89). */}
      <div className="max-w-full overflow-x-auto [contain:inline-size_paint]">
        <svg
          role="img"
          aria-label={t.diagramLabel}
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto min-w-[40rem] max-w-full text-fg"
        >
          {edges.map((e) => {
            const a = place.get(e.from);
            const b = place.get(e.to);
            if (!a || !b) return null;
            return (
              <line
                key={`${e.from}>${e.to}`}
                x1={a.x + BOX_W}
                y1={a.y + BOX_H / 2}
                x2={b.x}
                y2={b.y + BOX_H / 2}
                className="stroke-line-strong"
                strokeWidth={1.5}
              />
            );
          })}
          {nodes.map((n) => {
            const p = place.get(n.key);
            if (!p) return null;
            return (
              <g key={n.key}>
                <rect
                  x={p.x}
                  y={p.y}
                  width={BOX_W}
                  height={BOX_H}
                  rx={10}
                  className={
                    n.kind === 'model'
                      ? 'fill-raised stroke-accent'
                      : 'fill-surface stroke-line-strong'
                  }
                  strokeWidth={1.5}
                />
                <text x={p.x + 12} y={p.y + 25} className="fill-current text-[13px]">
                  {clip(n.label)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <h4 className="mt-3 font-medium text-sm">{t.connections}</h4>
      <ul aria-label={t.connections} className="list-disc pl-5 text-muted text-sm">
        {edges.map((e) => (
          <li key={`${e.from}>${e.to}`}>
            {t.edge[e.kind](label.get(e.from) ?? e.from, label.get(e.to) ?? e.to)}
          </li>
        ))}
      </ul>
    </div>
  );
}
