# BRD API Reference

## Base URL
```
http://localhost:4001/api/v1/brds
```

## Authentication
All endpoints require Firebase ID token in Authorization header:
```
Authorization: Bearer {firebase_id_token}
```

---

## Endpoints

### 1. Upload BRD

**POST** `/api/v1/brds`

**Roles**: `pm_ba`, `admin`

**Content-Type**: `multipart/form-data`

**Form Fields**:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| file | File | Yes | BRD file (.pdf, .docx, .txt, .md) |
| title | String | Yes | BRD title (1-255 chars) |
| release_name | String | Yes | Release name (1-255 chars) |

**Success Response** (201 Created):
```json
{
  "data": {
    "id": "uuid",
    "title": "User Authentication Requirements",
    "originalFilename": "requirements.pdf",
    "storagePath": "/path/to/1733459876_requirements.pdf",
    "rawText": "Extracted text...",
    "uploadedBy": "user-uuid",
    "releaseName": "Sprint 23",
    "status": "uploaded",
    "createdAt": "2026-08-05T12:00:00Z",
    "updatedAt": "2026-08-05T12:00:00Z"
  },
  "message": "BRD uploaded and processed successfully"
}
```

**Error Responses**:
- **400 Bad Request**: Invalid file type, size, or missing fields
- **422 Unprocessable Entity**: File uploaded but text extraction failed
- **403 Forbidden**: User doesn't have required role

**Example cURL**:
```bash
curl -X POST http://localhost:4001/api/v1/brds \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "file=@requirements.pdf" \
  -F "title=User Authentication Requirements" \
  -F "release_name=Sprint 23"
```

---

### 2. List BRDs

**GET** `/api/v1/brds`

**Roles**: `pm_ba`, `business_owner`, `admin`

**Query Parameters**:
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| page | Number | 1 | Page number (min: 1) |
| limit | Number | 10 | Results per page (1-100) |
| status | String | - | Filter by status (uploaded, processing, processed, failed) |
| release_name | String | - | Filter by release name (case-insensitive partial match) |

**Success Response** (200 OK):
```json
{
  "data": [
    {
      "id": "uuid",
      "title": "User Authentication Requirements",
      "originalFilename": "requirements.pdf",
      "storagePath": "/path/to/file.pdf",
      "rawText": null,
      "uploadedBy": "user-uuid",
      "releaseName": "Sprint 23",
      "status": "uploaded",
      "createdAt": "2026-08-05T12:00:00Z",
      "updatedAt": "2026-08-05T12:00:00Z",
      "uploader": {
        "id": "user-uuid",
        "email": "pmba@uatpilot.com",
        "displayName": "PM BA User"
      }
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1,
  "message": "BRDs retrieved successfully"
}
```

**Example cURL**:
```bash
curl -X GET "http://localhost:4001/api/v1/brds?page=1&limit=10&status=uploaded" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

### 3. Get Single BRD

**GET** `/api/v1/brds/:id`

**Roles**: `pm_ba`, `business_owner`, `admin`

**URL Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| id | UUID | Yes | BRD ID |

**Success Response** (200 OK):
```json
{
  "data": {
    "id": "uuid",
    "title": "User Authentication Requirements",
    "originalFilename": "requirements.pdf",
    "storagePath": "/path/to/1733459876_requirements.pdf",
    "rawText": "Full extracted text from PDF here...",
    "uploadedBy": "user-uuid",
    "releaseName": "Sprint 23",
    "status": "uploaded",
    "createdAt": "2026-08-05T12:00:00Z",
    "updatedAt": "2026-08-05T12:00:00Z",
    "uploader": {
      "id": "user-uuid",
      "email": "pmba@uatpilot.com",
      "displayName": "PM BA User"
    }
  },
  "message": "BRD retrieved successfully"
}
```

**Error Responses**:
- **404 Not Found**: BRD with specified ID doesn't exist
- **403 Forbidden**: User doesn't have required role

**Example cURL**:
```bash
curl -X GET "http://localhost:4001/api/v1/brds/123e4567-e89b-12d3-a456-426614174000" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

### 4. Delete BRD

**DELETE** `/api/v1/brds/:id`

**Roles**: `admin` only

**URL Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| id | UUID | Yes | BRD ID |

**Success Response** (200 OK):
```json
{
  "data": null,
  "message": "BRD deleted successfully"
}
```

**Error Responses**:
- **404 Not Found**: BRD with specified ID doesn't exist
- **403 Forbidden**: User is not an admin

**Example cURL**:
```bash
curl -X DELETE "http://localhost:4001/api/v1/brds/123e4567-e89b-12d3-a456-426614174000" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## Status Enum Values

| Status | Description |
|--------|-------------|
| `uploaded` | BRD file uploaded and text extracted successfully |
| `processing` | BRD is being processed (checklist generation in progress) |
| `processed` | Checklist has been generated from this BRD |
| `failed` | Text extraction or processing failed |

---

## File Type Support

### Allowed Extensions
- `.pdf` - PDF documents
- `.docx` - Microsoft Word documents
- `.txt` - Plain text files
- `.md` - Markdown files

### Maximum File Size
10 MB (10,485,760 bytes)

### Text Extraction
- **PDF**: Uses `pdf-parse` library
- **DOCX**: Uses `mammoth` library
- **TXT/MD**: Direct UTF-8 file read

---

## Error Codes

### 400 Bad Request
- Missing required field (file, title, release_name)
- Invalid file type (not .pdf, .docx, .txt, or .md)
- File size exceeds 10MB
- Invalid query parameters

**Example**:
```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "Invalid file type. Allowed types: PDF (.pdf), Word (.docx), Text (.txt), Markdown (.md). Got: .exe"
  }
}
```

### 422 Unprocessable Entity
- File uploaded successfully but text extraction failed
- BRD record created with `status='failed'`
- Includes BRD ID for reference

**Example**:
```json
{
  "error": {
    "code": "EXTRACTION_FAILED",
    "message": "BRD uploaded but text extraction failed: PDF appears to be empty or contains no extractable text. BRD ID: 123e4567-e89b-12d3-a456-426614174000"
  }
}
```

### 403 Forbidden
- User doesn't have required role for the endpoint

**Example**:
```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Forbidden. Requires one of the following roles: pm_ba, admin"
  }
}
```

### 404 Not Found
- BRD with specified ID doesn't exist

**Example**:
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "BRD not found"
  }
}
```

---

## Rate Limiting

No rate limiting is currently implemented. Consider adding rate limiting in production:
- 100 requests per 15 minutes per user (general)
- 10 file uploads per hour per user (upload endpoint)

---

## Projects

Every BRD belongs to a project. `POST /api/v1/brds` requires a `project_id` field (multipart), and you must be that project's PM or an admin. `GET /api/v1/brds` returns only BRDs in projects you can see and accepts `?project_id=`; each BRD includes `projectId`, `projectName` and `checklistId`. Requests for a BRD in a project you can't see return **404**.

`PATCH /api/v1/brds/:id/project` with `{ "project_id": "<uuid>" }` moves a BRD (you must manage both projects). Items assigned to testers who aren't members of the target project are unassigned; the response lists `unassignedItemIds`.

---

## Storage

### File Storage Location
When Cloudinary is configured (`CLOUDINARY_*` env vars), files are private raw assets under `uatpilot/brds/` and `storage_path` is `cloudinary:<public_id>`. Otherwise:
```
backend/uploads/brds/
```

### Filename Format
```
{timestamp}_{sanitized_basename}.{ext}

Example: 1733459876_user_auth_requirements.pdf
```

### Database Record
- `storage_path`: Full path to file on disk
- `original_filename`: User's original filename
- `raw_text`: Extracted text content (nullable)

---

## Next Steps (Prompt 9)

The following endpoint will be added in Prompt 9:

### Generate Checklist (Coming Soon)

**POST** `/api/v1/brds/:id/generate-checklist`

**Roles**: `pm_ba`, `admin`

Generates a UAT checklist from BRD using Gemini AI.
