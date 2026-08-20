import { Controller, Get, Post, Put, Query, Body, Param } from '@nestjs/common';
import { JiraService, CreateIssueDto, CreateProjectDto } from './jira.service';

@Controller('api/jira')
export class JiraController {
  constructor(private readonly jiraService: JiraService) {}

  @Get('projects')
  async getProjects() {
    try {
      const projects = await this.jiraService.getProjects();
      const isSandbox = this.jiraService.isSandboxMode();
      return {
        success: true,
        count: Array.isArray(projects) ? projects.length : 0,
        projects: Array.isArray(projects) ? projects : [],
        sandbox: isSandbox,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch projects',
        hint: 'Check your JIRA_BASE_URL, JIRA_EMAIL, and JIRA_API_TOKEN in .env file',
      };
    }
  }

  @Get('project/:projectKeyOrId')
  async getProject(@Param('projectKeyOrId') projectKeyOrId: string) {
    try {
      const project = await this.jiraService.getProject(projectKeyOrId);
      return {
        success: true,
        project,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch project',
      };
    }
  }

  @Get('boards')
  async getBoards(@Query('projectKeyOrId') projectKeyOrId?: string) {
    try {
      const boards = await this.jiraService.getBoards(projectKeyOrId);
      return {
        success: true,
        count: boards.values?.length || 0,
        boards: boards.values || [],
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch boards',
      };
    }
  }

  @Get('board/:boardId/configuration')
  async getBoardConfiguration(@Param('boardId') boardId: string) {
    try {
      const config = await this.jiraService.getBoardConfiguration(parseInt(boardId));
      return {
        success: true,
        configuration: config,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch board configuration',
      };
    }
  }

  @Get('board/:boardId/issues')
  async getBoardIssues(@Param('boardId') boardId: string, @Query('jql') jql?: string) {
    try {
      const issues = await this.jiraService.getBoardIssues(parseInt(boardId), jql);
      return {
        success: true,
        count: issues.issues?.length || 0,
        total: issues.total || 0,
        issues: issues.issues || [],
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch board issues',
      };
    }
  }

  @Get('issue/:issueKey')
  async getIssue(@Param('issueKey') issueKey: string) {
    try {
      const issue = await this.jiraService.getIssue(issueKey);
      return {
        success: true,
        issue,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch issue',
      };
    }
  }

  @Post('search')
  async searchIssues(
    @Body() body: { jql?: string; fields?: string[] },
    @Query('jql') jqlQuery?: string,
    @Query('fields') fieldsQuery?: string,
  ) {
    try {
      const jql = body.jql || jqlQuery;
      if (!jql) {
        return {
          success: false,
          error: 'JQL query is required',
          example: 'project = PROJECT_KEY AND status = "In Progress"',
        };
      }
      const fields = body.fields || (fieldsQuery ? fieldsQuery.split(',') : ['summary', 'status', 'assignee']);
      const results = await this.jiraService.searchIssues(jql, fields);
      return {
        success: true,
        count: results.issues?.length || 0,
        total: results.total || 0,
        issues: results.issues || [],
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to search issues',
      };
    }
  }

  @Post('issue')
  async createIssue(@Body() body: CreateIssueDto) {
    try {
      if (!body.projectKey || !body.summary || !body.description) {
        return {
          success: false,
          error: 'projectKey, summary, and description are required',
        };
      }
      const issue = await this.jiraService.createIssue(body);
      return {
        success: true,
        issue,
        issueKey: issue.key,
        issueId: issue.id,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to create issue',
      };
    }
  }

  @Put('issue/:issueKey')
  async updateIssue(@Param('issueKey') issueKey: string, @Body() body: Record<string, any>) {
    try {
      if (!body || Object.keys(body).length === 0) {
        return {
          success: false,
          error: 'Fields to update are required',
        };
      }
      await this.jiraService.updateIssue(issueKey, body);
      return {
        success: true,
        message: `Issue ${issueKey} updated successfully`,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to update issue',
      };
    }
  }

  @Post('issue/:issueKey/comment')
  async addComment(@Param('issueKey') issueKey: string, @Body() body: { comment: string }) {
    try {
      if (!body.comment) {
        return {
          success: false,
          error: 'Comment text is required',
        };
      }
      const comment = await this.jiraService.addComment(issueKey, body.comment);
      return {
        success: true,
        comment,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to add comment',
      };
    }
  }

  @Get('issue/:issueKey/transitions')
  async getTransitions(@Param('issueKey') issueKey: string) {
    try {
      const transitions = await this.jiraService.getTransitions(issueKey);
      return {
        success: true,
        transitions: transitions.transitions || [],
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch transitions',
      };
    }
  }

  @Post('project')
  async createProject(@Body() body: CreateProjectDto) {
    try {
      if (!body.key || !body.name) {
        return {
          success: false,
          error: 'key and name are required',
        };
      }
      const project = await this.jiraService.createProject(body);
      return {
        success: true,
        project,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to create project. Note: Creating projects requires admin permissions in Jira.',
      };
    }
  }

}

