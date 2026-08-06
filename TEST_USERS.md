# Test User Credentials

These are the 4 seeded test users from the database migrations (Prompt 2) for testing role-based auth flow.

## Test Users

### 1. Admin User
- **Email**: `admin@uatpilot.com`
- **Password**: _(Set in Firebase manually)_
- **Role**: `admin`
- **Dashboard**: `/dashboard/admin`
- **Access**: Full system control - user management, roles, system settings, platform analytics

### 2. PM/BA User
- **Email**: `pmba@uatpilot.com`
- **Password**: _(Set in Firebase manually)_
- **Role**: `pm_ba`
- **Dashboard**: `/dashboard/pm-ba`
- **Access**: BRD upload, checklist generation, UAT cycle management, test plan creation

### 3. Business Owner
- **Email**: `owner@uatpilot.com`
- **Password**: _(Set in Firebase manually)_
- **Role**: `business_owner`
- **Dashboard**: `/dashboard/business-owner`
- **Access**: Sign-off authority, checklist review, UAT approval workflows

### 4. Business User
- **Email**: `user@uatpilot.com`
- **Password**: _(Set in Firebase manually)_
- **Role**: `business_user`
- **Dashboard**: `/dashboard/business-user`
- **Access**: Execute assigned test cases, report issues, update checklist item status

## Setup Instructions

Before testing, ensure these users exist in both Firebase Authentication and the Postgres database:

### 1. Firebase Setup
```bash
# Create users in Firebase Console or via Firebase Admin SDK
# For each user above:
# 1. Go to Firebase Console → Authentication → Users
# 2. Click "Add User"
# 3. Enter email and password
# 4. Copy the Firebase UID for database seeding
```

### 2. Database Seeding
The users should already be seeded via migration `002_alter-users-table.js`. Verify with:

```sql
SELECT firebase_uid, email, display_name, role FROM users;
```

Expected output:
```
firebase_uid          | email                | display_name    | role
----------------------|----------------------|-----------------|----------------
<firebase_uid_1>      | admin@uatpilot.com   | Admin User      | admin
<firebase_uid_2>      | pmba@uatpilot.com    | PM BA User      | pm_ba
<firebase_uid_3>      | owner@uatpilot.com   | Business Owner  | business_owner
<firebase_uid_4>      | user@uatpilot.com    | Business User   | business_user
```

### 3. Testing Auth Flow

For each user, test the following flow:

1. **Navigate to** `http://localhost:5173/login`
2. **Sign in** with test credentials
3. **Verify redirect** to role-specific dashboard:
   - Admin → `/dashboard/admin`
   - PM/BA → `/dashboard/pm-ba`
   - Business Owner → `/dashboard/business-owner`
   - Business User → `/dashboard/business-user`
4. **Verify role badge** displays correct role in navbar
5. **Verify logout** redirects to `/login`
6. **Try accessing** another role's dashboard (should redirect to `/unauthorized`)

## Auth Flow Verification Checklist

- [ ] **Login page** renders without errors
- [ ] **Email/password** sign-in works
- [ ] **Firebase token** is sent to backend in Authorization header
- [ ] **Backend** verifies token and syncs user to Postgres
- [ ] **GET /api/users/me** returns user profile with Postgres role (not Firebase role)
- [ ] **AuthContext** exposes `{ user, role, loading, signIn, signOut }`
- [ ] **RoleBasedHome** redirects to correct dashboard based on role
- [ ] **ProtectedRoute** enforces role-based access control
- [ ] **Wrong role** redirects to `/unauthorized`
- [ ] **Unauthenticated** access redirects to `/login`
- [ ] **Sign out** clears session and redirects to `/login`

## Role-Based Access Matrix

| Role            | Own Dashboard | Other Dashboards | Admin Panel | User Management |
|-----------------|---------------|------------------|-------------|-----------------|
| business_user   | ✅            | ❌               | ❌          | ❌              |
| pm_ba           | ✅            | ❌               | ❌          | ❌              |
| business_owner  | ✅            | ❌               | ❌          | ❌              |
| admin           | ✅            | ✅ (view-only)   | ✅          | ✅              |

## Security Verification

### ✅ No Self-Service Role Selection
- New signups default to `business_user` role (per BR-002)
- Role promotion requires admin action via `PATCH /api/users/:id` with `requireRole('admin')`
- Role is sourced from Postgres (source of truth), not Firebase custom claims

### ✅ Session Cache with Redis
- Verified token → user record mappings cached for 5 minutes
- Cache invalidated on role changes to prevent stale authorization
- App continues working if Redis is down (hits Postgres directly)

### ✅ First-Login Provisioning
- Firebase-authenticated users without Postgres record are auto-created
- Default role: `business_user` (never auto-assigned privileged roles)
- Profile sync happens automatically via `api.syncUser()` in AuthContext

## Common Issues

### Issue: "Account Setup Failed" error
**Cause**: Backend `/api/users/me` or `/api/users/sync` endpoint failing

**Fix**:
1. Check backend is running on `http://localhost:4001`
2. Verify `VITE_BACKEND_URL` in frontend `.env`
3. Check browser console for specific error message
4. Verify Firebase service account credentials in backend `.env`

### Issue: Redirect loop between login and dashboard
**Cause**: `onAuthStateChanged` firing before profile sync completes

**Fix**: Already handled by `loading` state in AuthContext - verify `loading` is properly checked in components

### Issue: Role doesn't update after admin changes it
**Cause**: Redis session cache still has old role

**Fix**: Already handled - `invalidateSessionsByUserId()` called on role change. User just needs to refresh or wait for 5-minute cache TTL.

### Issue: Google Sign-In shows "unauthorized-domain" error
**Cause**: Localhost not added to Firebase Authorized Domains

**Fix**:
1. Go to Firebase Console → Authentication → Settings → Authorized Domains
2. Add `localhost` to the list
3. Try Google sign-in again

## Environment Variables Required

### Backend `.env`
```env
# Database
DB_USER_NAME=postgres
DB_HOST=localhost
DB_PORT=5432
DATABASE_NAME=uatpilot
DB_PASS=your_password

# Redis
REDIS_URI=redis://localhost:6379

# Firebase Admin SDK
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk@your-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Server
PORT=4001
NODE_ENV=development
```

### Frontend `.env`
```env
# Backend API
VITE_BACKEND_URL=http://localhost:4001

# Firebase Client SDK
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abcdef
```

## Next Steps

After verifying all 4 test users can log in and reach their correct dashboards:

1. ✅ **Prompt 7 Complete**: Auth integration verified
2. 🔜 **Prompt 8**: Build BRD upload form on PM/BA dashboard
3. 🔜 **Prompt 9**: Implement Gemini checklist generation
4. 🔜 **Prompt 10+**: Build remaining features (assignments, sign-offs, Jira sync)
