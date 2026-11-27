import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth-context';
import { api, getWorkspaceId } from '../api';
import { SettingsNav } from './SettingsNav';
import { gettingStartedProgress, gettingStartedSteps } from '../lib/empty';
import { INBOX_NEEDS_YOU_EVENT } from '../lib/inbox-progress';
import { RANGE_COUNT_EVENT } from '../lib/range-count';
import {
  initials,
  pickForwardingAddress,
  planFootLabel,
  roleLabel,
  TEAM_COUNT_EVENT,
  workspaceForSession,
} from '../lib/shell';
import type { EmailAccount } from '../types';

const PHONE_QUERY = '(max-width: 720px)';

const TAB_ICONS = {
  range: 'M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z',
  inbox: 'M4 13l2.5-7h11L20 13v6H4zM4 13h5l1 2h4l1-2h5',
  account: 'M12 12a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM5 20c1.2-3.6 4-5.4 7-5.4s5.8 1.8 7 5.4',
};

type ShellAccount = {
  initials: string;
  firstName: string;
  name: string;
  email: string;
  role: string;
  planLabel: string;
  workspaceName: string;
};

type LoadResult<T> = { ok: true; value: T } | { ok: false };

function phoneLayoutNow() {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches;
  } catch {
    return false;
  }
}

function usePhoneLayout() {
  const [phone, setPhone] = useState(phoneLayoutNow);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(PHONE_QUERY);
    const onChange = () => setPhone(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return phone;
}

async function load<T>(task: () => Promise<T>): Promise<LoadResult<T>> {
  try {
    return { ok: true, value: await task() };
  } catch {
    return { ok: false };
  }
}

function TabIcon({ d }: { d: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function AccountMenu({
  menuRef,
  id,
  account,
  onClose,
  onSignOut,
}: {
  menuRef: RefObject<HTMLDivElement>;
  id: string;
  account: ShellAccount | null;
  onClose: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="acct-menu" id={id} role="menu" ref={menuRef}>
      <div className="acct-menu-meta">
        <div>{account?.name ?? 'Account'}</div>
        {account?.email ? <div className="muted">{account.email}</div> : null}
        {account?.workspaceName ? <div className="muted">{account.workspaceName}</div> : null}
        {account?.role ? <div className="muted">{account.role}</div> : null}
      </div>
      <NavLink to="/settings/profile" role="menuitem" onClick={onClose}>
        Account settings
      </NavLink>
      <NavLink to="/settings/team" role="menuitem" onClick={onClose}>
        Team members
      </NavLink>
      <NavLink to="/settings/subscription" role="menuitem" onClick={onClose}>
        Subscription and invoices
      </NavLink>
      <NavLink to="/settings/email-connections" role="menuitem" onClick={onClose}>
        Forwarding addresses
      </NavLink>
      <button type="button" role="menuitem" className="acct-menu-logout" onClick={onSignOut}>
        Log out
      </button>
    </div>
  );
}

export function AppShell() {
  const { signOut: endSession } = useAuth();
  const { pathname } = useLocation();
  const phone = usePhoneLayout();
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const copiedTimer = useRef<number | null>(null);
  const [account, setAccount] = useState<ShellAccount | null>(null);
  const [forwardingAddress, setForwardingAddress] = useState<string | null>(null);
  const [forwardingKnown, setForwardingKnown] = useState(false);
  const [attention, setAttention] = useState<number | null>(null);
  const [mailReceived, setMailReceived] = useState<number | null>(null);
  const [rangeCount, setRangeCount] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [teamCount, setTeamCount] = useState<number | null>(null);
  const [planName, setPlanName] = useState<string | null>(null);

  const rangeActive = pathname === '/' || pathname.startsWith('/styles/');
  const inboxActive = pathname === '/inbox' || pathname.startsWith('/emails/');
  const settingsMode = pathname.startsWith('/settings');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const meResult = await load(() => api.me());
      if (cancelled) return;
      if (meResult.ok) {
        const workspace = workspaceForSession(meResult.value.workspaces, getWorkspaceId());
        const firstName = meResult.value.user.firstName.trim();
        const lastName = meResult.value.user.lastName.trim();
        const name = [firstName, lastName].filter(Boolean).join(' ') || meResult.value.user.email;
        setAccount({
          initials: initials(firstName, lastName, name),
          firstName: firstName || name,
          name,
          email: meResult.value.user.email,
          role: workspace ? roleLabel(workspace.role) : '',
          planLabel: planFootLabel(workspace?.plan),
          workspaceName: workspace?.name ?? '',
        });
      } else {
        setAccount(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!settingsMode) return;
    let cancelled = false;
    void (async () => {
      const [members, workspace] = await Promise.all([load(() => api.listMembers()), load(() => api.getWorkspace())]);
      if (cancelled) return;
      if (members.ok) setTeamCount(members.value.length);
      if (workspace.ok) setPlanName(roleLabel(workspace.value.plan));
    })();
    function onTeamCount(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail === 'number' && Number.isFinite(detail)) setTeamCount(detail);
    }
    window.addEventListener(TEAM_COUNT_EVENT, onTeamCount);
    return () => {
      cancelled = true;
      window.removeEventListener(TEAM_COUNT_EVENT, onTeamCount);
    };
  }, [settingsMode, pathname]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const accountsResult = await load(() => api.listEmailAccounts());
      if (cancelled) return;
      if (accountsResult.ok) {
        setForwardingAddress(pickForwardingAddress(accountsResult.value as EmailAccount[]));
        setForwardingKnown(true);
      } else {
        setForwardingAddress(null);
        setForwardingKnown(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    let requestId = 0;
    async function refreshRange() {
      const id = ++requestId;
      try {
        const total = await api.countStyles();
        if (!cancelled && id === requestId) setRangeCount(total);
      } catch {
        if (!cancelled) setRangeCount((current) => current);
      }
    }
    function onRangeCount(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== 'number' || !Number.isFinite(detail)) return;
      requestId += 1;
      setRangeCount(detail);
    }
    void refreshRange();
    window.addEventListener(RANGE_COUNT_EVENT, onRangeCount);
    const id = window.setInterval(() => void refreshRange(), 4000);
    return () => {
      cancelled = true;
      window.removeEventListener(RANGE_COUNT_EVENT, onRangeCount);
      window.clearInterval(id);
    };
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    let requestId = 0;
    async function refreshAttention() {
      const id = ++requestId;
      const workspaceId = getWorkspaceId();
      try {
        const progress = await api.inboxProgress();
        if (cancelled || id !== requestId || getWorkspaceId() !== workspaceId) return;
        setAttention(progress.needsYou);
        setMailReceived(progress.received);
      } catch {
        if (!cancelled && id === requestId) setAttention((current) => current);
      }
    }
    function onNeedsYou(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail === 'number' && Number.isFinite(detail)) {
        setAttention(detail);
        return;
      }
      if (!detail || typeof detail !== 'object' || !('count' in detail)) return;
      const update = detail as { count?: unknown; workspaceId?: unknown };
      if (typeof update.count !== 'number' || !Number.isFinite(update.count)) return;
      if (typeof update.workspaceId === 'string' && update.workspaceId !== getWorkspaceId()) return;
      setAttention(update.count);
    }
    void refreshAttention();
    window.addEventListener(INBOX_NEEDS_YOU_EVENT, onNeedsYou);
    const id = window.setInterval(() => void refreshAttention(), 4000);
    return () => {
      cancelled = true;
      window.removeEventListener(INBOX_NEEDS_YOU_EVENT, onNeedsYou);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointer(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[data-account-trigger]')) return;
      setMenuOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  async function copyAddress() {
    if (!forwardingAddress || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(forwardingAddress);
      setCopied(true);
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  function signOut() {
    setMenuOpen(false);
    void endSession();
  }

  function toggleMenu() {
    setMenuOpen((open) => !open);
  }

  const inboxLabel =
    attention === null ? 'Inbox' : attention > 0 ? `Inbox, ${attention} need you` : 'Inbox, 0';
  const started = gettingStartedSteps(mailReceived !== null && mailReceived > 0);

  const forwarding = forwardingKnown && forwardingAddress ? (
    <div className="side-forward">
      <span className="side-kicker">Forward to</span>
      <span className="side-address">{forwardingAddress}</span>
      <button type="button" className="forward-copy" onClick={() => void copyAddress()}>
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  ) : null;

  const menu = menuOpen ? (
    <AccountMenu
      menuRef={menuRef}
      id={menuId}
      account={account}
      onClose={() => setMenuOpen(false)}
      onSignOut={signOut}
    />
  ) : null;

  return (
    <div className={phone ? 'app app-phone' : 'app'}>
      {phone ? (
        <header className="mobile-top">
          <div className="mobile-brand-block">
            <NavLink to="/" className="brand">
              <img className="brand-mark" src="/spindle-mark.svg" alt="" />
              <span className="mark">spindle</span>
            </NavLink>
            {account?.workspaceName ? <div className="mobile-workspace">{account.workspaceName}</div> : null}
            {forwarding}
          </div>
          <button
            type="button"
            className="mobile-acct"
            data-account-trigger
            aria-label="Account menu"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? menuId : undefined}
            onClick={toggleMenu}
          >
            <span className="av" aria-hidden="true">
              {account?.initials ?? ''}
            </span>
          </button>
        </header>
      ) : (
        <aside className="side" aria-label="Sidebar">
          <NavLink to="/" className="brand">
            <img className="brand-mark" src="/spindle-mark.svg" alt="" />
            <span className="mark">spindle</span>
          </NavLink>

          {settingsMode ? (
            <SettingsNav variant="side" teamCount={teamCount} plan={planName} />
          ) : (
            <nav className="side-nav" aria-label="Workspace">
              {account?.workspaceName ? <div className="side-label">{account.workspaceName}</div> : null}
              <NavLink to="/" end className={() => (rangeActive ? 'active' : '')}>
                <span>Range</span>
                {rangeCount !== null ? <span className="count">{rangeCount}</span> : null}
              </NavLink>
              <NavLink to="/suppliers">
                <span>Suppliers</span>
                <span className="count">0</span>
              </NavLink>
              <NavLink to="/inbox" className={() => (inboxActive ? 'active' : '')} aria-label={inboxLabel}>
                <span>Inbox</span>
                {attention !== null ? (
                  <span className="nav-attention">
                    {attention > 0 ? <span className="butter-dot" aria-hidden="true" /> : null}
                    <span className="count">{attention}</span>
                  </span>
                ) : null}
              </NavLink>
            </nav>
          )}

          {!settingsMode && rangeCount === 0 ? (
            <div className="side-start">
              <div className="empty-steps-head">
                <span className="side-kicker">Getting started</span>
                <span>{gettingStartedProgress(started)}</span>
              </div>
              <ul>
                {started.map((step) => (
                  <li key={step.id} className={step.done ? 'done' : undefined}>
                    <span className="start-mark" aria-hidden="true">
                      {step.done ? '✓' : ''}
                    </span>
                    <span>{step.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="side-foot">
            {settingsMode ? (
              <NavLink to="/" className="side-back">
                ← Back to range
              </NavLink>
            ) : (
              <>
                {forwarding}
                <div className="acct">
              <button
                type="button"
                className="acct-open"
                data-account-trigger
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-controls={menuOpen ? menuId : undefined}
                onClick={toggleMenu}
              >
                <span className="av" aria-hidden="true">
                  {account?.initials ?? ''}
                </span>
                <span className="acct-id">
                  <span className="who">{account?.firstName ?? 'Account'}</span>
                  {account ? <span className="role">Settings · {account.planLabel}</span> : null}
                </span>
                <svg
                  className="acct-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d={menuOpen ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
                </svg>
              </button>
              {menu}
            </div>
              </>
            )}
          </div>
        </aside>
      )}

      <main className="main">
        {phone && settingsMode ? <SettingsNav variant="bar" teamCount={teamCount} plan={planName} /> : null}
        <Outlet />
      </main>

      {phone ? (
        <nav className="mobile-tabbar" aria-label="Primary">
          <NavLink to="/" end className={() => (rangeActive ? 'active' : '')}>
            <TabIcon d={TAB_ICONS.range} />
            Range
          </NavLink>
          <NavLink to="/inbox" className={() => (inboxActive ? 'active' : '')} aria-label={inboxLabel}>
            <TabIcon d={TAB_ICONS.inbox} />
            Inbox
            {attention !== null && attention > 0 ? <span className="tab-badge">{attention}</span> : null}
          </NavLink>
          <button
            type="button"
            data-account-trigger
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? menuId : undefined}
            onClick={toggleMenu}
          >
            <TabIcon d={TAB_ICONS.account} />
            Account
          </button>
        </nav>
      ) : null}
      {phone ? menu : null}
    </div>
  );
}
