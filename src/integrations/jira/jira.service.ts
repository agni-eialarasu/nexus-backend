import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

export interface CreateIssueDto {
  projectKey: string;
  summary: string;
  description: string;
  issueType?: string;
}

export interface CreateProjectDto {
  key: string;
  name: string;
  description?: string;
  projectTypeKey?: string;
  leadAccountId?: string;
}

@Injectable()
export class JiraService {
  private readonly logger = new Logger(JiraService.name);
  private readonly baseURL: string;
  private readonly email: string;
  private readonly apiToken: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    // Normalize on startup; don't throw here so the app can still boot without Jira configured.
    this.baseURL = (this.configService.get<string>('JIRA_BASE_URL') || '').trim().replace(/\/+$/, '');
    this.email = (this.configService.get<string>('JIRA_EMAIL') || '').trim();
    this.apiToken = (this.configService.get<string>('JIRA_API_TOKEN') || '').trim();
    
    // Log configuration on startup (without sensitive data)
    this.logger.log(`Jira Service initialized`);
    this.logger.log(`JIRA_BASE_URL: ${this.baseURL ? '✓ Set' : '✗ Missing'}`);
    this.logger.log(`JIRA_EMAIL: ${this.email ? '✓ Set' : '✗ Missing'}`);
    this.logger.log(`JIRA_API_TOKEN: ${this.apiToken ? '✓ Set' : '✗ Missing'}`);
    if (this.baseURL) {
      this.logger.log(`Sandbox mode: ${this.isSandboxMode() ? 'YES (showsiren detected)' : 'NO (production)'}`);
    }
  }

  private assertConfigured(): void {
    if (!this.baseURL || !this.email || !this.apiToken) {
      throw new Error(
        'Jira is not configured. Set JIRA_BASE_URL (including https://), JIRA_EMAIL, and JIRA_API_TOKEN in the backend environment.',
      );
    }
    if (!/^https?:\/\//i.test(this.baseURL)) {
      throw new Error(`Invalid JIRA_BASE_URL: "${this.baseURL}". It must start with http:// or https://`);
    }
    try {
      // eslint-disable-next-line no-new
      new URL(this.baseURL);
    } catch {
      throw new Error(`Invalid JIRA_BASE_URL: "${this.baseURL}".`);
    }
  }

  private getHeaders() {
    this.assertConfigured();
    const auth = Buffer.from(`${this.email}:${this.apiToken}`).toString('base64');
    return {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
  }

  async getProjects() {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/3/project`, {
          headers: this.getHeaders(),
          params: {
            expand: 'description,lead,url,projectKeys',
          },
        }),
      );
      this.logger.log('Projects fetched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error fetching projects', error);
    }
  }

  async getProject(projectKeyOrId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/3/project/${projectKeyOrId}`, {
          headers: this.getHeaders(),
          params: {
            expand: 'description,lead,url,projectKeys',
          },
        }),
      );
      this.logger.log(`Project ${projectKeyOrId} fetched successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching project ${projectKeyOrId}`, error);
    }
  }

  async getBoards(projectKeyOrId?: string) {
    try {
      const params: any = {};
      if (projectKeyOrId) {
        params.projectKeyOrId = projectKeyOrId;
      }
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/agile/1.0/board`, {
          headers: this.getHeaders(),
          params,
        }),
      );
      this.logger.log('Boards fetched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error fetching boards', error);
    }
  }

  async getBoardConfiguration(boardId: number) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/agile/1.0/board/${boardId}/configuration`, {
          headers: this.getHeaders(),
        }),
      );
      this.logger.log(`Board ${boardId} configuration fetched successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching board ${boardId} configuration`, error);
    }
  }

  async getBoardIssues(boardId: number, jql?: string) {
    try {
      const params: any = {
        maxResults: 100,
      };
      if (jql) {
        params.jql = jql;
      }
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/agile/1.0/board/${boardId}/issue`, {
          headers: this.getHeaders(),
          params,
        }),
      );
      this.logger.log(`Board ${boardId} issues fetched successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching board ${boardId} issues`, error);
    }
  }

  async getIssue(issueKey: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/3/issue/${issueKey}`, {
          headers: this.getHeaders(),
        }),
      );
      this.logger.log(`Issue ${issueKey} fetched successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching issue ${issueKey}`, error);
    }
  }

  async searchIssues(jql: string, fields: string[] = ['summary', 'status', 'assignee']) {
    try {
      // Use the new /rest/api/3/search/jql endpoint as required by Jira API v3
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.baseURL}/rest/api/3/search/jql`,
          {
            jql,
            fields,
            maxResults: 100,
          },
          {
            headers: {
              ...this.getHeaders(),
              'Content-Type': 'application/json',
            },
          },
        ),
      );
      this.logger.log('Issues searched successfully');
      return response.data;
    } catch (error: any) {
      // Log the full error for debugging
      if (error.response) {
        this.logger.error(`Jira API Error: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
        const errorMsg = error.response.data?.errorMessages?.join(', ') 
          || error.response.data?.message 
          || error.response.data?.error
          || 'Unknown error';
        throw new Error(`Jira API Error (${error.response.status}): ${errorMsg}`);
      }
      this.handleError('Error searching issues', error);
      throw error;
    }
  }

  async createIssue(createIssueDto: CreateIssueDto) {
    const { projectKey, summary, description, issueType = 'Task' } = createIssueDto;
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.baseURL}/rest/api/3/issue`,
          {
            fields: {
              project: {
                key: projectKey,
              },
              summary,
              description: {
                type: 'doc',
                version: 1,
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      {
                        type: 'text',
                        text: description,
                      },
                    ],
                  },
                ],
              },
              issuetype: {
                name: issueType,
              },
            },
          },
          {
            headers: this.getHeaders(),
          },
        ),
      );
      this.logger.log('Issue created successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error creating issue', error);
    }
  }

  async updateIssue(issueKey: string, fields: Record<string, any>) {
    try {
      const response = await firstValueFrom(
        this.httpService.put(
          `${this.baseURL}/rest/api/3/issue/${issueKey}`,
          {
            fields,
          },
          {
            headers: this.getHeaders(),
          },
        ),
      );
      this.logger.log(`Issue ${issueKey} updated successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error updating issue ${issueKey}`, error);
    }
  }

  async addComment(issueKey: string, commentText: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.baseURL}/rest/api/3/issue/${issueKey}/comment`,
          {
            body: {
              type: 'doc',
              version: 1,
              content: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: commentText,
                    },
                  ],
                },
              ],
            },
          },
          {
            headers: this.getHeaders(),
          },
        ),
      );
      this.logger.log(`Comment added to issue ${issueKey}`);
      return response.data;
    } catch (error) {
      this.handleError(`Error adding comment to issue ${issueKey}`, error);
    }
  }

  async getTransitions(issueKey: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/3/issue/${issueKey}/transitions`, {
          headers: this.getHeaders(),
        }),
      );
      this.logger.log(`Transitions fetched for issue ${issueKey}`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching transitions for issue ${issueKey}`, error);
    }
  }

  isSandboxMode(): boolean {
    // Detect sandbox mode by checking if baseURL contains "showsiren"
    return this.baseURL?.includes('showsiren') || false;
  }

  async createProject(createProjectDto: CreateProjectDto) {
    const { key, name, description, projectTypeKey = 'software' } = createProjectDto;
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.baseURL}/rest/api/3/project`,
          {
            key,
            name,
            description: description || '',
            projectTypeKey,
            lead: createProjectDto.leadAccountId || undefined,
          },
          {
            headers: this.getHeaders(),
          },
        ),
      );
      this.logger.log('Project created successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error creating project', error);
    }
  }

  private handleError(message: string, error: any) {
    if (error instanceof AxiosError) {
      this.logger.error(`${message}: ${error.response?.data || error.message}`);
      throw new Error(`${message}: ${error.response?.data?.message || error.message}`);
    }
    this.logger.error(`${message}: ${error.message}`);
    throw error;
  }
}
