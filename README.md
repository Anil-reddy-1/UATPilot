# UATPilot - AI-Powered UAT Coordination & Sign-Off Assistant

UATPilot is an AI-powered system that transforms Business Requirement Documents (BRDs) into business-readable UAT checklists, automates stakeholder coordination, tracks UAT progress in real-time, and generates audit-ready sign-off documentation.

---

## Overview

**Problem:** Business users struggle to interpret technical QA test cases. Project Managers spend excessive time chasing stakeholders for UAT status. UAT issues get mixed with QA defects. Approvals happen via email or verbal confirmation with poor traceability.

**Solution:** UATPilot uses Google Gemini AI to convert BRDs into business-friendly checklists, automates reminder notifications, separates UAT issues from QA defects in Jira, and generates AI-assisted sign-off summaries for auditable business approvals.

---

## Key Features

✅ **AI-Generated UAT Checklists** - Converts technical BRDs into detailed, business-readable multi-line validation steps  
✅ **Real-Time Progress Tracking** - Monitor checklist completion across all stakeholders  
✅ **Automated Reminders** - Email notifications before UAT deadlines  
✅ **Jira Integration** - UAT issues tagged distinctly from QA defects  
✅ **Sign-Off Workflow** - AI-generated summaries with human approval gate  
✅ **Complete Audit Trail** - Full history of approvals, timestamps, and changes  
✅ **Role-Based Access Control** - Four distinct user roles with appropriate permissions  
✅ **Modern & Responsive UI** - Built with Tailwind CSS and Radix UI for an intuitive user experience  
✅ **Strict Traceability** - Direct source references link each UAT test back to the original BRD text

---

## System Architecture

### Tech Stack

#### Frontend
- **React 18** with TypeScript
- **Vite** - Build tool and dev server
- **React Router** - Client-side routing
- **Tailwind CSS** + **shadcn/ui** - Modern UI components
- **Firebase Authentication** - User authentication

#### Backend
- **Node.js 18** with Express
- **PostgreSQL 15** - Primary database
- **Redis 7** - Caching and session management
- **Firebase Admin SDK** - Token verification
- **Winston** - Structured logging
- **Joi** - Request validation

#### AI & Integrations
- **Google Gemini AI** (`gemini-2.5-flash`) - Checklist generation and analysis
- **Jira REST API** - Issue creation and synchronization
- **Brevo (Sendinblue)** - Email notifications

#### Infrastructure
- **Docker** & **Docker Compose** - Containerization
- **Nginx** - Reverse proxy and TLS termination
- **Let's Encrypt** - SSL certificates (production)

---

## User Roles

UATPilot supports four distinct roles, each with specific responsibilities:

### 1. 🧑‍💼 Business User
**Responsibilities:**
- Execute assigned UAT checklist items
- Update task status (Pending → In Progress → Completed/Blocked)
- Provide testing evidence and comments
- Report issues discovered during UAT

**Permissions:**
- View and update assigned checklist items only
- Report UAT issues
- View linked Jira issues

---

### 2. 📊 PM / BA (Project Manager / Business Analyst)
**Responsibilities:**
- Upload Business Requirement Documents (BRDs)
- Generate AI-powered UAT checklists
- Assign checklist items to Business Users
- Monitor UAT progress across all releases
- Generate sign-off summaries when testing is complete
- Review and manage UAT issues

**Permissions:**
- Upload and manage BRDs
- Generate and edit checklists
- Assign tasks to Business Users
- View all checklists and progress
- Generate sign-off requests
- View all UAT issues

---

### 3. ✅ Business Owner
**Responsibilities:**
- Review UAT progress (read-only)
- Review AI-generated sign-off summaries
- Provide final approval or rejection for releases
- Ensure UAT meets business acceptance criteria

**Permissions:**
- View all checklists (read-only)
- View sign-off summaries
- Approve or reject releases
- View audit logs for releases

**Note:** Business Owners do NOT modify checklists or assign tasks—their role focuses exclusively on final approval decisions.

---

### 4. ⚙️ Admin
**Responsibilities:**
- Manage all user accounts and role assignments
- Configure system integrations (Jira, Gemini, Brevo)
- View platform-wide analytics
- Access complete audit logs
- System configuration and maintenance

**Permissions:**
- Full system access
- User management (create, update, delete, role assignment)
- View and manage all resources
- Configure API integrations
- Access all audit logs

---

## Projects & Access

Every BRD belongs to a **project** (one client app).

- **Who sees what:** a project is visible only to its **PM** (whoever created it), the testers and business owners the PM adds as **members**, and admins. Everyone else gets "not found" for its BRDs, checklists, issues, sign-offs, stats and audit entries.
- **Membership:** removing a member unassigns their open items in that project and tells the PM. Only project members can be assigned items or added to groups.
- **Changing PM:** only an admin can hand a project to another PM; the previous PM loses access.
- **Existing data:** BRDs created before projects existed were placed in one "Unassigned — <uploader>" project per uploader. Open it and use **Move** on each BRD.

### Checklist changes and sign-off

- PMs can **add**, **edit** (description, BRD reference, due date, group) and **delete** items. Testers change only status, comment and evidence.
- Editing an assigned item notifies the tester in-app at once and by **one combined email per 5 minutes**. A passed item goes back to "Not started" for retesting.
- While a sign-off is **waiting for approval**, any change withdraws it (with the reason) and tells the business owners. Once **approved**, the checklist is locked.
- Approval re-checks that every item passed and no issue is open. Only one sign-off can be in progress per checklist.
- A PM can **resolve an issue manually** with a note (e.g. when Jira is down); failed Jira creations retry every 30 minutes.

### Jira webhooks

Jira sends status changes to `POST /api/v1/webhooks/jira` (signed with `JIRA_WEBHOOK_SECRET`), so resolutions, reopens and deletions reach UATPilot within seconds. A reopened issue blocks sign-off again; a deleted Jira ticket leaves the UAT issue open for the PM to resolve. A check every 6 hours catches anything a webhook missed. Setup steps are in [DEPLOY.md](./DEPLOY.md#jira-webhook-setup) and on the admin **Integrations** page.

### File storage

BRD files are stored privately in **Cloudinary** when `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` are set, otherwise on local disk under `backend/uploads/brds`.

---

## Core Workflow

UATPilot follows a structured workflow from BRD upload to business approval:

### 1️⃣ BRD Upload & Checklist Generation
```
PM/BA → Uploads BRD (PDF/DOCX/TXT/MD)
      → Gemini AI analyzes document
      → Generates business-readable checklist
      → PM/BA reviews and edits checklist items
      → PM/BA finalizes checklist (status: draft → active)
```

### 2️⃣ Assignment & Execution
```
PM/BA → Assigns checklist items to Business Users
      → Sets optional due dates

Business User → Receives assigned tasks
              → Updates status: Pending → In Progress → Completed
              → Adds comments and testing evidence
              → Reports issues if found
```

### 3️⃣ Progress Monitoring
```
Real-time tracking:
- Completion percentage per release
- Status breakdown (Pending, In Progress, Completed, Blocked)
- Overdue task alerts
- Issue counts and severity
```

### 4️⃣ Automated Reminders
```
System → Monitors checklist due dates
       → Sends email reminders via Brevo before deadlines
       → Reduces manual PM/BA follow-up effort
```

### 5️⃣ Issue Reporting & Jira Integration
```
Business User → Reports issue during UAT
              → Provides description and severity

System → Creates Jira ticket automatically
       → Tags with UAT-specific label (e.g., "uat-origin")
       → Links issue to checklist item
       → Monitors resolution status
```

### 6️⃣ Sign-Off Generation (BR-001 Enforced)
```
PM/BA → Requests sign-off generation

System → Validates business rule BR-001:
         ✓ All checklist items must be completed
         ✓ All UAT issues must be resolved
       → If validation passes:
         → Gemini AI generates sign-off summary
         → Includes completion statistics
         → Includes issue resolution history
       → If validation fails:
         → Blocks sign-off generation
         → Shows pending items/issues
```

### 7️⃣ Business Approval (Human Decision)
```
Business Owner → Reviews AI-generated sign-off summary
               → Reviews completion evidence
               → Makes final decision:
                 ✅ Approve → Release proceeds
                 ❌ Reject → Provide rejection reason
```

### 8️⃣ Audit Logging
```
System → Records ALL actions with timestamps:
         - Checklist completions
         - Issue status changes
         - Approval decisions
         - User actions
       → Provides complete audit trail
       → Supports compliance requirements
```

---

## Business Rules

### BR-001: Sign-Off Generation Gate
A sign-off summary can ONLY be generated when:
1. **All checklist items are marked as "completed"** (no pending, in_progress, blocked, or issue_raised items remain)
2. **All UAT-tagged Jira issues are resolved** (no open UAT issues)

This rule is enforced server-side to prevent premature approvals.

### BR-002: Human Approval Requirement
Final release approval MUST be performed by a Business Owner. The system does NOT auto-approve releases under any circumstances.

### BR-003: UAT Issue Separation
All business-reported UAT issues MUST be tagged distinctly in Jira (default label: `uat-origin`) to separate them from QA defects.

---

## Getting Started

### Prerequisites

- **Docker** 20.10+ and **Docker Compose** 2.0+
- **Node.js** 18+ (for local development)
- **Firebase project** (for authentication)
- **Google AI Studio API key** (for Gemini AI)
- **Jira instance** (for issue tracking)
- **Brevo account** (for email notifications)

### Quick Start (Development)

```bash
# 1. Clone repository
git clone <repository-url>
cd uatpilot

# 2. Configure environment
cp .env.example .env
# Edit .env and fill in all required values

# 3. Start development environment
docker compose up -d

# 4. Run database migrations
docker compose exec api npm run migrate:up

# 5. Seed first admin user
docker compose exec api npm run seed

# 6. Access application
# Frontend: http://localhost:5173
# Backend:  http://localhost:5000
```

### Production Deployment

For production deployment with multi-stage builds, nginx, and TLS:

📖 **See [DEPLOY.md](./DEPLOY.md) for complete production deployment instructions**

Key production steps:
1. Generate TLS certificates (Let's Encrypt recommended)
2. Configure environment variables
3. Run database migrations
4. Create first admin user
5. Deploy with `docker compose -f docker-compose.prod.yaml up -d`

---

## Project Structure

```
uatpilot/
├── backend/                    # Node.js + Express API
│   ├── src/
│   │   ├── config/            # Configuration (DB, Redis, Firebase)
│   │   ├── controller/        # Request handlers
│   │   ├── middleware/        # Auth, validation, error handling
│   │   ├── models/            # Database models
│   │   ├── routes/            # API route definitions
│   │   ├── services/          # Business logic (Gemini, Jira, Brevo)
│   │   └── utils/             # Utilities (logger, error classes)
│   ├── migrations/            # Database migration files
│   ├── scripts/               # Admin scripts (migrate, seed)
│   ├── DockerFile             # Development Dockerfile
│   ├── Dockerfile.prod        # Multi-stage production Dockerfile
│   └── package.json
│
├── frontend/                   # React + TypeScript SPA
│   ├── src/
│   │   ├── components/        # Reusable UI components
│   │   ├── pages/             # Page components by role
│   │   │   ├── business-user/ # Business User pages
│   │   │   ├── pm-ba/         # PM/BA pages
│   │   │   ├── business-owner/# Business Owner pages
│   │   │   └── admin/         # Admin pages
│   │   ├── context/           # React Context (Auth)
│   │   ├── hooks/             # Custom React hooks
│   │   ├── utils/             # API client and utilities
│   │   └── App.tsx            # Main app with routing
│   ├── DockerFile             # Development Dockerfile
│   ├── Dockerfile.prod        # Multi-stage production Dockerfile (Vite build + nginx)
│   └── package.json
│
├── nginx/                      # Nginx reverse proxy configuration
│   ├── nginx.conf             # Nginx config with TLS termination
│   ├── certs/                 # TLS certificates
│   └── logs/                  # Nginx access/error logs
│
├── docker-compose.yaml         # Development environment
├── docker-compose.prod.yaml    # Production environment (multi-stage builds)
├── .env.example                # Environment variables template
├── DEPLOY.md                   # Production deployment guide
└── README.md                   # This file
```

---

## API Documentation

Complete API reference available in [backend/BRD_API_REFERENCE.md](./backend/BRD_API_REFERENCE.md)

### Key Endpoints

#### Projects
- `GET /api/v1/projects` - Projects you can see, with progress counts
- `POST /api/v1/projects` - Create a project (PM/admin; you become its PM)
- `GET /api/v1/projects/:id` - Project with BRDs grouped by release
- `PATCH /api/v1/projects/:id` - Rename/describe (PM); `pm_id` (admin only)
- `GET|POST /api/v1/projects/:id/members`, `DELETE /api/v1/projects/:id/members/:userId`
- `PATCH /api/v1/brds/:id/project` - Move a BRD to another project

#### Checklist items, groups, issues
- `POST /api/v1/checklists/:id/items` - Add an item (PM)
- `PATCH /api/v1/checklist-items/:id` - Edit item content (PM only)
- `/api/v1/checklists/:id/groups`, `/api/v1/checklist-groups/*` - Groups
- `PATCH /api/v1/issues/:id/status` - Resolve/close with `resolution_note` (PM)

#### Authentication
- `POST /api/users/sync` - Sync Firebase user to database
- `GET /api/users/me` - Get current user profile

#### BRDs & Checklists
- `POST /api/v1/brds` - Upload BRD file
- `GET /api/v1/brds` - List all BRDs
- `POST /api/v1/brds/:id/generate-checklist` - Generate AI checklist
- `GET /api/v1/checklists/:id` - Get checklist with items
- `PATCH /api/v1/checklist-items/:id/assign` - Assign item to user
- `PATCH /api/v1/checklist-items/:id/status` - Update item status

#### Issues
- `POST /api/v1/checklist-items/:id/issues` - Report UAT issue
- `GET /api/v1/issues` - List all issues
- `GET /api/v1/issues/:id` - Get issue details

#### Sign-Offs
- `POST /api/v1/checklists/:id/generate-signoff` - Generate sign-off summary
- `GET /api/v1/signoffs/:id` - Get sign-off details
- `PATCH /api/v1/signoffs/:id/decision` - Approve/reject sign-off

#### Audit Logs
- `GET /api/v1/audit-logs` - List audit logs with filters

---

## Environment Variables

See `.env.example` for complete list. Key variables:

| Category | Variables |
|----------|-----------|
| **Database** | `DATABASE_URL`, `DB_USER_NAME`, `DB_PASS`, `DATABASE_NAME` |
| **Redis** | `REDIS_URI`, `REDIS_PASSWORD` |
| **Firebase** | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `VITE_FIREBASE_*` |
| **Gemini AI** | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| **Jira** | `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_PROJECT_KEY` |
| **Brevo** | `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` |

⚠️ **Never commit `.env` files to version control**

---

## Development

### Running Locally

```bash
# Start all services
docker compose up -d

# View logs
docker compose logs -f

# Run migrations
docker compose exec api npm run migrate:up

# Access containers
docker compose exec api sh
docker compose exec db psql -U postgres -d uatpilot

# Stop services
docker compose down
```

### Testing

Integration tests need a real Postgres. With the dev stack running:

```bash
docker compose exec -T db createdb -U postgres uatpilot_test
cd backend
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/uatpilot_test npm test
```

Frontend tests: `cd frontend && npx vitest --run`. On Windows, run them from an upper-case drive path (`E:\UATPilot\frontend`); a lower-case `e:\` path makes Vitest load twice and fail with "failed to find the current suite".

```bash
# Run all tests
docker compose exec api npm test

# Run unit tests only
docker compose exec api npm run test:unit

# Run integration tests only
docker compose exec api npm run test:integration

# Watch mode
docker compose exec api npm run test:watch
```

### Database Migrations

```bash
# Run migrations
docker compose exec api npm run migrate:up

# Rollback last migration
docker compose exec api npm run migrate:down

# Redo last migration
docker compose exec api npm run migrate:redo
```

---

## Monitoring & Logs

### Application Logs

```bash
# Backend logs (Winston structured logging)
docker compose logs -f api

# Frontend logs (Vite dev server)
docker compose logs -f web

# Nginx logs
docker compose logs -f nginx

# Database logs
docker compose logs -f db
```

### Health Endpoints

```bash
# Backend health check
curl http://localhost:5000/api/v1/health

# Database connectivity
docker compose exec api node -e "require('./src/config/db').query('SELECT NOW()')"

# Redis connectivity
docker compose exec redis redis-cli ping
```

---

## Security

- **Authentication:** Firebase Authentication with JWT token verification
- **Authorization:** Role-based access control (RBAC) enforced on all endpoints
- **TLS/SSL:** Nginx handles TLS termination in production
- **Secrets Management:** Environment variables (never hardcoded)
- **SQL Injection Prevention:** Parameterized queries with `pg`
- **XSS Prevention:** React escapes output by default
- **Rate Limiting:** Express rate limiter on all API routes
- **CORS:** Configured to allow only trusted origins
- **Container Security:** Non-root users, minimal base images (Alpine)

---

## Backup & Restore

### Automated Backups

```bash
# Database backup
docker compose exec -T db pg_dump -U postgres -d uatpilot | gzip > backup_$(date +%Y%m%d).sql.gz

# Redis backup
docker compose exec redis redis-cli BGSAVE
docker compose exec redis cat /data/dump.rdb > dump.rdb
```

### Restore

```bash
# Restore database
gunzip -c backup_YYYYMMDD.sql.gz | docker compose exec -T db psql -U postgres -d uatpilot

# Restore Redis
docker compose exec -i redis redis-cli --pipe < dump.rdb
```

See [DEPLOY.md](./DEPLOY.md) for complete backup procedures.

---

## Troubleshooting

### Common Issues

**Database connection failed:**
```bash
# Check database is running
docker compose ps db
docker compose logs db

# Test connection
docker compose exec api node -e "const { Pool } = require('pg'); new Pool().query('SELECT NOW()').then(console.log)"
```

**Redis connection failed:**
```bash
# Check Redis is running
docker compose ps redis
docker compose exec redis redis-cli ping
```

**Gemini API errors:**
```bash
# Verify API key is set
docker compose exec api node -e "console.log(process.env.GEMINI_API_KEY ? 'Set' : 'Not set')"

# Test API call
curl -H "Content-Type: application/json" \
  -d '{"contents":[{"parts":[{"text":"Hello"}]}]}' \
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=YOUR_API_KEY"
```

**Frontend build errors:**
```bash
# Clear cache and rebuild
docker compose build --no-cache web
docker compose up -d web
```

See [DEPLOY.md](./DEPLOY.md) for more troubleshooting guidance.

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

[Specify License Here - e.g., MIT, Apache 2.0]

---

## Support

- **Documentation:** [DEPLOY.md](./DEPLOY.md), [backend/BRD_API_REFERENCE.md](./backend/BRD_API_REFERENCE.md)
- **Issues:** Open an issue on GitHub
- **Email:** [Your contact email]

---

## Acknowledgments

- **Google Gemini AI** - AI-powered checklist generation
- **Firebase** - Authentication infrastructure
- **Jira** - Issue tracking integration
- **Brevo** - Email notification service
- **shadcn/ui** - Beautiful UI components
- **Open Source Community** - All the amazing tools that made this possible

---

**Last Updated:** 2026-08-10  
**Version:** 1.0.0
