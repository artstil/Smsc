import express from 'express';
import type { Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import * as dotenv from 'dotenv';
import { db } from './src/db/index.ts';
import { requireAdmin, requireAuth, requirePrimaryAdmin } from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';
import {
  getOrCreateUser,
  linkUserToMember,
  listUsers,
  updateUserRole,
} from './src/db/users.ts';
import {
  addMemberDb,
  appendActionLog,
  applyBulkPasteDb,
  applyCohortDebtsToRosterDb,
  clearInventoryLogsDb,
  deleteItemRequestDb,
  deleteOrderDb,
  deleteSettlementDb,
  deleteStoreItemDb,
  getDriveSyncConfigDb,
  getLedgerSnapshot,
  getSheetsSyncConfigDb,
  recordCheckoutDb,
  recordPastSemesterPaymentDb,
  recordSettlementDb,
  resetBaselineDb,
  restockInvoiceDb,
  restoreLedgerFromDriveDb,
  saveDriveSyncConfigDb,
  saveSheetsSyncConfigDb,
  saveStoreItemDb,
  submitItemRequestDb,
  swapOrderItemDb,
  syncIceCreamDb,
  syncPhotoAuditDb,
  updateItemRequestStatusDb,
  updateNoticeDb,
  updateSemesterTransparencyDb,
  updateStockDb,
} from './src/db/ledger.ts';
import type { ActorMeta } from './src/db/ledger.ts';
import type { FundType } from './src/types/canteen.ts';
import { isValidDriveFileId, parseDriveLedgerSnapshot } from './src/utils/googleDriveSync.ts';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '4mb' }));

function getActor(req: AuthRequest): ActorMeta {
  const email = req.user?.email || 'unknown@smsc.ledger';
  const name =
    (typeof req.user?.name === 'string' && req.user.name) ||
    email.split('@')[0] ||
    'Community Member';
  return {
    uid: req.user?.uid || 'unknown',
    email,
    name,
  };
}

// Public non-PII community snapshot (no user emails/UIDs)
app.get('/api/ledger/public', async (_req, res: Response) => {
  try {
    const data = await getLedgerSnapshot(false);
    res.json(data);
  } catch (error: unknown) {
    console.error('Public ledger error:', error);
    res.status(500).json({ error: 'Failed to load community canteen ledger.' });
  }
});

// Sync signed-in Google user profile + optionally record login in Admin Action Memory
app.post('/api/auth/session', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const displayName =
      (typeof req.user?.name === 'string' && req.user.name) ||
      email.split('@')[0] ||
      'Community Member';
    const photoUrl =
      typeof req.user?.picture === 'string' ? req.user.picture : '';

    const user = await getOrCreateUser({ uid, email, displayName, photoUrl });

    if (req.body?.recordLogin) {
      await appendActionLog(db, {
        category: 'auth',
        action: 'Google Sign-In',
        summary: `${user.displayName} (${user.email}) signed in as ${user.role.toUpperCase()}`,
        targetName: user.email,
        actor: getActor(req),
      });
    }

    res.json({ user });
  } catch (error: unknown) {
    console.error('Session sync error:', error);
    res.status(500).json({ error: 'Failed to sync Google account session.' });
  }
});

// Link signed-in user to a seminarian roster profile
app.post('/api/auth/link-member', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const memberId =
      typeof req.body?.memberId === 'string' && req.body.memberId.trim()
        ? req.body.memberId.trim()
        : null;
    const user = await linkUserToMember(req.user!.uid, memberId);
    await appendActionLog(db, {
      category: 'auth',
      action: 'Account Linked',
      summary: memberId
        ? `${getActor(req).email} linked profile to roster ID ${memberId}`
        : `${getActor(req).email} unlinked roster profile`,
      targetName: memberId || 'Unlinked',
      actor: getActor(req),
    });
    res.json({ user });
  } catch (error: unknown) {
    console.error('Link member error:', error);
    res.status(500).json({ error: 'Failed to update linked member account.' });
  }
});

// Full authenticated ledger snapshot (includes Admin action memory & logged-in user directory for Admins)
app.get('/api/ledger', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const isAdmin = req.userRole === 'admin';
    const isPrimary = Boolean(req.isPrimaryAdmin);
    const snapshot = await getLedgerSnapshot(isAdmin);
    const usersList = isPrimary ? await listUsers() : [];
    res.json({
      ...snapshot,
      actionLogs: isAdmin ? snapshot.actionLogs : [],
      users: usersList,
    });
  } catch (error: unknown) {
    console.error('Authenticated ledger error:', error);
    res.status(500).json({ error: 'Failed to load ledger state.' });
  }
});

// Authenticated member & admin action: Checkout cart to member account
app.post('/api/actions/checkout', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const memberId = String(req.body?.memberId || '');
    const cartLines = Array.isArray(req.body?.cartLines) ? req.body.cartLines : [];
    if (!memberId || cartLines.length === 0) {
      return res.status(400).json({ error: 'Member and cart items are required.' });
    }
    const result = await recordCheckoutDb({
      memberId,
      cartLines,
      actor: getActor(req),
    });
    res.json({ ok: true, ...result });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Checkout failed.';
    res.status(400).json({ error: msg });
  }
});

// Authenticated report download / audit tracking
app.post('/api/actions/log-client', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const action = String(req.body?.action || '').slice(0, 80);
    const summary = String(req.body?.summary || '').slice(0, 300);
    const targetName = String(req.body?.targetName || '').slice(0, 120);
    if (!action || !summary) {
      return res.status(400).json({ error: 'Action and summary are required.' });
    }
    const entry = await appendActionLog(db, {
      category: 'report',
      action,
      summary,
      targetName,
      actor: getActor(req),
    });
    res.json({ ok: true, entry });
  } catch (error: unknown) {
    console.error('Log client error:', error);
    res.status(500).json({ error: 'Failed to record action log.' });
  }
});

// Authenticated member & admin action: Submit a snack / restock request
app.post('/api/actions/item-request', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const memberName = String(req.body?.memberName || '').trim().slice(0, 80);
    const itemName = String(req.body?.itemName || '').trim().slice(0, 80);
    const notes = String(req.body?.notes || '').trim().slice(0, 200);
    if (!itemName) {
      return res.status(400).json({ error: 'Please enter the snack or item name you are requesting.' });
    }
    const created = await submitItemRequestDb({
      memberName: memberName || getActor(req).name,
      itemName,
      notes,
      actor: getActor(req),
    });
    res.json({ ok: true, request: created });
  } catch (error: unknown) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to submit item request.',
    });
  }
});

// ADMIN ROUTES
app.post('/api/actions/settle', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const memberId = String(req.body?.memberId || '');
    const amount = Number(req.body?.amount);
    const method = String(req.body?.method || 'Cash Payment');
    const fund: FundType = req.body?.fund === 'Ice Cream' ? 'Ice Cream' : 'Store';
    if (!memberId || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Valid member and positive amount required.' });
    }
    const result = await recordSettlementDb({
      memberId,
      amount,
      method,
      fund,
      actor: getActor(req),
    });
    res.json({ ok: true, ...result });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Settlement failed.' });
  }
});

app.post('/api/actions/past-sem', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const entryId = String(req.body?.entryId || '');
    const amount = Number(req.body?.amount);
    const note = String(req.body?.note || 'Counter payment');
    if (!entryId || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Valid entry and positive payment required.' });
    }
    await recordPastSemesterPaymentDb({
      entryId,
      amount,
      note,
      actor: getActor(req),
    });
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Past sem payment failed.' });
  }
});

app.post('/api/actions/swap-order-item', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const orderId = String(req.body?.orderId || '');
    const itemIndex = Number(req.body?.itemIndex ?? 0);
    const newItemId = String(req.body?.newItemId || '');
    const newQuantity = Number(req.body?.newQuantity ?? 1);
    const newMemberId =
      typeof req.body?.newMemberId === 'string' && req.body.newMemberId.trim()
        ? req.body.newMemberId.trim()
        : undefined;
    const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 140) : undefined;

    if (!orderId || !newItemId || !Number.isInteger(itemIndex) || itemIndex < 0) {
      return res.status(400).json({ error: 'Valid order, line index, and replacement item required.' });
    }

    const result = await swapOrderItemDb({
      orderId,
      itemIndex,
      newItemId,
      newQuantity,
      newMemberId,
      note,
      actor: getActor(req),
    });
    res.json({ ok: true, ...result });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Swap failed.' });
  }
});

app.delete('/api/actions/order/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await deleteOrderDb(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Delete failed.' });
  }
});

app.delete('/api/actions/settlement/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await deleteSettlementDb(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Reversal failed.' });
  }
});

app.post('/api/actions/member', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const creditLimit = Number(req.body?.creditLimit || 1000);
    if (!name) return res.status(400).json({ error: 'Member name is required.' });
    const result = await addMemberDb({ name, creditLimit, actor: getActor(req) });
    res.json({ ok: true, ...result });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to add member.' });
  }
});

app.post('/api/actions/item', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const existingId = typeof req.body?.existingId === 'string' ? req.body.existingId : undefined;
    const itemData = req.body?.itemData;
    if (!itemData || typeof itemData.name !== 'string') {
      return res.status(400).json({ error: 'Valid item payload required.' });
    }
    const result = await saveStoreItemDb({ existingId, itemData, actor: getActor(req) });
    res.json({ ok: true, ...result });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save item.' });
  }
});

app.delete('/api/actions/item/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await deleteStoreItemDb(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to delete item.' });
  }
});

app.patch('/api/actions/item-request/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const rawStatus = req.body?.status;
    if (rawStatus !== 'approved' && rawStatus !== 'dismissed' && rawStatus !== 'pending') {
      return res.status(400).json({ error: 'Invalid item request status.' });
    }
    const updated = await updateItemRequestStatusDb({
      id: String(req.params.id),
      status: rawStatus,
      actor: getActor(req),
    });
    if (!updated) return res.status(404).json({ error: 'Item request not found.' });
    res.json({ ok: true, request: updated });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update item request.' });
  }
});

app.delete('/api/actions/item-request/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await deleteItemRequestDb(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to remove item request.' });
  }
});

app.post('/api/actions/stock', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const itemId = String(req.body?.itemId || '');
    const newStock = Number(req.body?.newStock);
    if (!itemId || !Number.isFinite(newStock)) {
      return res.status(400).json({ error: 'Valid itemId and stock count required.' });
    }
    await updateStockDb({ itemId, newStock, actor: getActor(req) });
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Stock update failed.' });
  }
});

app.put('/api/actions/notice', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const notice = String(req.body?.notice || '');
    await updateNoticeDb(notice, getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Notice update failed.' });
  }
});

app.put('/api/actions/semester-transparency', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const saved = await updateSemesterTransparencyDb(req.body?.semesterTransparency, getActor(req));
    res.json({ ok: true, semesterTransparency: saved });
  } catch (error: unknown) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to save semester transparency.',
    });
  }
});

app.post('/api/actions/photo-audit', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await syncPhotoAuditDb(getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Photo audit sync failed.' });
  }
});

app.post('/api/actions/bulk-paste', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const bulkText = String(req.body?.bulkText || '');
    const result = await applyBulkPasteDb(bulkText, getActor(req));
    res.json({ ok: true, ...result });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Bulk paste failed.' });
  }
});

app.post('/api/actions/sync-ice-cream', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await syncIceCreamDb(getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Ice cream sync failed.' });
  }
});

app.post('/api/actions/restock-invoice', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await restockInvoiceDb(getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Invoice restock failed.' });
  }
});

app.post('/api/actions/apply-cohort-debts', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await applyCohortDebtsToRosterDb(getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Cohort sync failed.' });
  }
});

app.post('/api/actions/clear-inventory-logs', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await clearInventoryLogsDb(getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Clear logs failed.' });
  }
});

app.post('/api/actions/reset-baseline', requireAuth, requirePrimaryAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await resetBaselineDb(getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Baseline restore failed.' });
  }
});

app.get('/api/admin/users', requireAuth, requirePrimaryAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const usersList = await listUsers();
    res.json({ users: usersList });
  } catch (error: unknown) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load logged-in users.' });
  }
});

app.put('/api/admin/users/:uid/role', requireAuth, requirePrimaryAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const targetUid = String(req.params.uid);
    const role = req.body?.role === 'admin' ? 'admin' : 'member';
    const updated = await updateUserRole(targetUid, role);
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    await appendActionLog(db, {
      category: 'auth',
      action: role === 'admin' ? 'Store Admin Added' : 'Store Admin Removed',
      summary:
        role === 'admin'
          ? `Granted Store Admin access to ${updated.displayName} (${updated.email})`
          : `Reverted ${updated.displayName} (${updated.email}) to Customer`,
      targetName: updated.email,
      actor: getActor(req),
    });
    res.json({ ok: true, user: updated });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update role.' });
  }
});

// MASTER GOOGLE DRIVE SYNC ROUTES
app.get('/api/drive/pull', async (_req, res: Response) => {
  try {
    const config = await getDriveSyncConfigDb();
    if (!config || !isValidDriveFileId(config.fileId)) {
      return res.status(404).json({ error: 'Master Google Drive ledger is not linked yet.' });
    }
    const driveUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(
      config.fileId
    )}`;
    const driveRes = await fetch(driveUrl, { redirect: 'follow' });
    if (!driveRes.ok) {
      return res.status(502).json({
        error: `Google Drive shared file could not be read (${driveRes.status}). Owner may need to re-sync.`,
      });
    }
    const raw = await driveRes.json();
    const snapshot = parseDriveLedgerSnapshot(raw);
    res.json({ ok: true, snapshot, driveSyncConfig: config });
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to pull shared Google Drive file.',
    });
  }
});

app.put('/api/admin/drive-config', requireAuth, requirePrimaryAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const saved = await saveDriveSyncConfigDb(req.body?.driveSyncConfig ?? null, getActor(req));
    res.json({ ok: true, driveSyncConfig: saved });
  } catch (error: unknown) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to update Master Drive config.',
    });
  }
});

app.post('/api/admin/drive-restore', requireAuth, requirePrimaryAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await restoreLedgerFromDriveDb(req.body?.snapshot, getActor(req));
    res.json({ ok: true });
  } catch (error: unknown) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to restore ledger from Drive.',
    });
  }
});

// LIVE GOOGLE SHEETS CONFIG ROUTES
app.get('/api/sheets/config', async (_req, res: Response) => {
  try {
    const sheetsSyncConfig = await getSheetsSyncConfigDb();
    res.json({ ok: true, sheetsSyncConfig });
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load Google Sheets config.',
    });
  }
});

app.put('/api/admin/sheets-config', requireAuth, requirePrimaryAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const saved = await saveSheetsSyncConfigDb(req.body?.sheetsSyncConfig ?? null, getActor(req));
    res.json({ ok: true, sheetsSyncConfig: saved });
  } catch (error: unknown) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to update Google Sheets config.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-hmr-websocket',
          enforce: 'post',
          transform(code: string, id: string) {
            const cleanId = id.split('?')[0].replace(/\\/g, '/');
            if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
              return code
                .replace(
                  /const createWebSocketModuleRunnerTransport = \(options\) => \{[\s\S]*?\n\};/,
                  'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, async disconnect() {}, send() {} });'
                )
                .replace(
                  /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
                  'let wsTransport = { async connect() {}, async disconnect() {}, send() {} };'
                );
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname || '.', 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SMSC Ledger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
