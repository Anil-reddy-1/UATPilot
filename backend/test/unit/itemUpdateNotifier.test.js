/**
 * Unit tests for itemUpdateNotifier: merge rules and the Redis-down fallback.
 */
jest.mock('../../src/config/db', () => ({ query: jest.fn() }));
jest.mock('../../src/services/redisService', () => ({
  getItemUpdatePending: jest.fn(),
  setItemUpdatePending: jest.fn(),
  popDueItemUpdates: jest.fn(),
  scheduleReminder: jest.fn(),
}));
jest.mock('../../src/services/notificationService', () => ({
  createNotification: jest.fn(),
  dispatchNotificationAndEmail: jest.fn(),
}));
jest.mock('../../src/models/userModel', () => ({ findUserById: jest.fn() }));
jest.mock('../../src/services/projectAccess', () => ({ projectIdForItem: jest.fn(), canAccessProject: jest.fn() }));
jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));

const pool = require('../../src/config/db');
const redisService = require('../../src/services/redisService');
const notificationService = require('../../src/services/notificationService');
const userModel = require('../../src/models/userModel');
const projectAccess = require('../../src/services/projectAccess');
const notifier = require('../../src/services/itemUpdateNotifier');

const item = { id: 'item-1', assignedTo: 'user-1', description: 'Log in', dueAt: null, status: 'pending' };

beforeEach(() => {
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes('FROM checklist_items')) return { rows: [{ description: 'Log in', assigned_to: 'user-1' }] };
    if (sql.includes('FROM projects')) return { rows: [{ name: 'Acme App' }] };
    return { rows: [] };
  });
  userModel.findUserById.mockResolvedValue({ id: 'user-1', email: 'u@test.local', displayName: 'Uma' });
  projectAccess.projectIdForItem.mockResolvedValue('project-1');
  projectAccess.canAccessProject.mockResolvedValue(true);
  redisService.getItemUpdatePending.mockResolvedValue(null);
  notificationService.createNotification.mockResolvedValue({});
  notificationService.dispatchNotificationAndEmail.mockResolvedValue({});
});

test('Redis unavailable → the email is sent immediately', async () => {
  redisService.setItemUpdatePending.mockResolvedValue(false);
  await notifier.onItemEdited({
    item,
    previousItem: { ...item, description: 'Old' },
    changed: { description: { from: 'Old', to: 'Log in' } },
    editor: { name: 'Pat' },
  });
  expect(notificationService.createNotification).toHaveBeenCalledTimes(1);
  expect(notificationService.dispatchNotificationAndEmail).toHaveBeenCalledTimes(1);
  const call = notificationService.dispatchNotificationAndEmail.mock.calls[0][0];
  expect(call.data.changes).toEqual([{ field: 'Description', from: 'Old', to: 'Log in' }]);
  expect(call.data.projectName).toBe('Acme App');
});

test('Redis available → email is queued, not sent', async () => {
  redisService.setItemUpdatePending.mockResolvedValue(true);
  await notifier.onItemEdited({
    item,
    previousItem: item,
    changed: { description: { from: 'Old', to: 'Log in' } },
    editor: { name: 'Pat' },
  });
  expect(notificationService.dispatchNotificationAndEmail).not.toHaveBeenCalled();
});

test('mergePending keeps the first from and the latest to', () => {
  const a = notifier.mergePending(null, { changes: { description: { from: 'v1', to: 'v2' } }, editorName: 'Pat' });
  const b = notifier.mergePending(a, { changes: { description: { from: 'v2', to: 'v3' } }, editorName: 'Pat' });
  expect(b.changes.description).toEqual({ from: 'v1', to: 'v3' });
  expect(b.windowStart).toBe(a.windowStart);
});
