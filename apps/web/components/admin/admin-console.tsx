'use client';

import {
  InviteList,
  type InviteView,
  type WaitlistEntryView,
  WaitlistList,
} from '@omniop/contracts';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { FeedbackInbox } from './feedback-inbox';
import { InviteForm } from './invite-form';
import { PeoplePanel } from './people';
import { SpendPanel } from './spend/spend-panel';
import { SystemPanel } from './system';
import { InvitesTable, WaitlistTable } from './tables';

/** Waitlist and invites for admins; lists refresh after every action. */
export function AdminConsole() {
  const t = en.admin;
  const [entries, setEntries] = useState<WaitlistEntryView[]>([]);
  const [invites, setInvites] = useState<InviteView[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [waitlist, inviteList] = await Promise.all([
      apiRequest('/v1/admin/waitlist', {}, WaitlistList),
      apiRequest('/v1/admin/invites', {}, InviteList),
    ]);
    setFailed(!waitlist.ok || !inviteList.ok);
    if (waitlist.ok) setEntries(waitlist.data.entries);
    if (inviteList.ok) setInvites(inviteList.data.invites);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function invite(email: string) {
    setBusy(email);
    await apiRequest('/v1/admin/invites', { method: 'POST', json: { email } });
    setBusy(null);
    await load();
  }

  async function revoke(id: string) {
    setBusy(id);
    await apiRequest(`/v1/admin/invites/${id}`, { method: 'DELETE' });
    setBusy(null);
    await load();
  }

  return (
    <div>
      {failed ? (
        <p role="alert" className="text-danger-fg text-sm">
          {t.loadFailed}
        </p>
      ) : null}
      <section aria-labelledby="admin-system" className="part">
        <h2 id="admin-system" className="part-title mb-5">
          {en.admin.system.title}
        </h2>
        <SystemPanel />
      </section>
      <section aria-labelledby="admin-feedback" className="part">
        <h2 id="admin-feedback" className="part-title mb-5">
          {en.admin.feedback.title}
        </h2>
        <FeedbackInbox />
      </section>
      <section aria-labelledby="admin-people" className="part">
        <h2 id="admin-people" className="part-title">
          {en.admin.people.title}
        </h2>
        <p className="part-lede mb-5">{en.admin.people.lede}</p>
        <PeoplePanel />
      </section>
      <section aria-labelledby="admin-spend" className="part">
        <h2 id="admin-spend" className="part-title mb-5">
          {t.spend.title}
        </h2>
        <SpendPanel />
      </section>
      <section aria-labelledby="admin-invite" className="part">
        <h2 id="admin-invite" className="part-title mb-5">
          {t.invite.title}
        </h2>
        <InviteForm onInvited={() => void load()} />
      </section>
      <section aria-labelledby="admin-waitlist" className="part">
        <h2 id="admin-waitlist" className="part-title mb-5">
          {t.waitlist.title}
        </h2>
        <WaitlistTable entries={entries} busy={busy} onInvite={(email) => void invite(email)} />
      </section>
      <section aria-labelledby="admin-invites" className="part">
        <h2 id="admin-invites" className="part-title mb-5">
          {t.invites.title}
        </h2>
        <InvitesTable invites={invites} busy={busy} onRevoke={(id) => void revoke(id)} />
      </section>
    </div>
  );
}
