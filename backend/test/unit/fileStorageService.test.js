/**
 * fileStorageService: Cloudinary when configured, local disk otherwise.
 */
jest.mock('cloudinary', () => {
  const uploader = { upload: jest.fn(), destroy: jest.fn() };
  return { v2: { config: jest.fn(), uploader } };
});
jest.mock('fs/promises', () => ({
  rename: jest.fn(async () => {}),
  unlink: jest.fn(async () => {}),
  mkdir: jest.fn(async () => {}),
}));
jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));

const cloudinary = require('cloudinary');
const fsp = require('fs/promises');

const load = (env) => {
  jest.resetModules();
  process.env.CLOUDINARY_CLOUD_NAME = env.cloud || '';
  process.env.CLOUDINARY_API_KEY = env.key || '';
  process.env.CLOUDINARY_API_SECRET = env.secret || '';
  const c = require('cloudinary');
  c.v2.uploader.upload.mockResolvedValue({ public_id: 'uatpilot/brds/abc' });
  c.v2.uploader.destroy.mockResolvedValue({ result: 'ok' });
  const f = require('fs/promises');
  f.rename.mockResolvedValue(undefined);
  f.unlink.mockResolvedValue(undefined);
  f.mkdir.mockResolvedValue(undefined);
  return require('../../src/services/fileStorageService');
};

const configured = { cloud: 'demo', key: 'k', secret: 's' };

test('configured → uploads as a private raw file and returns cloudinary: path', async () => {
  const storage = load(configured);
  const { storagePath } = await storage.saveBrdFile('/tmp/upload-1', 'Spec v2.docx');
  const c = require('cloudinary');
  expect(c.v2.uploader.upload).toHaveBeenCalledWith(
    '/tmp/upload-1',
    expect.objectContaining({ resource_type: 'raw', type: 'authenticated', folder: 'uatpilot/brds' })
  );
  expect(storagePath).toBe('cloudinary:uatpilot/brds/abc');
  expect(require('fs/promises').unlink).toHaveBeenCalledWith('/tmp/upload-1');
});

test('not configured → file is moved to local storage', async () => {
  const storage = load({});
  const { storagePath } = await storage.saveBrdFile('/tmp/upload-2', 'brd.txt');
  expect(require('cloudinary').v2.uploader.upload).not.toHaveBeenCalled();
  expect(require('fs/promises').rename).toHaveBeenCalled();
  expect(storagePath).toMatch(/uploads.brds.\d+_brd\.txt$/);
});

test('deleteBrdFile on a cloudinary path destroys the asset', async () => {
  const storage = load(configured);
  await storage.deleteBrdFile('cloudinary:uatpilot/brds/abc');
  expect(require('cloudinary').v2.uploader.destroy).toHaveBeenCalledWith('uatpilot/brds/abc', {
    resource_type: 'raw',
    type: 'authenticated',
  });
});

test('deleteBrdFile never throws', async () => {
  const storage = load(configured);
  require('cloudinary').v2.uploader.destroy.mockRejectedValue(new Error('network'));
  await expect(storage.deleteBrdFile('cloudinary:x')).resolves.toBeUndefined();
  require('fs/promises').unlink.mockRejectedValue(new Error('ENOENT'));
  await expect(storage.deleteBrdFile('/tmp/missing')).resolves.toBeUndefined();
});
