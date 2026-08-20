# Prisma Schema

This directory contains the Prisma schema for the Nexus application database.

## Schema Overview

The schema includes models for:

- **Users & Authentication**: User management with Cognito integration
- **Projects**: Jira project integration
- **Work Items**: Jira issues/tasks with full tracking
- **Boards**: Jira board configurations
- **Confluence Integration**: Spaces, pages, and comments
- **Integrations**: Configuration for all external integrations
- **Activity Logs**: Audit trail for user actions

## Setup

1. Install Prisma CLI (if not already installed):
```bash
npm install -D prisma @prisma/client
```

2. Set up your database connection in `.env`:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/nexus?schema=public"
SHADOW_DATABASE_URL="postgresql://user:password@localhost:5432/nexus_shadow?schema=public"
```

3. Generate Prisma Client:
```bash
npx prisma generate
```

4. Create and run migrations:
```bash
npx prisma migrate dev --name init
```

5. (Optional) Open Prisma Studio to view/edit data:
```bash
npx prisma studio
```

## Notes

- The schema uses PostgreSQL as the database provider
- All sensitive fields (API tokens, keys) should be encrypted before storage
- The schema supports both sandbox and production environments
- Foreign key relationships use `onDelete: Cascade` for data integrity

