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

