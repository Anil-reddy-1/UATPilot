# FR-009 & FR-010 Implementation Summary

## AI Sign-Off Summary Generator (FR-009) and Business Owner Approval Workflow (FR-010)

This document summarizes the implementation of the sign-off generation and approval workflow with strict BR-001 and BR-002 enforcement.

---

## Backend Implementation

### 1. Signoff Model (`backend/src/models/signoffModel.js`)
Data Access Layer for the `signoffs` table with functions:
- `createSignoff()` - Create new sign-off record
- `findSignoffById()` - Get sign-off with related data (decider, checklist)
- `findSignoffsByChecklistId()` - Find all sign-offs for a checklist
- `updateSignoff()` - Update sign-off fields (status, decision, reason)

### 2. Signoff Service (`backend/src/services/signoffService.js`)

#### BR-001 Guard Implementation (CRITICAL)
```javascript
async function validateChecklistReadyForSignoff(checklistId) {
  // Query 1: ALL checklist items must be status='completed'
  // Blocked items are treated as NOT complete per BR-001
  
  // Query 2: NO issues may be status in ('open', 'assigned')
  
  // Returns: { valid: boolean, errors: string[], completionStats, issueStats }
}
```

**Key Enforcement:**
- ✅ Validation runs BEFORE Gemini API call (fail-fast to avoid costs)
- ✅ If validation fails, returns 409 Conflict with detailed error listing incomplete items and open issues
- ✅ Only proceeds to Gemini if both conditions pass

#### Sign-Off Generation Flow
```javascript
async function generateSignoffSummary(checklistId, actorId) {
  // 1. Verify checklist exists
  // 2. BR-001 GUARD - validate readiness (throws 409 if fails)
  // 3. Call Gemini with executive summary prompt:
  //    "Write a concise, non-technical executive summary confirming 
  //     this release has completed UAT. State the release name, 
  //     checklist completion count, number of issues raised and resolved 
  //     during UAT, and note there are zero outstanding items. 
  //     Do not speculate about production readiness beyond what UAT covers. 
  //     Return plain text, 150-250 words, no markdown headers."
  // 4. Store signoff with status='ready'
  // 5. Create audit log entry: 'signoff.generated'
}
```

#### BR-002 Enforcement (Business Owner Decision)
```javascript
async function approveOrRejectSignoff(signoffId, { decision, rejectionReason }, deciderId, deciderRole) {
  // 1. BR-002 CHECK: Only business_owner role allowed (redundant defense-in-depth)
  // 2. Verify signoff exists and is in 'ready' status
  // 3. Validate decision is 'approved' or 'rejected'
  // 4. REQUIRE rejection_reason if rejected (accountability mechanism)
  // 5. Update signoff with decision, decidedBy, decidedAt
  // 6. If rejected: Roll back checklist status to 'active' (needs rework)
  // 7. Create audit log entry: 'signoff.decided'
}
```

### 3. Signoff Controller (`backend/src/controller/signoffController.js`)
HTTP handlers:
- `generateSignoff()` - POST /api/v1/checklists/:id/generate-signoff (role: pm_ba, admin)
- `getSignoff()` - GET /api/v1/signoffs/:id (role: pm_ba, business_owner, admin)
- `decideSignoff()` - PATCH /api/v1/signoffs/:id/decision (role: business_owner ONLY)

### 4. Signoff Routes (`backend/src/routes/signoff.routes.js`)

**CRITICAL BR-002 ENFORCEMENT:**
```javascript
router.patch(
  '/signoffs/:id/decision',
  authenticate,
  requireRole('business_owner'), // ONLY business_owner - NO admin override
  signoffController.decideSignoff
);
```

**Why No Admin Override:**
- BR-002 states "the system must not auto-approve"
- An admin backdoor defeats this principle in spirit
- This is the ONLY human approval gate in the system
- Must remain inviolable for accountability

---

## Frontend Implementation

### 1. API Client Updates (`frontend/src/utils/api.ts`)
Added three new API methods:
```typescript
generateSignoff: (checklistId: string) => POST /api/v1/checklists/{id}/generate-signoff
getSignoff: (id: string) => GET /api/v1/signoffs/{id}
decideSignoff: (id: string, decision, rejection_reason?) => PATCH /api/v1/signoffs/{id}/decision
```

### 2. Checklist Review Updates (`frontend/src/pages/pm-ba/ChecklistReview.tsx`)

#### Generate Sign-Off Button with BR-001 Client-Side Validation
```typescript
const canGenerateSignoff = () => {
  if (!progress) return { ready: false, reason: "Loading..." };
  if (progress.total === 0) return { ready: false, reason: "No items" };
  if (progress.notCompleted > 0) {
    return {
      ready: false,
      reason: `${progress.notCompleted} item(s) not completed (details...)`
    };
  }
  return { ready: true, reason: "" };
};
```

**UI Behavior:**
- Button is **disabled** until all conditions met
- Tooltip shows **exact reason** why disabled (specific counts of incomplete items)
- Prevents user from even attempting generation until ready
- Backend still enforces BR-001 server-side (defense-in-depth)

### 3. Sign-Off Review Component (`frontend/src/pages/pm-ba/SignoffReview.tsx` & `business-owner/SignoffReview.tsx`)

#### Display Sections
1. **Status Banner** (approved/rejected with decider and timestamp)
2. **Executive Summary** (AI-generated text with model name and timestamp)
3. **Completion Statistics** (completed vs total items)
4. **Issue Statistics** (total, resolved, closed, outstanding counts + resolved issue list)
5. **Decision Controls** (business_owner only, when status='ready')

#### BR-002 Role-Based Rendering
```typescript
const canMakeDecision = () => {
  return profile?.role === "business_owner" && signoff?.status === "ready";
};

// Decision buttons ONLY render for business_owner
{canMakeDecision() && (
  <div className="card">
    <button onClick={handleApprove}>✓ Approve Sign-Off</button>
    <button onClick={() => setShowRejectModal(true)}>✕ Reject Sign-Off</button>
  </div>
)}

// Other roles see read-only message
{!isBusinessOwner && signoff.status === "ready" && (
  <div className="card">
    <p>Awaiting Business Owner Approval</p>
    <p>Only the business_owner role can approve or reject this sign-off.</p>
  </div>
)}
```

#### Rejection Modal (Accountability Mechanism)
- Opens when Reject button clicked
- **Requires non-empty rejection_reason** (enforced client-side and server-side)
- Shows character count for transparency
- Confirm button **disabled** until reason entered
- On rejection: alerts user that checklist set back to 'active' for rework

### 4. Routing (`frontend/src/App.tsx`)
Added two routes for role-based access:
```typescript
/dashboard/pm-ba/signoff/:id (pm_ba, admin)
/dashboard/business-owner/signoff/:id (business_owner, admin)
```

---

## Business Rules Enforcement Summary

### BR-001: Sign-Off Generation Gating
**Requirement:** ALL checklist items must be completed, NO issues may be open/assigned

**Enforcement Points:**
1. ✅ **Server-side guard** (primary): Runs BEFORE Gemini API call in `signoffService.generateSignoffSummary()`
2. ✅ **Client-side validation** (UX): Button disabled with tooltip explaining why in `ChecklistReview.tsx`
3. ✅ **Fail-fast on violation**: Returns 409 Conflict with detailed error message listing:
   - Incomplete items (with descriptions and statuses)
   - Open/assigned issues (with descriptions, statuses, and severities)
4. ✅ **Cost avoidance**: No API cost incurred until validation passes

### BR-002: Business Owner Sole Approval Authority
**Requirement:** Only business_owner role can approve/reject, no auto-approval

**Enforcement Points:**
1. ✅ **Route-level middleware**: `requireRole('business_owner')` - NO admin in allowed list
2. ✅ **Service-level check** (defense-in-depth): Role validation in `approveOrRejectSignoff()`
3. ✅ **Frontend rendering logic**: Decision buttons only render for business_owner role
4. ✅ **Rejection accountability**: Required rejection_reason field (client + server validation)
5. ✅ **No bypass mechanism**: Admin cannot approve/reject (would violate BR-002's spirit)
6. ✅ **Audit trail**: All decisions logged with actor, decision, reason, and timestamp

---

## Testing the Implementation

### Test BR-001 Enforcement (Sign-Off Generation Guard)

#### Test Case 1: Incomplete Items Block Generation
```bash
# Scenario: Checklist has 5 items, 3 completed, 2 pending
POST /api/v1/checklists/{id}/generate-signoff
Expected: 409 Conflict
Response: {
  "error": {
    "message": "Cannot generate sign-off: 2 checklist item(s) are not completed: ...",
    "data": {
      "completionStats": { "notCompleted": 2, "notCompletedItems": [...] }
    }
  }
}
```

#### Test Case 2: Open Issues Block Generation
```bash
# Scenario: All items completed, but 1 issue is still 'open'
POST /api/v1/checklists/{id}/generate-signoff
Expected: 409 Conflict
Response: {
  "error": {
    "message": "Cannot generate sign-off: 1 issue(s) are still open or assigned: ...",
    "data": {
      "issueStats": { "openIssues": [...] }
    }
  }
}
```

#### Test Case 3: Validation Passes, Gemini Called
```bash
# Scenario: All items completed, all issues resolved/closed
POST /api/v1/checklists/{id}/generate-signoff
Expected: 201 Created
Response: {
  "data": {
    "id": "...",
    "summaryText": "This release has successfully completed UAT...",
    "status": "ready"
  }
}
```

### Test BR-002 Enforcement (Business Owner Sole Authority)

#### Test Case 1: pm_ba Cannot Approve/Reject
```bash
# Scenario: pm_ba token attempts to approve
PATCH /api/v1/signoffs/{id}/decision
Headers: Authorization: Bearer {pm_ba_token}
Body: { "decision": "approved" }

Expected: 403 Forbidden
Response: {
  "error": {
    "message": "Forbidden. Requires one of the following roles: business_owner"
  }
}
```

#### Test Case 2: admin Cannot Approve/Reject
```bash
# Scenario: admin token attempts to approve (NO ADMIN OVERRIDE)
PATCH /api/v1/signoffs/{id}/decision
Headers: Authorization: Bearer {admin_token}
Body: { "decision": "approved" }

Expected: 403 Forbidden
Response: {
  "error": {
    "message": "Forbidden. Requires one of the following roles: business_owner"
  }
}
```

#### Test Case 3: business_owner Can Approve
```bash
# Scenario: business_owner approves sign-off
PATCH /api/v1/signoffs/{id}/decision
Headers: Authorization: Bearer {business_owner_token}
Body: { "decision": "approved" }

Expected: 200 OK
Response: {
  "data": {
    "status": "approved",
    "decidedBy": "{business_owner_id}",
    "decidedAt": "2026-08-06T10:30:00Z"
  }
}
```

#### Test Case 4: Rejection Requires Reason
```bash
# Scenario: business_owner rejects without reason
PATCH /api/v1/signoffs/{id}/decision
Headers: Authorization: Bearer {business_owner_token}
Body: { "decision": "rejected" }

Expected: 400 Bad Request
Response: {
  "error": {
    "message": "Rejection reason is required when rejecting a sign-off"
  }
}
```

#### Test Case 5: Rejection Rolls Back Checklist
```bash
# Scenario: business_owner rejects with reason
PATCH /api/v1/signoffs/{id}/decision
Body: { "decision": "rejected", "rejection_reason": "UAT coverage insufficient for payment module" }

Expected: 200 OK
Side Effect: Checklist status updated from 'active' to 'active' (for rework)
Audit Log: Entry created with decision='rejected', reason visible
```

---

## Key Design Decisions

### 1. Why BR-001 Validation Runs Before Gemini Call
**Problem:** Gemini API calls cost money and take time  
**Solution:** Fail-fast validation before any external API call  
**Benefit:** No wasted cost/time on invalid requests

### 2. Why No Admin Override for BR-002
**Problem:** BR-002 says "system must not auto-approve"  
**Reasoning:** An admin backdoor would defeat this principle in spirit  
**Decision:** ONLY business_owner can decide, no exceptions  
**Accountability:** Rejection reason required for audit trail

### 3. Why Blocked Items Count as Not Complete
**Problem:** BR-001 says "all checklist items are complete"  
**Interpretation:** A blocked item is not complete  
**Implementation:** `notCompletedItems = items.filter(i => i.status !== 'completed')`

### 4. Why Checklist Status Rollback on Rejection
**Problem:** Rejected sign-off needs to signal "needs rework"  
**Solution:** Set checklist back to 'active' status  
**Rationale:** Reuse existing enum value rather than adding new one  
**Communication:** pm_ba sees active checklist and can address rejection reason

---

## Files Modified/Created

### Backend
- ✅ `backend/src/models/signoffModel.js` (new)
- ✅ `backend/src/services/signoffService.js` (new)
- ✅ `backend/src/controller/signoffController.js` (new)
- ✅ `backend/src/routes/signoff.routes.js` (new)
- ✅ `backend/src/index.js` (modified - added signoff routes)

### Frontend
- ✅ `frontend/src/utils/api.ts` (modified - added signoff API methods)
- ✅ `frontend/src/pages/pm-ba/ChecklistReview.tsx` (modified - added Generate Sign-Off button)
- ✅ `frontend/src/pages/pm-ba/SignoffReview.tsx` (new)
- ✅ `frontend/src/pages/business-owner/SignoffReview.tsx` (new)
- ✅ `frontend/src/App.tsx` (modified - added signoff routes)

---

## Audit Trail

All significant actions are logged to `audit_logs` table:

### Sign-Off Generation
```json
{
  "action": "signoff.generated",
  "actorId": "{pm_ba_id}",
  "entityType": "signoff",
  "entityId": "{signoff_id}",
  "metadata": {
    "checklistId": "...",
    "releaseName": "...",
    "model": "gemini-2.0-flash-exp",
    "completionStats": {...},
    "issueStats": {...}
  }
}
```

### Sign-Off Decision
```json
{
  "action": "signoff.decided",
  "actorId": "{business_owner_id}",
  "entityType": "signoff",
  "entityId": "{signoff_id}",
  "metadata": {
    "decision": "rejected",
    "rejectionReason": "UAT coverage insufficient for payment module",
    "checklistId": "...",
    "releaseName": "..."
  }
}
```

---

## Summary

✅ **FR-009 Implemented:** AI sign-off summary generation with strict BR-001 enforcement  
✅ **FR-010 Implemented:** Business owner approval workflow with strict BR-002 enforcement  
✅ **BR-001 Guard:** All items completed + no open issues, validated BEFORE Gemini call  
✅ **BR-002 Enforcement:** ONLY business_owner can approve/reject, no admin override  
✅ **Accountability:** Rejection reason required, all decisions audited  
✅ **User Experience:** Clear feedback on why sign-off not ready, tooltips explain blockers  
✅ **Cost Optimization:** Fail-fast validation prevents unnecessary API calls  

The implementation is complete and ready for testing.
