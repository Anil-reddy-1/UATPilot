/**
 * Integration Tests for Full BRD Workflow
 * Tests end-to-end flow: BRD upload → checklist generation → assign → complete → signoff → approve
 * 
 * Uses in-memory database or test database container
 * Mocks external services (Gemini, Jira, Brevo, Firebase)
 */

const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/db');

// Mock external services
jest.mock('../../src/config/firebase', () => ({
  auth: {
    verifyIdToken: jest.fn(),
  },
}));

jest.mock('../../src/services/geminiService', () => ({
  generateChecklist: jest.fn(),
  getModelName: jest.fn().mockReturnValue('gemini-test-model'),
}));

jest.mock('../../src/services/jiraService', () => ({
  createJiraIssue: jest.fn().mockResolvedValue({
    key: 'JIRA-123',
    status: 'Open',
  }),
  getJiraIssueStatus: jest.fn().mockResolvedValue('Resolved'),
}));

jest.mock('../../src/services/brevoService', () => ({
  sendReminderEmail: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock('../../src/services/redisService', () => ({
  initializeRedis: jest.fn().mockResolvedValue(undefined),
  scheduleReminder: jest.fn().mockResolvedValue(undefined),
  cancelReminder: jest.fn().mockResolvedValue(undefined),
  disconnectRedis: jest.fn().mockResolvedValue(undefined),
  healthCheck: jest.fn().mockResolvedValue({ status: 'healthy' }),
}));

jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: jest.fn().mockReturnValue({
      generateContent: jest.fn().mockResolvedValue({
        response: {
          text: () => 'Mock executive sign-off summary for Release 1.0. All 3 checklist items completed successfully. 0 issues raised during UAT. This release is ready for production deployment.',
        },
      }),
    }),
  })),
}));

const { auth } = require('../../src/config/firebase');
const geminiService = require('../../src/services/geminiService');

describe('BRD Workflow Integration Tests', () => {
  let pmBaUser, businessOwnerUser, businessUser;
  let pmBaToken, businessOwnerToken, businessUserToken;

  beforeAll(async () => {
    // Wait for server to be ready
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Setup test users in database
    const pmBaResult = await pool.query(
      `INSERT INTO users (firebase_uid, email, display_name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      ['pm-firebase-uid', 'pm@test.com', 'PM BA User', 'pm_ba']
    );
    pmBaUser = pmBaResult.rows[0];

    const boResult = await pool.query(
      `INSERT INTO users (firebase_uid, email, display_name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      ['bo-firebase-uid', 'bo@test.com', 'Business Owner', 'business_owner']
    );
    businessOwnerUser = boResult.rows[0];

    const buResult = await pool.query(
      `INSERT INTO users (firebase_uid, email, display_name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      ['bu-firebase-uid', 'bu@test.com', 'Business User', 'business_user']
    );
    businessUser = buResult.rows[0];

    // Mock Firebase tokens
    pmBaToken = 'mock-pm-token';
    businessOwnerToken = 'mock-bo-token';
    businessUserToken = 'mock-bu-token';

    // Setup Firebase auth mock
    auth.verifyIdToken.mockImplementation(async (token) => {
      if (token === pmBaToken) {
        return { uid: 'pm-firebase-uid', email: 'pm@test.com' };
      }
      if (token === businessOwnerToken) {
        return { uid: 'bo-firebase-uid', email: 'bo@test.com' };
      }
      if (token === businessUserToken) {
        return { uid: 'bu-firebase-uid', email: 'bu@test.com' };
      }
      throw new Error('Invalid token');
    });
  });

  afterAll(async () => {
    // Clean up test data
    await pool.query('DELETE FROM audit_logs WHERE 1=1');
    await pool.query('DELETE FROM signoffs WHERE 1=1');
    await pool.query('DELETE FROM issues WHERE 1=1');
    await pool.query('DELETE FROM checklist_items WHERE 1=1');
    await pool.query('DELETE FROM checklists WHERE 1=1');
    await pool.query('DELETE FROM brds WHERE 1=1');
    await pool.query('DELETE FROM users WHERE email LIKE \'%@test.com\'');
    
    // Close database connection
    await pool.end();
  });

  describe('Full Workflow: BRD Upload → Checklist → Assign → Complete → Signoff → Approve', () => {
    let brdId, checklistId, checklistItemIds = [];
    let signoffId;

    test('Step 1: PM/BA uploads BRD', async () => {
      // Mock Gemini checklist generation
      geminiService.generateChecklist.mockResolvedValueOnce({
        items: [
          {
            description: 'Verify user can log in with valid credentials',
            source_reference: 'AC-001: Authentication',
          },
          {
            description: 'Verify password reset functionality',
            source_reference: 'AC-002: Password Recovery',
          },
          {
            description: 'Verify user profile can be updated',
            source_reference: 'AC-003: Profile Management',
          },
        ],
      });

      const brdData = {
        title: 'User Authentication Release',
        release_name: 'Release 1.0',
      };

      const response = await request(app)
        .post('/api/v1/brds')
        .set('Authorization', `Bearer ${pmBaToken}`)
        .field('title', brdData.title)
        .field('release_name', brdData.release_name)
        .attach('file', Buffer.from('Mock BRD content'), 'test-brd.txt');

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.brd).toBeDefined();
      expect(response.body.data.brd.title).toBe(brdData.title);
      expect(response.body.data.brd.status).toBe('uploaded');

      brdId = response.body.data.brd.id;
    });

    test('Step 2: PM/BA generates checklist from BRD', async () => {
      const response = await request(app)
        .post(`/api/v1/brds/${brdId}/generate-checklist`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.checklist).toBeDefined();
      expect(response.body.data.items).toHaveLength(3);
      expect(response.body.data.checklist.status).toBe('draft');

      checklistId = response.body.data.checklist.id;
      checklistItemIds = response.body.data.items.map(item => item.id);
    });

    test('Step 3: PM/BA assigns checklist items to business user', async () => {
      for (const itemId of checklistItemIds) {
        const response = await request(app)
          .patch(`/api/v1/checklist-items/${itemId}/assign`)
          .set('Authorization', `Bearer ${pmBaToken}`)
          .send({ assigned_to: businessUser.id });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.item.assignedTo).toBe(businessUser.id);
      }
    });

    test('Step 4: PM/BA activates checklist', async () => {
      const response = await request(app)
        .patch(`/api/v1/checklists/${checklistId}`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ status: 'active' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.checklist.status).toBe('active');
    });

    test('Step 5: Business user starts work on first item', async () => {
      const response = await request(app)
        .patch(`/api/v1/checklist-items/${checklistItemIds[0]}/status`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ status: 'in_progress' });

      expect(response.status).toBe(200);
      expect(response.body.data.item.status).toBe('in_progress');
    });

    test('Step 6: Business user completes all items', async () => {
      for (const itemId of checklistItemIds) {
        // First, ensure item is in_progress
        await request(app)
          .patch(`/api/v1/checklist-items/${itemId}/status`)
          .set('Authorization', `Bearer ${businessUserToken}`)
          .send({ status: 'in_progress' });

        // Then complete it
        const response = await request(app)
          .patch(`/api/v1/checklist-items/${itemId}/status`)
          .set('Authorization', `Bearer ${businessUserToken}`)
          .send({
            status: 'completed',
            comment: 'Tested and verified successfully',
            evidence_url: 'https://test-evidence.example.com/screenshot.png',
          });

        expect(response.status).toBe(200);
        expect(response.body.data.item.status).toBe('completed');
        expect(response.body.data.item.completedAt).toBeDefined();
      }
    });

    test('Step 7: Verify checklist progress shows 100% complete', async () => {
      const response = await request(app)
        .get(`/api/v1/checklists/${checklistId}/progress`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.progress.completed).toBe(3);
      expect(response.body.data.progress.total).toBe(3);
      expect(response.body.data.progress.percentComplete).toBe(100);
    });

    test('Step 8: PM/BA generates sign-off summary (BR-001 should pass)', async () => {
      const response = await request(app)
        .post(`/api/v1/checklists/${checklistId}/generate-signoff`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.signoff).toBeDefined();
      expect(response.body.data.signoff.status).toBe('ready');
      expect(response.body.data.signoff.summaryText).toBeDefined();
      expect(response.body.data.signoff.completionStats.completed).toBe(3);
      expect(response.body.data.signoff.issueStats.total).toBe(0);

      signoffId = response.body.data.signoff.id;
    });

    test('Step 9: Business owner retrieves sign-off', async () => {
      const response = await request(app)
        .get(`/api/v1/signoffs/${signoffId}`)
        .set('Authorization', `Bearer ${businessOwnerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.signoff.id).toBe(signoffId);
      expect(response.body.data.signoff.status).toBe('ready');
    });

    test('Step 10: Business owner approves sign-off (BR-002 enforcement)', async () => {
      const response = await request(app)
        .patch(`/api/v1/signoffs/${signoffId}/decision`)
        .set('Authorization', `Bearer ${businessOwnerToken}`)
        .send({ decision: 'approved' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.signoff.status).toBe('approved');
      expect(response.body.data.signoff.decidedBy).toBe(businessOwnerUser.id);
      expect(response.body.data.signoff.decidedAt).toBeDefined();
    });

    test('Step 11: Verify audit trail contains all actions', async () => {
      const response = await request(app)
        .get(`/api/v1/audit-logs?entity_type=checklist&entity_id=${checklistId}`)
        .set('Authorization', `Bearer ${businessOwnerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.logs.length).toBeGreaterThan(0);
      
      const actions = response.body.data.logs.map(log => log.action);
      expect(actions).toContain('checklist.generated');
      expect(actions).toContain('checklist.status_changed');
    });
  });

  describe('Workflow with Issues: BRD → Checklist → Issue → Signoff Blocked', () => {
    let brdId, checklistId, checklistItemIds = [];
    let issueId;

    test('Setup: Create BRD and checklist', async () => {
      geminiService.generateChecklist.mockResolvedValueOnce({
        items: [
          {
            description: 'Test payment processing',
            source_reference: 'REQ-001: Payment',
          },
        ],
      });

      // Create BRD
      const brdResponse = await request(app)
        .post('/api/v1/brds')
        .set('Authorization', `Bearer ${pmBaToken}`)
        .field('title', 'Payment Feature')
        .field('release_name', 'Release 2.0')
        .attach('file', Buffer.from('Payment BRD'), 'payment.txt');

      brdId = brdResponse.body.data.brd.id;

      // Generate checklist
      const checklistResponse = await request(app)
        .post(`/api/v1/brds/${brdId}/generate-checklist`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      checklistId = checklistResponse.body.data.checklist.id;
      checklistItemIds = checklistResponse.body.data.items.map(i => i.id);

      // Assign and activate
      await request(app)
        .patch(`/api/v1/checklist-items/${checklistItemIds[0]}/assign`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ assigned_to: businessUser.id });

      await request(app)
        .patch(`/api/v1/checklists/${checklistId}`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ status: 'active' });
    });

    test('Business user reports issue', async () => {
      const response = await request(app)
        .post(`/api/v1/checklist-items/${checklistItemIds[0]}/issues`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({
          description: 'Payment gateway returns error for certain credit cards',
          severity: 'high',
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.issue.description).toBeDefined();
      expect(response.body.data.issue.status).toBe('open');

      issueId = response.body.data.issue.id;
    });

    test('BR-001 blocks sign-off generation when issue is open', async () => {
      // Try to complete the item
      await request(app)
        .patch(`/api/v1/checklist-items/${checklistItemIds[0]}/status`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ status: 'in_progress' });

      await request(app)
        .patch(`/api/v1/checklist-items/${checklistItemIds[0]}/status`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ status: 'completed' });

      // Try to generate sign-off (should fail due to open issue)
      const response = await request(app)
        .post(`/api/v1/checklists/${checklistId}/generate-signoff`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      expect(response.status).toBe(409); // Conflict
      expect(response.body.error.code).toBe('SIGNOFF_PRECONDITIONS_NOT_MET');
      expect(response.body.error.message).toMatch(/issue.*open or assigned/i);
      expect(response.body.error.details.issueStats.open).toBe(1);
    });

    test('Sign-off succeeds after issue is resolved', async () => {
      // Manually mark issue as resolved (simulating Jira sync or manual resolution)
      await pool.query(
        'UPDATE issues SET status = $1 WHERE id = $2',
        ['resolved', issueId]
      );

      // Now sign-off should succeed
      const response = await request(app)
        .post(`/api/v1/checklists/${checklistId}/generate-signoff`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      expect(response.status).toBe(201);
      expect(response.body.data.signoff.status).toBe('ready');
      expect(response.body.data.signoff.issueStats.resolved).toBe(1);
      expect(response.body.data.signoff.issueStats.open).toBe(0);
    });
  });

  describe('Rejection Flow: Sign-off Rejected → Checklist Rolled Back', () => {
    let brdId, checklistId, checklistItemIds = [];
    let signoffId;

    test('Setup: Create completed checklist', async () => {
      geminiService.generateChecklist.mockResolvedValueOnce({
        items: [
          {
            description: 'Test feature X',
            source_reference: 'REQ-X',
          },
        ],
      });

      const brdResponse = await request(app)
        .post('/api/v1/brds')
        .set('Authorization', `Bearer ${pmBaToken}`)
        .field('title', 'Feature X')
        .field('release_name', 'Release 3.0')
        .attach('file', Buffer.from('Feature X BRD'), 'feature-x.txt');

      brdId = brdResponse.body.data.brd.id;

      const checklistResponse = await request(app)
        .post(`/api/v1/brds/${brdId}/generate-checklist`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      checklistId = checklistResponse.body.data.checklist.id;
      checklistItemIds = checklistResponse.body.data.items.map(i => i.id);

      await request(app)
        .patch(`/api/v1/checklist-items/${checklistItemIds[0]}/assign`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ assigned_to: businessUser.id });

      await request(app)
        .patch(`/api/v1/checklists/${checklistId}`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ status: 'active' });

      await request(app)
        .patch(`/api/v1/checklist-items/${checklistItemIds[0]}/status`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ status: 'in_progress' });

      await request(app)
        .patch(`/api/v1/checklist-items/${checklistItemIds[0]}/status`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ status: 'completed' });

      const signoffResponse = await request(app)
        .post(`/api/v1/checklists/${checklistId}/generate-signoff`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      signoffId = signoffResponse.body.data.signoff.id;
    });

    test('Business owner rejects sign-off with reason', async () => {
      const response = await request(app)
        .patch(`/api/v1/signoffs/${signoffId}/decision`)
        .set('Authorization', `Bearer ${businessOwnerToken}`)
        .send({
          decision: 'rejected',
          rejection_reason: 'Need more comprehensive testing on edge cases. Found potential issues during review.',
        });

      expect(response.status).toBe(200);
      expect(response.body.data.signoff.status).toBe('rejected');
      expect(response.body.data.signoff.rejectionReason).toBeDefined();
    });

    test('Checklist status rolled back to active after rejection', async () => {
      const response = await request(app)
        .get(`/api/v1/checklists/${checklistId}`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.checklist.status).toBe('active');
    });
  });

  describe('BR-002: Only business_owner Can Approve', () => {
    let signoffId;

    beforeAll(async () => {
      // Setup a ready signoff
      geminiService.generateChecklist.mockResolvedValueOnce({
        items: [{ description: 'Test', source_reference: 'REF' }],
      });

      const brdResponse = await request(app)
        .post('/api/v1/brds')
        .set('Authorization', `Bearer ${pmBaToken}`)
        .field('title', 'Auth Test')
        .field('release_name', 'Release 4.0')
        .attach('file', Buffer.from('Auth BRD'), 'auth.txt');

      const checklistResponse = await request(app)
        .post(`/api/v1/brds/${brdResponse.body.data.brd.id}/generate-checklist`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      const checklistId = checklistResponse.body.data.checklist.id;
      const itemId = checklistResponse.body.data.items[0].id;

      await request(app)
        .patch(`/api/v1/checklist-items/${itemId}/assign`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ assigned_to: businessUser.id });

      await request(app)
        .patch(`/api/v1/checklists/${checklistId}`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ status: 'active' });

      await request(app)
        .patch(`/api/v1/checklist-items/${itemId}/status`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ status: 'in_progress' });

      await request(app)
        .patch(`/api/v1/checklist-items/${itemId}/status`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ status: 'completed' });

      const signoffResponse = await request(app)
        .post(`/api/v1/checklists/${checklistId}/generate-signoff`)
        .set('Authorization', `Bearer ${pmBaToken}`);

      signoffId = signoffResponse.body.data.signoff.id;
    });

    test('PM/BA cannot approve sign-off', async () => {
      const response = await request(app)
        .patch(`/api/v1/signoffs/${signoffId}/decision`)
        .set('Authorization', `Bearer ${pmBaToken}`)
        .send({ decision: 'approved' });

      expect(response.status).toBe(403); // Forbidden
    });

    test('Business user cannot approve sign-off', async () => {
      const response = await request(app)
        .patch(`/api/v1/signoffs/${signoffId}/decision`)
        .set('Authorization', `Bearer ${businessUserToken}`)
        .send({ decision: 'approved' });

      expect(response.status).toBe(403);
    });

    test('Business owner CAN approve sign-off', async () => {
      const response = await request(app)
        .patch(`/api/v1/signoffs/${signoffId}/decision`)
        .set('Authorization', `Bearer ${businessOwnerToken}`)
        .send({ decision: 'approved' });

      expect(response.status).toBe(200);
      expect(response.body.data.signoff.status).toBe('approved');
    });
  });
});
