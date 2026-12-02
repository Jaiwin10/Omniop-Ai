import type { InviteView, WaitlistEntryView } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';

const date = (iso: string) =>
  new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(iso));
const cell = 'border-line border-t px-3 py-3 text-left align-top';
const head = 'px-3 pb-2 text-left font-medium text-muted text-sm';
const action =
  'inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-fg text-sm hover:bg-raised disabled:opacity-50';

export function WaitlistTable(props: {
  entries: WaitlistEntryView[];
  busy: string | null;
  onInvite: (email: string) => void;
}) {
  const t = en.admin.waitlist;
  if (props.entries.length === 0) return <p className="text-muted">{t.empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr>
            <th className={head}>{t.email}</th>
            <th className={head}>{t.note}</th>
            <th className={head}>{t.joined}</th>
            <th className={head}>{t.action}</th>
          </tr>
        </thead>
        <tbody>
          {props.entries.map((entry) => (
            <tr key={entry.id}>
              <td className={`${cell} break-all`}>{entry.email}</td>
              <td className={`${cell} text-muted`}>{entry.note}</td>
              <td className={`${cell} whitespace-nowrap text-muted`}>{date(entry.createdAt)}</td>
              <td className={cell}>
                {entry.invitedAt ? (
                  <span className="text-muted">{t.invited}</span>
                ) : (
                  <button
                    type="button"
                    className={action}
                    disabled={props.busy === entry.email}
                    aria-label={`${t.invite} ${entry.email}`}
                    onClick={() => props.onInvite(entry.email)}
                  >
                    {t.invite}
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

export function InvitesTable(props: {
  invites: InviteView[];
  busy: string | null;
  onRevoke: (id: string) => void;
}) {
  const t = en.admin.invites;
  if (props.invites.length === 0) return <p className="text-muted">{t.empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <thead>
          <tr>
            <th className={head}>{t.email}</th>
            <th className={head}>{t.status}</th>
            <th className={head}>{t.sent}</th>
            <th className={head}>{t.action}</th>
          </tr>
        </thead>
        <tbody>
          {props.invites.map((invite) => (
            <tr key={invite.id}>
              <td className={`${cell} break-all`}>{invite.email}</td>
              <td className={cell}>{t.statuses[invite.status]}</td>
              <td className={`${cell} whitespace-nowrap text-muted`}>{date(invite.createdAt)}</td>
              <td className={cell}>
                {invite.status === 'pending' ? (
                  <button
                    type="button"
                    className={action}
                    disabled={props.busy === invite.id}
                    aria-label={`${t.revoke} ${invite.email}`}
                    onClick={() => props.onRevoke(invite.id)}
                  >
                    {t.revoke}
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
