# Security Hardening & Testing Documentation

This document outlines the comprehensive security measures and testing strategy implemented for UATPilot.

## Table of Contents
- [Security Hardening](#security-hardening)
- [Testing Strategy](#testing-strategy)
- [CI/CD Pipeline](#cicd-pipeline)
- [Running Tests Locally](#running-tests-locally)

---

## Security Hardening

### 1. Rate Limiting

**Implementation:** `backend/src/middleware/rateLimiter.js`

#### General API Rate Limit
- **Limit:** 300 requests per 15 minutes per IP
- **Applied to:** All `/api/v1` routes
- **Purpose:** Prevent abuse and DoS attacks

#### Strict Rate Limits on Critical Endpoints

**Gemini AI Endpoints** (10 requests/hour per user):
- `POST /api/v1/brds/:id/generate-checklist`
- `POST /api/v1/checklists/:id/generate-signoff`
- **Rationale:** Prevent runaway API costs from bugs or abuse

**Sign-Off Decision Endpoint** (10 requests/hour per user):
- `PATCH /api/v1/signoffs/:id/decision` (BR-002 enforcement)
- **Rationale:** Protect critical human approval gate from accidental rapid-fire approvals

**Issue Reporting** (30 requests/hour per user):
- `POST /api/v1/checklist-items/:id/issues`
- **Rationale:** Prevent spam and Jira sync abuse

### 2. Secrets Management

#### Logger Redaction
**Implementation:** `backend/src/utils/logger.js`

Automatically redacts sensitive information from logs:
- Authorization headers
- API keys (Gemini, Jira, Brevo)
- Passwords and tokens
- Firebase credentials
- Database connection strings

**Example:**
```javascript
logger.info('User request', {
  headers: {
    authorization: 'Bearer token123', // Logged as: '[REDACTED]'
  }
});
```

#### Environment Variables
- All secrets stored in `.env` files
- `.env` files are gitignored
- No API keys in frontend bundles (all external API calls server-side only)
- Frontend uses only `VITE_BACKEND_URL` to communicate with backend

#### Verification
```bash
# Verify .env is gitignored
git check-ignore backend/.env frontend/.env

# Verify no secrets in committed code
grep -r "GEMINI_API_KEY\|JIRA_API_TOKEN\|BREVO_API_KEY" --exclude-dir=node_modules .
```

### 3. Input Sanitization & Validation

**Implementation:** Joi validation schemas for all API routes

#### Route Validation Coverage

| Route Group | Validation Middleware | Schemas |
|------------|----------------------|---------|
| BRD | `brdValidation.js` | Upload, query |
| User | `userValidation.js` | Create, update, query |
| Checklist | `checklistValidation.js` | Update checklist/items, assign, status |
| Issue | `issueValidation.js` | Report issue, query issues |
| Sign-off | `signoffValidation.js` | Decision (with conditional rejection reason) |

**Example: Sign-Off Decision Validation**
```javascript
// Rejection requires reason (accountability mechanism)
{
  decision: 'approved' | 'rejected',
  rejection_reason: string (required if rejected, min 10 chars)
}
```

### 4. HTTPS / TLS Termination

**Implementation:** `nginx/nginx.conf` + `docker-compose.prod.yaml`

#### Production Setup
- Nginx reverse proxy handles TLS termination
- Modern TLS configuration (TLS 1.2+)
- Strong cipher suites
- HTTP → HTTPS redirect
- Security headers:
  - `Strict-Transport-Security` (HSTS)
  - `X-Frame-Options` (clickjacking protection)
  - `X-Content-Type-Options` (MIME sniffing protection)
  - `Content-Security-Policy` (XSS protection)

#### Certificate Options
1. **Let's Encrypt** (recommended): Free, automated
2. **Commercial CA**: Purchase from DigiCert, Sectigo, etc.
3. **Self-signed** (dev/testing only): Not suitable for production

See `nginx/README.md` for detailed setup instructions.

### 5. SQL Injection Prevention

**Status:** ✅ SECURE

#### Verification
All database queries use parameterized statements:

```javascript
// ✅ SECURE - Parameterized query
const result = await pool.query(
  'SELECT * FROM users WHERE id = $1',
  [userId]
);

// ❌ INSECURE - String concatenation (NOT USED)
// const result = await pool.query(
//   `SELECT * FROM users WHERE id = '${userId}'`
// );
```

#### Audit Results
- **0** raw string-concatenated SQL queries found
- **100%** of queries use parameterized placeholders ($1, $2, etc.)
- Query builder pattern used consistently in all model files

---

## Testing Strategy

### Pragmatic Baseline Approach

Focus on **business-rule-critical paths** over exhaustive coverage:
- State machine validation
- BR-001/BR-002 enforcement
- Gemini response parsing
- End-to-end workflow
- UI security components

### Backend Tests

#### Unit Tests (`backend/test/unit/`)

**1. State Transition Tests** (`stateTransition.test.js`)
- 20+ test cases for legal/illegal transitions
- Authorization checks (business_user vs pm_ba/admin)
- Timestamp management (completedAt)
- Edge cases (null status, unassigned items)

**2. Business Rules Tests** (`businessRules.test.js`)

**BR-001: Sign-Off Generation Guard**
- ✅ Allows: All items completed + no open issues
- ❌ Blocks: Pending, in_progress, blocked items
- ❌ Blocks: Open or assigned issues
- Returns detailed validation statistics

**BR-002: Business Owner Approval Gate**
- ✅ Allows: business_owner to approve/reject
- ❌ Blocks: pm_ba from approving (NO admin override)
- ❌ Blocks: admin from approving (NO admin override)
- Requires rejection reason when rejecting
- Rolls back checklist on rejection

**3. Gemini Parsing Tests** (`geminiParsing.test.js`)
- Valid JSON responses
- JSON wrapped in markdown fences (```json)
- Malformed JSON (retry logic)
- Missing required fields (description, source_reference)
- Empty values validation

#### Integration Tests (`backend/test/integration/`)

**BRD Workflow Test** (`brdWorkflow.test.js`)

**Full Happy Path:**
1. PM/BA uploads BRD
2. Generate checklist (mocked Gemini)
3. Assign items to business_user
4. Activate checklist
5. Business_user completes all items
6. PM/BA generates sign-off (BR-001 passes)
7. Business_owner approves (BR-002 enforcement)
8. Audit trail verification

**Issue Blocking Flow:**
1. Issue reported
2. BR-001 blocks sign-off (open issue)
3. Issue resolved
4. Sign-off generation succeeds

**Rejection Flow:**
1. Sign-off generated
2. Business_owner rejects with reason
3. Checklist rolled back to active

**BR-002 Authorization:**
- PM/BA → 403 Forbidden
- Business_user → 403 Forbidden
- Business_owner → 200 Success

### Frontend Tests

#### Component Tests (`frontend/src/test/`)

**1. RequireRole Tests** (`RequireRole.test.tsx`)
- Loading states
- Unauthenticated redirects to /login
- Error states (backend sync failure)
- Single role authorization
- Multiple roles authorization
- **BR-002 Critical:** business_owner-only access enforcement
- All 4 role types coverage

**2. Status Transition Dropdown Tests** (`StatusTransition.test.tsx`)
- Valid transitions for each state (pending, in_progress, completed, blocked, issue_raised)
- User interaction (onChange handler)
- **Comprehensive transition matrix:** 20 test cases covering all valid/invalid transitions
- State machine integrity (issue_raised never user-selectable)
- Current status always shown first

### Test Configuration

#### Backend (Jest)
```bash
# Run all tests with coverage
npm test

# Run only unit tests
npm run test:unit

# Run only integration tests
npm run test:integration

# Watch mode
npm run test:watch
```

#### Frontend (Vitest)
```bash
# Run tests
npm test

# Run with UI
npm run test:ui

# Run with coverage
npm run test:coverage
```

---

## CI/CD Pipeline

**Implementation:** `.github/workflows/ci.yml`

### Jobs

#### 1. Backend Tests & Security
- Spins up PostgreSQL and Redis services
- Runs database migrations
- Executes unit tests
- Executes integration tests
- Uploads coverage reports

#### 2. Frontend Tests
- Runs component tests
- Type checking (TypeScript)
- Linting
- Uploads coverage reports

#### 3. Security Audit
- npm audit for vulnerabilities
- Secret scanning (checks for hardcoded passwords/API keys)

#### 4. Build Verification
- Backend build check
- Frontend production build
- Verifies backend can start

#### 5. Docker Build (on main/develop)
- Builds backend Docker image
- Builds frontend Docker image
- Uses build cache for efficiency

### Trigger Events
- **Push** to `main` or `develop` branches
- **Pull requests** to `main` or `develop` branches

### Status Checks
All jobs must pass for merge approval:
- ✅ Backend tests
- ✅ Frontend tests
- ✅ Security audit
- ✅ Build verification

---

## Running Tests Locally

### Prerequisites
```bash
# Backend
cd backend
npm install

# Frontend
cd frontend
npm install
```

### Backend Tests

#### With Docker (Recommended)
```bash
# Start test database
docker-compose up -d db redis

# Run migrations
npm run migrate:up

# Run tests
npm test
```

#### Without Docker
Requires local PostgreSQL and Redis:
```bash
# Set environment variables
export DATABASE_URL=postgresql://localhost/uatpilot_test
export REDIS_URI=redis://localhost:6379

# Run migrations and tests
npm run migrate:up
npm test
```

### Frontend Tests

```bash
cd frontend

# Run all tests
npm test

# Run with UI (recommended for development)
npm run test:ui

# Run with coverage
npm run test:coverage
```

### Full CI Simulation

```bash
# Run everything that CI runs
cd backend && npm test && cd ..
cd frontend && npm test && cd ..
npm audit --audit-level=high
```

---

## Test Coverage Goals

### Priority Areas (Must Cover)

✅ **Covered:**
- State transition validation logic
- BR-001 guard clause (sign-off generation)
- BR-002 role enforcement (sign-off approval)
- Gemini response parsing/validation
- Full BRD workflow end-to-end
- RequireRole authorization component
- Status transition dropdown UI

### Non-Priority Areas

Not aiming for 100% coverage. **Deliberately excluded:**
- UI snapshot tests (not critical for business logic)
- Third-party library wrappers
- Configuration files
- Database connection code
- Logging utilities (unless they affect security)

### Coverage Targets

| Area | Target | Actual |
|------|--------|--------|
| Critical business logic | 90%+ | TBD on first run |
| Services layer | 70%+ | TBD on first run |
| Controllers | 50%+ | TBD on first run |
| UI components (critical) | 80%+ | TBD on first run |

---

## Security Audit Summary

### ✅ Completed

1. **Rate Limiting:** General + strict limits on expensive/critical endpoints
2. **Secrets Management:** Logger redaction, .env gitignored, no frontend API keys
3. **Input Validation:** Joi schemas on all routes with request bodies
4. **HTTPS/TLS:** Nginx reverse proxy with modern TLS config
5. **SQL Injection:** 100% parameterized queries

### ✅ Testing

1. **Backend Unit Tests:** State machine, BR-001/BR-002, Gemini parsing
2. **Backend Integration Tests:** Full workflow, issue blocking, rejection flow
3. **Frontend Component Tests:** RequireRole, status transitions
4. **CI Pipeline:** Automated testing on every push/PR

### 📋 Production Deployment Checklist

Before deploying to production:

- [ ] Generate real TLS certificates (Let's Encrypt or commercial CA)
- [ ] Update nginx.conf `server_name` with actual domain
- [ ] Configure firewall rules (ports 80, 443)
- [ ] Set up certificate auto-renewal (if using Let's Encrypt)
- [ ] Review and customize security headers
- [ ] Test SSL/TLS configuration (SSL Labs)
- [ ] Configure backup strategy for certificates
- [ ] Set up monitoring/alerting for certificate expiry
- [ ] Review rate limit thresholds for production traffic
- [ ] Ensure all production environment variables are set
- [ ] Run security audit: `npm audit --production`
- [ ] Test with production-like data volume

---

## Support & Maintenance

### Updating Dependencies

```bash
# Check for vulnerabilities
npm audit

# Update dependencies safely
npm update

# For major version updates, review breaking changes first
```

### Adding New Tests

When adding new features, prioritize tests for:
1. State transitions or business rules
2. External API integrations (with mocks)
3. Authorization/authentication logic
4. Data validation logic

### Monitoring Test Health

```bash
# Backend test watch mode (runs on file changes)
cd backend && npm run test:watch

# Frontend test UI (interactive)
cd frontend && npm run test:ui
```

### Common Test Failures

**"Database connection failed"**
- Ensure PostgreSQL is running
- Check DATABASE_URL environment variable

**"Redis connection failed"**
- Ensure Redis is running
- Check REDIS_URI environment variable

**"Module not found"**
- Run `npm install` in affected directory
- Check import paths are correct

---

## References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Mozilla SSL Configuration Generator](https://ssl-config.mozilla.org/)
- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [Vitest Documentation](https://vitest.dev/guide/)
- [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/)
- [Let's Encrypt Documentation](https://letsencrypt.org/docs/)

---

**Last Updated:** December 2024  
**Maintained By:** UATPilot Development Team
