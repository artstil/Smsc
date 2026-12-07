import type {
  CohortDebtEntry,
  DriveSyncConfig,
  InventoryLog,
  Member,
  OrderTransaction,
  PastSemesterPaymentLog,
  SemesterTransparencyState,
  SettlementRecord,
  StoreItem,
} from '../types/canteen.ts';

export const SHARED_DRIVE_FILENAME = 'SMSC-Store-Ledger-Shared.json';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

export interface DriveLedgerSnapshot {
  version: 1;
  exportedAt: string;
  ownerEmail: string;
  communityNotice: string;
  members: Member[];
  storeItems: StoreItem[];
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  pastSemesterLogs: PastSemesterPaymentLog[];
  inventoryLogs: InventoryLog[];
  semesterTransparency?: SemesterTransparencyState;
}

export function isValidDriveFileId(fileId: unknown): fileId is string {
  return typeof fileId === 'string' && DRIVE_ID_REGEX.test(fileId.trim());
}

export function isValidDriveWebLink(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'drive.google.com' || parsed.hostname === 'docs.google.com')
    );
  } catch {
    return false;
  }
}

export function sanitizeDriveSyncConfig(raw: unknown): DriveSyncConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const fileId = typeof obj.fileId === 'string' ? obj.fileId.trim() : '';
  if (!isValidDriveFileId(fileId)) return null;

  const defaultLink = `https://drive.google.com/file/d/${fileId}/view`;
  const webViewLink = isValidDriveWebLink(obj.webViewLink) ? obj.webViewLink.trim() : defaultLink;

  return {
    fileId,
    fileName:
      typeof obj.fileName === 'string' && obj.fileName.trim()
        ? obj.fileName.trim().slice(0, 120)
        : SHARED_DRIVE_FILENAME,
    webViewLink,
    ownerEmail:
      typeof obj.ownerEmail === 'string' && obj.ownerEmail.trim()
        ? obj.ownerEmail.trim().toLowerCase().slice(0, 120)
        : 'ajohnartstil@gmail.com',
    lastSyncedAt:
      typeof obj.lastSyncedAt === 'string' && obj.lastSyncedAt.trim()
        ? obj.lastSyncedAt.trim().slice(0, 60)
        : new Date().toISOString(),
    autoSync: obj.autoSync !== false,
  };
}

export function buildDriveLedgerSnapshot(params: {
  ownerEmail: string;
  communityNotice: string;
  members: Member[];
  storeItems: StoreItem[];
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  pastSemesterLogs: PastSemesterPaymentLog[];
  inventoryLogs: InventoryLog[];
  semesterTransparency?: SemesterTransparencyState;
}): DriveLedgerSnapshot {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    ownerEmail: params.ownerEmail,
    communityNotice: params.communityNotice,
    members: params.members,
    storeItems: params.storeItems,
    orders: params.orders,
    settlements: params.settlements,
    pastSemesterLedger: params.pastSemesterLedger,
    pastSemesterLogs: params.pastSemesterLogs,
    inventoryLogs: params.inventoryLogs,
    semesterTransparency: params.semesterTransparency,
  };
}

export function parseDriveLedgerSnapshot(raw: unknown): DriveLedgerSnapshot {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid Google Drive ledger JSON file.');
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.members) || obj.members.length === 0) {
    throw new Error('Drive snapshot is missing seminarian roster members.');
  }
  if (!Array.isArray(obj.storeItems) || obj.storeItems.length === 0) {
    throw new Error('Drive snapshot is missing store catalog items.');
  }
  if (!Array.isArray(obj.orders)) {
    throw new Error('Drive snapshot is missing orders list.');
  }

  return {
    version: 1,
    exportedAt:
      typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    ownerEmail:
      typeof obj.ownerEmail === 'string' ? obj.ownerEmail : 'ajohnartstil@gmail.com',
    communityNotice:
      typeof obj.communityNotice === 'string' ? obj.communityNotice : '',
    members: obj.members as Member[],
    storeItems: obj.storeItems as StoreItem[],
    orders: obj.orders as OrderTransaction[],
    settlements: Array.isArray(obj.settlements)
      ? (obj.settlements as SettlementRecord[])
      : [],
    pastSemesterLedger: Array.isArray(obj.pastSemesterLedger)
      ? (obj.pastSemesterLedger as CohortDebtEntry[])
      : [],
    pastSemesterLogs: Array.isArray(obj.pastSemesterLogs)
      ? (obj.pastSemesterLogs as PastSemesterPaymentLog[])
      : [],
    inventoryLogs: Array.isArray(obj.inventoryLogs)
      ? (obj.inventoryLogs as InventoryLog[])
      : [],
    semesterTransparency:
      obj.semesterTransparency && typeof obj.semesterTransparency === 'object'
        ? (obj.semesterTransparency as SemesterTransparencyState)
        : undefined,
  };
}

async function ensureAnyoneReadable(accessToken: string, fileId: string): Promise<void> {
  const permRes = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
  if (!permRes.ok) {
    // Non-fatal if permission already exists, but surface explicit error otherwise
    const body = await permRes.text().catch(() => '');
    if (permRes.status === 401 || permRes.status === 403) {
      throw new Error(`Google Drive sharing permission error (${permRes.status}): ${body}`);
    }
  }
}

export async function findOrCreateSharedDriveLedger(
  accessToken: string,
  snapshot: DriveLedgerSnapshot,
  existingFileId?: string
): Promise<DriveSyncConfig> {
  const jsonPayload = JSON.stringify(snapshot, null, 2);

  // 1. Reuse existing file ID if valid and accessible
  if (isValidDriveFileId(existingFileId)) {
    try {
      const updated = await pushLedgerToDrive(accessToken, existingFileId, snapshot);
      await ensureAnyoneReadable(accessToken, existingFileId);
      return updated;
    } catch {
      // File may have been deleted in Drive; fall through to search or recreate
    }
  }

  // 2. Search for existing shared ledger file created by this app in Owner's Drive
  const q = encodeURIComponent(
    `name = '${SHARED_DRIVE_FILENAME}' and trashed = false`
  );
  const searchRes = await fetch(
    `${DRIVE_FILES_API}?q=${q}&fields=files(id,name,webViewLink,modifiedTime)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!searchRes.ok) {
    const errText = await searchRes.text().catch(() => 'Drive lookup failed');
    throw new Error(`Google Drive access error (${searchRes.status}): ${errText}`);
  }

  const searchJson = (await searchRes.json()) as {
    files?: Array<{ id: string; name: string; webViewLink?: string; modifiedTime?: string }>;
  };

  if (searchJson.files && searchJson.files.length > 0) {
    const matched = searchJson.files[0];
    const updated = await pushLedgerToDrive(accessToken, matched.id, snapshot);
    await ensureAnyoneReadable(accessToken, matched.id);
    return updated;
  }

  // 3. Create new shared JSON file via multipart upload
  const boundary = `smsc_drive_${Date.now()}`;
  const metadata = JSON.stringify({
    name: SHARED_DRIVE_FILENAME,
    mimeType: 'application/json',
    description:
      'SMSC Store Ledger shared community ledger synced from Primary Admin Google Drive.',
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonPayload,
    `--${boundary}--`,
  ].join('\r\n');

  const createRes = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,webViewLink,modifiedTime`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => 'Drive create failed');
    throw new Error(`Failed to create Drive ledger (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
    modifiedTime?: string;
  };

  await ensureAnyoneReadable(accessToken, created.id);

  return {
    fileId: created.id,
    fileName: created.name || SHARED_DRIVE_FILENAME,
    webViewLink:
      created.webViewLink || `https://drive.google.com/file/d/${created.id}/view`,
    ownerEmail: snapshot.ownerEmail,
    lastSyncedAt: created.modifiedTime || new Date().toISOString(),
    autoSync: true,
  };
}

export async function pushLedgerToDrive(
  accessToken: string,
  fileId: string,
  snapshot: DriveLedgerSnapshot
): Promise<DriveSyncConfig> {
  if (!isValidDriveFileId(fileId)) {
    throw new Error('Invalid Google Drive file ID.');
  }

  const res = await fetch(
    `${DRIVE_UPLOAD_API}/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,webViewLink,modifiedTime`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(snapshot, null, 2),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => 'Drive update failed');
    throw new Error(`Failed to sync to Google Drive (${res.status}): ${errText}`);
  }

  const updated = (await res.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
    modifiedTime?: string;
  };

  return {
    fileId: updated.id,
    fileName: updated.name || SHARED_DRIVE_FILENAME,
    webViewLink:
      updated.webViewLink || `https://drive.google.com/file/d/${updated.id}/view`,
    ownerEmail: snapshot.ownerEmail,
    lastSyncedAt: updated.modifiedTime || new Date().toISOString(),
    autoSync: true,
  };
}

export async function pullLedgerFromDrive(
  fileId: string,
  accessToken?: string | null
): Promise<DriveLedgerSnapshot> {
  if (!isValidDriveFileId(fileId)) {
    throw new Error('Invalid Google Drive file ID.');
  }

  if (accessToken) {
    const res = await fetch(
      `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) {
      const msg = await res.text().catch(() => 'Drive read failed');
      throw new Error(`Failed to read Google Drive file (${res.status}): ${msg}`);
    }
    const raw = await res.json();
    return parseDriveLedgerSnapshot(raw);
  }

  // Shared public read via backend proxy (for guests & community members without Owner token)
  const proxyRes = await fetch('/api/drive/pull');
  if (!proxyRes.ok) {
    const err = await proxyRes.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to read shared Google Drive ledger.');
  }
  const data = (await proxyRes.json()) as { snapshot: unknown };
  return parseDriveLedgerSnapshot(data.snapshot);
}
