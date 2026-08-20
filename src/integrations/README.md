# API Integrations

This directory contains all external API integrations for Nexus.

## Available Integrations

✅ **All integrations are now included in this project** - no need to reference external directories.

### Jellyfish (`jellyfish/`)
Engineering analytics and productivity metrics platform.

**Service Methods:**
- `getEngineers()` - Retrieve engineer data
- `getMetrics()` - Get productivity metrics
- `getTeams()` - Fetch team information
- `getPullRequests()` - Get PR analytics
- `getDeployments()` - Retrieve deployment data

### Jira (`jira/`)
Issue tracking and project management.

**Service Methods:**
- `getProjects()` - Get all Jira projects
- `getIssue(key)` - Get specific issue
- `searchIssues(jql)` - Search with JQL
- `createIssue(data)` - Create new issue
- `updateIssue(key, data)` - Update issue
- `addComment(key, text)` - Add comment

### Confluence (`confluence/`)
Documentation and knowledge management.

**Service Methods:**
- `getSpaces()` - List all spaces
- `getPages(spaceKey)` - Get pages in space
- `getPageById(id)` - Get specific page
- `createPage(data)` - Create new page
- `updatePage(id, data)` - Update page
- `searchContent(cql)` - Search with CQL

## Setup

See the main `API_SETUP_GUIDE.md` in the backend root directory for detailed setup instructions.

## Quick Start

1. Copy `.env.example` to `.env`:
   ```bash
   copy .env.example .env
   ```

2. Fill in your API credentials (see `API_SETUP_GUIDE.md` for how to get these)

3. Install dependencies:
   ```bash
   npm install
   ```

4. Start server:
   ```bash
   npm run start:dev
   ```

## Usage Example

```typescript
import { JiraService } from './integrations/jira/jira.service';

@Controller('example')
export class ExampleController {
  constructor(
    private readonly jiraService: JiraService,
  ) {}

  @Get('notify-jira-issue')
  async notifyJiraIssue(@Query('key') key: string) {
    // Get Jira issue
    const issue = await this.jiraService.getIssue(key);

    return { success: true };
  }
}
```

## Testing

Each integration can be tested independently:

```bash
# Test Jira
curl http://localhost:3000/api/jira/projects

# Test Confluence
curl http://localhost:3000/api/confluence/spaces
```

## Documentation

- **Detailed Setup Guide:** `../../API_SETUP_GUIDE.md` (with links to get API tokens)
- **Main Backend README:** `../../README.md`

## Troubleshooting

If you get errors about missing modules or authentication issues, see the **Troubleshooting** section in `API_SETUP_GUIDE.md`.
