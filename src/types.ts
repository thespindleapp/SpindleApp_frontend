export type FieldDisplayStatus =
  | 'CONFIRMED'
  | 'PROPOSED'
  | 'UNCONFIRMED'
  | 'REJECTED'
  | 'NOT_STATED'
  | 'NEEDS_REVIEW';

export interface StyleFieldView {
  field: string;
  confirmationId: string | null;
  emailId: string | null;
  sourceSubject: string | null;
  proposedValue: unknown;
  confirmedValue: unknown;
  displayValue: unknown;
  confirmationStatus: FieldDisplayStatus;
  evidence: unknown;
  confirmedBy: string | null;
  confirmedAt: string | null;
  source: string | null;
  proposedDiffersFromConfirmed: boolean;
}

export interface FieldRevision {
  id: string;
  field: string;
  previousValue: unknown;
  newValue: unknown;
  source: string;
  kind: string;
  actorId: string | null;
  confirmationId: string | null;
  sourceEmailId: string | null;
  createdAt: string;
}

export interface ConfirmationRow {
  id: string;
  field: string;
  styleId: string | null;
  emailId: string | null;
  status: string;
  proposedValue: unknown;
  confirmedValue: unknown;
  alternatives: unknown;
  evidence: unknown;
  source: string | null;
  reason?: string | null;
  isCurrent: boolean;
  confirmedById: string | null;
  resolvedAt: string | null;
  email?: { id: string; subject: string; fromAddress?: string; receivedAt?: string } | null;
  style?: { id: string; styleNumber: string; name: string } | null;
}

export interface EmailAttachment {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  emailId?: string | null;
}

export interface StyleEmail {
  id: string;
  subject: string;
  fromAddress: string;
  fromName: string | null;
  bodyText: string | null;
  receivedAt: string;
  attachments?: EmailAttachment[];
}

export interface StyleCard {
  id: string;
  styleNumber: string;
  name: string;
  listedAt?: string | null;
  quantity: number | null;
  costFob: number | null;
  stage: string | null;
  status: string | null;
  seasonId?: string | null;
  seasonRecord?: StyleSeasonSummary | null;
  brand?: { id: string; name: string; slug: string } | null;
  supplierName?: string | null;
  metadata?: { createdFromEmail?: boolean; sourceEmailId?: string } | null;
  fields: Record<string, StyleFieldView>;
  needsConfirmationCount: number;
  fieldRevisions?: FieldRevision[];
  confirmations?: ConfirmationRow[];
  attachments?: EmailAttachment[];
}

export type SeasonStatus = 'IN_PRODUCTION' | 'ARCHIVED';

export interface StyleSeasonSummary {
  id: string;
  name: string;
  slug: string;
  status: SeasonStatus;
  isCurrent: boolean;
}

export interface Season extends StyleSeasonSummary {
  workspaceId: string;
  styleCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SeasonListResponse {
  items: Season[];
  unassignedCount: number;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  role: string;
  plan?: string;
}

export interface WorkspaceDetail extends Workspace {
  plan: string;
  timezone: string;
}

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export interface WorkspaceMember {
  userId: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatar: string | null;
  role: string;
  joinedAt: string | null;
  lastLoginAt?: string | null;
  status: 'ACTIVE' | 'PENDING';
  expiresAt?: string;
}

export interface InvitationPreview {
  valid: true;
  email: string;
  workspace: { id: string; name: string; slug: string };
  role: string;
  expiresAt: string;
}

export interface EmailDetail {
  id: string;
  subject: string;
  fromAddress: string;
  fromName: string | null;
  bodyText: string | null;
  receivedAt: string;
  status: string;
  styleId: string | null;
  attachments?: EmailAttachment[];
  issueClass?: string | null;
  issueKind?: string | null;
  issueReason?: string | null;
  duplicateVerdict?: 'CONFIRMED' | 'POSSIBLE' | null;
  duplicateOfEmailId?: string | null;
  redeliveryCount?: number;
}

export interface DuplicateReview {
  id: string;
  kind: 'EMAIL' | 'STYLE';
  verdict: 'CONFIRMED' | 'POSSIBLE';
  status: 'OPEN' | 'CONFIRMED' | 'DISMISSED';
  reason: string;
  emailId: string | null;
  matchedEmailId: string | null;
  styleId: string | null;
  matchedStyleId: string | null;
  email?: { id: string; subject: string } | null;
  matchedEmail?: { id: string; subject: string } | null;
  style?: { id: string; styleNumber: string; name: string } | null;
  matchedStyle?: { id: string; styleNumber: string; name: string } | null;
}

export type StyleDraftDisposition = 'create' | 'match' | 'conflict' | 'needs_identity';

export type StyleMatchKind = 'exact' | 'case-insensitive' | 'unique-name';

export interface StyleDraftMatch {
  styleId: string;
  styleNumber: string;
  name: string;
  kind: StyleMatchKind;
}

export interface StyleDraftField {
  value: unknown;
  confidence: number | null;
  evidence: unknown;
  source: string | null;
  validationStatus?: string;
}

export interface StyleDraft {
  emailId: string;
  email: {
    id: string;
    subject: string;
    fromAddress: string;
    fromName: string | null;
    receivedAt: string;
    status: string;
    styleId: string | null;
    brandId: string | null;
  };
  disposition: StyleDraftDisposition;
  canCreate: boolean;
  blockReasons: string[];
  identityConfirmationId: string | null;
  brand: { id: string; name: string; slug: string } | null;
  matches: StyleDraftMatch[];
  extraction: {
    styleNumber: string | null;
    styleName: string | null;
    confidenceTier: string | null;
    candidates: string[];
    fields: Record<string, StyleDraftField>;
  };
}

export interface CreateStyleFromEmailInput {
  brandId?: string;
  styleNumber: string;
  name?: string;
  fields?: Record<string, unknown>;
}

export interface CreateStyleFromEmailResult {
  style: StyleCard;
  emailId: string;
  styleId: string;
}

export type EmailProvider = 'GMAIL' | 'OUTLOOK' | 'FORWARD';

export type EmailAccountStatus = 'PENDING' | 'CONNECTED' | 'DISCONNECTED' | 'ERROR';

export interface EmailAccount {
  id: string;
  workspaceId: string;
  userId: string | null;
  provider: EmailProvider;
  emailAddress: string;
  displayName: string | null;
  status: EmailAccountStatus;
  watchScope: unknown;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConfirmAllResult {
  count: number;
  confirmedCount: number;
  skippedCount: number;
  confirmed: Array<{ id: string; field: string; status: string }>;
  skipped: Array<{ id: string; field: string; status: string; reason: string }>;
}
