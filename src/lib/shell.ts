import { groupMail } from './inbox-view';
import type { InboxEmail } from './inbox';
import type { ConfirmationRow, EmailAccount, Workspace } from '../types';

export const TEAM_COUNT_EVENT = 'spindle:team-count';

export function publishTeamCount(count: number) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<number>(TEAM_COUNT_EVENT, { detail: count }));
}

/** The line under the first name. The launch plan is the founding plan. */
export function planFootLabel(plan: string | null | undefined): string {
  switch ((plan ?? 'STUDIO').toUpperCase()) {
    case 'BRAND':
      return 'Brand plan';
    case 'HOUSE':
      return 'House plan';
    case 'ATELIER':
      return 'Atelier plan';
    default:
      return 'Founding plan';
  }
}

export function roleLabel(role: string) {
  const known: Record<string, string> = {
    OWNER: 'Owner',
    ADMIN: 'Admin',
    MEMBER: 'Member',
  };
  return (
    known[role] ??
    role
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ')
  );
}

export function initials(firstName: string, lastName: string, fallback: string) {
  const pair = `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
  if (pair.trim()) {
    return pair;
  }
  return fallback.trim().charAt(0).toUpperCase() || '';
}

export function workspaceForSession(workspaces: Workspace[], workspaceId: string | null) {
  if (workspaceId) {
    const matched = workspaces.find((item) => item.id === workspaceId);
    if (matched) {
      return matched;
    }
  }
  return workspaces[0] ?? null;
}

function receivedAt(account: EmailAccount) {
  if (!account.lastSyncAt) return 0;
  const time = new Date(account.lastSyncAt).getTime();
  return Number.isFinite(time) ? time : 0;
}

const INBOUND_HOST = 'thespindleapp.com';
const LEGACY_INBOUND_HOST = 'in.spindle.app';

function addressHost(emailAddress: string): string {
  return emailAddress.trim().toLowerCase().split('@')[1] ?? '';
}

function preferMailbox(accounts: EmailAccount[]): EmailAccount | undefined {
  const received = accounts
    .filter((account) => receivedAt(account) > 0)
    .sort((left, right) => receivedAt(right) - receivedAt(left));
  return (
    received[0] ??
    accounts.find((account) => account.status === 'CONNECTED') ??
    accounts.find((account) => account.status === 'PENDING') ??
    accounts[0]
  );
}

/**
 * The inbound address mail is delivered to. The workspace address on thespindleapp.com
 * is shown first. An older in.spindle.app address is used only until that exists.
 * A personal address registered beside it is not that mailbox.
 */
export function pickForwardingAddress(accounts: EmailAccount[]): string | null {
  const forwards = accounts.filter(
    (account) =>
      account.provider === 'FORWARD' &&
      account.emailAddress.trim() &&
      account.status !== 'DISCONNECTED',
  );
  const preferred =
    preferMailbox(forwards.filter((account) => addressHost(account.emailAddress) === INBOUND_HOST)) ??
    preferMailbox(forwards.filter((account) => addressHost(account.emailAddress) === LEGACY_INBOUND_HOST)) ??
    preferMailbox(forwards);
  return preferred?.emailAddress.trim() || null;
}

/**
 * Local exception rows among emails already loaded.
 * The badge, the Needs you tab, and the progress strip do not use this.
 * They read `needsYou` from inbox progress.
 */
export function needsAttentionCount(emails: InboxEmail[], confirmations: ConfirmationRow[]): number {
  return groupMail(emails, confirmations).filter((thread) => thread.exceptions.length > 0).length;
}
