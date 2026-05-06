# Stage 1: Notification System REST API Design

## Objective
Design REST API endpoints for a campus notification platform where logged-in students receive Placement, Event, and Result notifications with real-time delivery support.

## Core Actions
1. Create a notification for a specific student
2. Broadcast a notification to multiple students (filtered)
3. Fetch notifications for the logged-in student
4. Mark one or more notifications as read
5. Get unread notification count
6. Receive notifications in real time

## API Standards
- **Base URL:** `/api/v1`
- **Authentication:** `Authorization: Bearer <JWT_TOKEN>`
- **Content Type:** `application/json`

## Notification Schema
```json
{
  "id": "string (uuid)",
  "studentId": "string (uuid)",
  "category": "PLACEMENT | EVENT | RESULT",
  "title": "string",
  "message": "string",
  "priority": "HIGH | MEDIUM | LOW",
  "isRead": "boolean",
  "createdAt": "ISO-8601 timestamp",
  "readAt": "ISO-8601 timestamp | null"
}
```

## REST Endpoints

### 1. Create Notification (Single Student)
**Endpoint:** `POST /api/v1/notifications`

**Request Headers:**
```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

**Request Body:**
```json
{
  "studentId": "550e8400-e29b-41d4-a716-446655440000",
  "category": "PLACEMENT",
  "title": "NVIDIA Hiring Drive",
  "message": "Applications open until 8 PM",
  "priority": "HIGH"
}
```

**Response (201 Created):**
```json
{
  "status": "success",
  "data": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "studentId": "550e8400-e29b-41d4-a716-446655440000",
    "category": "PLACEMENT",
    "title": "NVIDIA Hiring Drive",
    "message": "Applications open until 8 PM",
    "priority": "HIGH",
    "isRead": false,
    "createdAt": "2026-05-06T10:15:00Z",
    "readAt": null
  }
}
```

### 2. Broadcast Notification
**Endpoint:** `POST /api/v1/notifications/broadcast`

**Request Headers:**
```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

**Request Body:**
```json
{
  "departments": ["CSE", "ECE"],
  "category": "EVENT",
  "title": "Tech Fest 2026",
  "message": "Register before Friday 6 PM",
  "priority": "MEDIUM"
}
```

**Response (202 Accepted):**
```json
{
  "status": "success",
  "data": {
    "campaignId": "770e8400-e29b-41d4-a716-446655440002",
    "status": "QUEUED",
    "estimatedRecipients": 5000
  }
}
```

### 3. List Notifications
**Endpoint:** `GET /api/v1/notifications?limit=20&offset=0`

**Request Headers:**
```
Authorization: Bearer <JWT_TOKEN>
Accept: application/json
```

**Response (200 OK):**
```json
{
  "status": "success",
  "data": [
    {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "category": "PLACEMENT",
      "title": "NVIDIA Hiring Drive",
      "message": "Applications open until 8 PM",
      "priority": "HIGH",
      "isRead": false,
      "createdAt": "2026-05-06T10:15:00Z"
    }
  ],
  "pagination": {
    "limit": 20,
    "offset": 0,
    "total": 42
  }
}
```

### 4. Mark Notifications as Read
**Endpoint:** `PATCH /api/v1/notifications/read`

**Request Headers:**
```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

**Request Body:**
```json
{
  "notificationIds": [
    "660e8400-e29b-41d4-a716-446655440001",
    "770e8400-e29b-41d4-a716-446655440003"
  ]
}
```

**Response (200 OK):**
```json
{
  "status": "success",
  "data": {
    "updatedCount": 2,
    "updatedAt": "2026-05-06T10:20:00Z"
  }
}
```

### 5. Get Unread Count
**Endpoint:** `GET /api/v1/notifications/unread-count`

**Request Headers:**
```
Authorization: Bearer <JWT_TOKEN>
Accept: application/json
```

**Response (200 OK):**
```json
{
  "status": "success",
  "data": {
    "unreadCount": 14
  }
}
```

## Real-Time Notification Mechanism

### WebSocket
- **Endpoint:** `GET /api/v1/notifications/ws` (WebSocket upgrade)
- **Authentication:** Bearer token in query parameter: `?token=<JWT_TOKEN>`
- **Server Event Format:**
```json
{
  "event": "notification.created",
  "data": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "category": "PLACEMENT",
    "title": "New Opportunity",
    "message": "Check your notifications",
    "priority": "HIGH",
    "createdAt": "2026-05-06T10:15:00Z"
  }
}
```

### Server-Sent Events (SSE) Fallback
- **Endpoint:** `GET /api/v1/notifications/stream`
- **Headers:** `Accept: text/event-stream`
- **Response:** `Content-Type: text/event-stream`

---

# Stage 2: Database Design & Persistence

## Database Choice: PostgreSQL
**Why PostgreSQL?**
- Structured schema with strong consistency (ACID compliance)
- Native UUID support for IDs
- JSON support for flexible metadata
- Full-text search for notification content
- Reliable for transactional operations (marking read)
- Excellent indexing and query optimization

## Database Schema

### Table: notifications
```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL,
  category VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  priority VARCHAR(10) NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMP NULL,
  created_by UUID NOT NULL
);

CREATE INDEX idx_student_id ON notifications(student_id);
CREATE INDEX idx_created_at ON notifications(created_at DESC);
CREATE INDEX idx_is_read ON notifications(is_read);
CREATE INDEX idx_student_created ON notifications(student_id, created_at DESC);
```

### Table: broadcast_campaigns
```sql
CREATE TABLE broadcast_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  priority VARCHAR(10) NOT NULL,
  departments TEXT[] NOT NULL,
  recipient_count INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_by UUID NOT NULL
);

CREATE INDEX idx_campaign_created ON broadcast_campaigns(created_at DESC);
```

## Scaling Problems & Solutions

### Problems at Scale:
- High read volume (students fetching notifications)
- Large result sets (pagination overhead)
- Slow unread count queries
- Storage grows with time

### Solutions:
1. **Indexing:** Use composite indexes on (student_id, is_read, created_at)
2. **Partitioning:** Partition by student_id or date range
3. **Caching:** Cache unread count in Redis per student
4. **Archiving:** Move old read notifications to archive table
5. **Denormalization:** Store unread count separately for fast lookup

## Caching Strategy
- Cache unread count per student in Redis with 5-min TTL
- Invalidate on mark-read operations
- Cache frequently accessed notifications in application layer

---

# Stage 3: Query Performance & Optimization

## Problem Query Analysis
```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

### Is it Accurate? 
**Partially.** It returns unread notifications but:
- Selects all columns (*) - wasteful, return only needed columns
- No LIMIT clause - may return thousands of rows
- For API pagination, needs LIMIT and OFFSET

### Why is it Slow?

**At 5,000,000 notifications with 50,000 students:**

1. **Full Table Scan:** Without indexes, scans all 5M rows
2. **No Index on WHERE clauses:** studentID and isRead not indexed
3. **Sorting Cost:** Even if rows are found, sorting may happen in-memory
4. **Computation:** O(n) where n = 5,000,000

**Estimated time:** 2-5 seconds per query

### Optimization Solution

**Create composite index:**
```sql
CREATE INDEX idx_student_unread_created ON notifications(
  studentID, 
  isRead, 
  createdAt DESC
);
```

**Optimized query:**
```sql
SELECT id, category, title, message, priority, isRead, createdAt
FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC
LIMIT 20 OFFSET 0;
```

**Computation Cost:**
- **Without index:** O(n) = 5,000,000 rows scanned
- **With index:** O(log n + k) = ~23 index lookups + k result rows returned
- **Performance gain:** 100-1000x faster (~50ms vs 2-5 seconds)

## Indexing Strategy Debate

### Is adding an index on every column effective?

**NO. Here's why:**

- **Write Performance** - Every INSERT/UPDATE/DELETE must update all indexes (slower)
- **Storage** - Each index takes 10-20% extra disk space; 10 indexes = 100-200% overhead
- **Maintenance** - Index fragmentation requires periodic rebuilds
- **Memory** - Index cache must fit in RAM; too many = memory thrashing
- **Query Planner** - More indexes = slower optimization decisions

**Best Practice:**
- Index only columns used in WHERE, JOIN, ORDER BY, GROUP BY
- Use composite indexes for multi-column filters
- Remove unused indexes regularly
- For this schema, 2-3 indexes are optimal

## Query: Find all students with placement notifications (last 7 days)

```sql
SELECT DISTINCT student_id
FROM notifications
WHERE category = 'PLACEMENT'
  AND created_at >= NOW() - INTERVAL '7 days'
ORDER BY created_at DESC;
```

**With index:**
```sql
CREATE INDEX idx_category_created ON notifications(category, created_at DESC);
```

**Optimization notes:**
- Uses DISTINCT to avoid duplicate student IDs
- Composite index on (category, created_at) for fast filtering
- Better than scanning all 5M rows
- Expected result: ~100-500 students in 7 days

---

# Stage 4: Performance Optimization - Caching Strategy

## Problem
Every page load triggers a fresh database query for all 50,000 students simultaneously, overwhelming the database and causing slow load times.

## Recommended Solution: Redis Caching

**How it works:**
1. Store notification list for each student in Redis with 5-minute expiry
2. On page load, check Redis first (if hit → return in <10ms)
3. On cache miss, query database and update Redis
4. Invalidate cache when new notifications arrive

**Benefits:**
- Reduces database load by 95%
- Page load time: 3-5 seconds → 100-200ms
- Queries per page load: 50,000 → 50-100

**Trade-off:** Data is 5 minutes stale (acceptable for notifications)
