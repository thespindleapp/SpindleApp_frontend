import { describe, expect, it } from 'vitest';
import type { ConfirmationRow, EmailAccount } from '../types';
import type { InboxEmail } from './inbox';
import { needsAttentionCount, pickForwardingAddress, planFootLabel, workspaceForSession } from './shell';

function account(overrides: Partial<EmailAccount> = {}): EmailAccount {
  return {
    id: 'acc-1',
    workspaceId: 'ws-1',
    userId: 'user-1',
    provider: 'FORWARD',
    emailAddress: 'inbox@mill.example',
    displayName: null,
    status: 'CONNECTED',
    watchScope: {},
    lastSyncAt: null,
    lastError: null,
    createdAt: '2026-10-22T12:00:00.000Z',
    updatedAt: '2026-10-22T12:00:00.000Z',
    ...overrides,
  };
}

function confirmation(overrides: Partial<ConfirmationRow> = {}): ConfirmationRow {
  return {
    id: 'c1',
    field: 'quantity',
    styleId: 'style-1',
    emailId: 'email-1',
    status: 'PENDING',
    proposedValue: 600,
    confirmedValue: null,
    alternatives: null,
    evidence: null,
    source: 'PARSER',
    isCurrent: true,
    confirmedById: null,
    resolvedAt: null,
    ...overrides,
  };
}

function email(overrides: Partial<InboxEmail> = {}): InboxEmail {
  return {
    id: 'email-1',
    subject: 'Re: HS-5512',
    fromAddress: 'iris@hollis.example',
    fromName: 'Iris',
    receivedAt: '2026-10-22T12:00:00.000Z',
    status: 'RECEIVED',
    style: null,
    ...overrides,
  };
}

describe('planFootLabel', () => {
  it('names the launch plan and the later plans', () => {
    expect(planFootLabel(undefined)).toBe('Founding plan');
    expect(planFootLabel('STUDIO')).toBe('Founding plan');
    expect(planFootLabel('BRAND')).toBe('Brand plan');
    expect(planFootLabel('HOUSE')).toBe('House plan');
    expect(planFootLabel('ATELIER')).toBe('Atelier plan');
  });
});

describe('pickForwardingAddress', () => {
  it('returns a registered forwarding address and does not invent one', () => {
    expect(pickForwardingAddress([])).toBeNull();
    expect(
      pickForwardingAddress([
        account({ provider: 'GMAIL', emailAddress: 'team@gmail.com' }),
        account({ status: 'DISCONNECTED', emailAddress: 'old@mill.example' }),
        account({ status: 'PENDING', emailAddress: 'pending@mill.example' }),
        account({ status: 'CONNECTED', emailAddress: 'live@mill.example' }),
      ]),
    ).toBe('live@mill.example');
    expect(pickForwardingAddress([account({ status: 'PENDING', emailAddress: 'pending@mill.example' })])).toBe(
      'pending@mill.example',
    );
    expect(pickForwardingAddress([account({ emailAddress: '  ' })])).toBeNull();
  });

  it('prefers thespindleapp.com and falls back to the old inbound host', () => {
    expect(
      pickForwardingAddress([
        account({
          id: 'old',
          status: 'CONNECTED',
          emailAddress: 'hollisandrow@in.spindle.app',
          lastSyncAt: '2026-11-20T08:00:00.000Z',
        }),
        account({
          id: 'new',
          status: 'PENDING',
          emailAddress: 'john@thespindleapp.com',
          lastSyncAt: null,
        }),
      ]),
    ).toBe('john@thespindleapp.com');
    expect(
      pickForwardingAddress([
        account({ status: 'CONNECTED', emailAddress: 'hollisandrow@in.spindle.app' }),
      ]),
    ).toBe('hollisandrow@in.spindle.app');
  });

  it('shows the address that receives mail, not a personal address registered beside it', () => {
    expect(
      pickForwardingAddress([
        account({
          id: 'gmail',
          status: 'CONNECTED',
          emailAddress: 'snehangshu.work@gmail.com',
          lastSyncAt: null,
          createdAt: '2026-10-22T14:28:26.864Z',
        }),
        account({
          id: 'inbound',
          status: 'CONNECTED',
          emailAddress: 'hello@reluebelu.resend.app',
          displayName: 'Resend inbound',
          lastSyncAt: '2026-11-16T08:15:48.668Z',
          createdAt: '2026-09-27T21:37:30.627Z',
        }),
      ]),
    ).toBe('hello@reluebelu.resend.app');
  });
});

describe('workspaceForSession', () => {
  it('prefers the session workspace over the first listed workspace', () => {
    const workspaces = [
      { id: 'ws-other', name: 'Other', slug: 'other', role: 'MEMBER' },
      { id: 'ws-1', name: 'Hollis & Row', slug: 'hollis', role: 'OWNER' },
    ];
    expect(workspaceForSession(workspaces, 'ws-1')?.name).toBe('Hollis & Row');
    expect(workspaceForSession(workspaces, null)?.name).toBe('Other');
  });
});

describe('needsAttentionCount', () => {
  it('counts inbox exceptions and ignores confirmations that have no email in the inbox', () => {
    expect(needsAttentionCount([], [])).toBe(0);
    expect(
      needsAttentionCount([], [confirmation({ field: 'quantity', status: 'PENDING' }), confirmation({ id: 'c2', field: 'costFob', status: 'NEEDS_REVIEW' })]),
    ).toBe(0);
    expect(
      needsAttentionCount([email({ status: 'NEEDS_CONFIRMATION' })], [confirmation({ field: 'styleNumber', styleId: null, status: 'PENDING' })]),
    ).toBe(1);
    expect(
      needsAttentionCount(
        [email({ status: 'PARSED', style: { id: 'style-1', styleNumber: 'HS-5512', name: 'Sun', listedAt: '2026-10-01' } })],
        [
          confirmation({ field: 'quantity', status: 'PENDING' }),
          confirmation({ id: 'c2', field: 'costFob', status: 'NEEDS_REVIEW' }),
          confirmation({ id: 'c3', field: 'name', status: 'PROPOSED' }),
          confirmation({ id: 'c4', field: 'delivery', status: 'CONFIRMED' }),
          confirmation({ id: 'c5', field: 'stage', status: 'PENDING', isCurrent: false }),
        ],
      ),
    ).toBe(1);
  });
});
