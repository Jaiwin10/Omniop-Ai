'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { formatUsd } from '../../lib/money';

type Person = {
  id: string;
  email: string;
  joinedAt: string;
  lastActiveAt: string | null;
  projects: number;
  aiUsdThisMonth: string;
  suspended: boolean;
  isAdmin: boolean;
  plan: string | null;
};
const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/** Everyone with an account, with suspend and restore for non-admins. */
export function PeoplePanel() {
  const t = en.admin.people;
  const [people, setPeople] = useState<Person[]>([]);

  useEffect(() => {
    void apiRequest<{ people: Person[] }>('/v1/admin/people').then(
      (r) => r.ok && setPeople(r.data.people),
    );
  }, []);

  async function act(p: Person, action: 'suspend' | 'restore') {
    if (action === 'suspend' && !window.confirm(t.confirm(p.email))) return;
    const result = await apiRequest(`/v1/admin/people/${p.id}/${action}`, {
      method: 'POST',
      json: {},
    });
    if (result.ok)
      setPeople((list) =>
        list.map((x) => (x.id === p.id ? { ...x, suspended: action === 'suspend' } : x)),
      );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <thead>
          <tr className="border-line border-b text-left">
            {[t.email, t.plan, t.joined, t.lastActive, t.projects, t.spend, t.status, ''].map(
              (h) => (
                <th key={h || 'action'} scope="col" className="py-2 pr-3 font-medium">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id} className="border-line border-b align-middle">
              <td className="py-2 pr-3 break-all">{p.email}</td>
              <td className="py-2 pr-3">{p.plan ?? '—'}</td>
              <td className="py-2 pr-3 whitespace-nowrap">{day.format(new Date(p.joinedAt))}</td>
              <td className="py-2 pr-3 whitespace-nowrap">
                {p.lastActiveAt ? day.format(new Date(p.lastActiveAt)) : t.never}
              </td>
              <td className="py-2 pr-3">{p.projects}</td>
              <td className="py-2 pr-3 whitespace-nowrap">{formatUsd(p.aiUsdThisMonth)}</td>
              <td className="py-2 pr-3">
                {p.isAdmin ? t.admin : p.suspended ? t.suspended : t.active}
              </td>
              <td className="py-2">
                {p.isAdmin ? null : (
                  <button
                    type="button"
                    onClick={() => void act(p, p.suspended ? 'restore' : 'suspend')}
                    className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 hover:bg-raised"
                  >
                    {p.suspended ? t.restore(p.email) : t.suspend(p.email)}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
