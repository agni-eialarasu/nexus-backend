import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

export interface CreatePageDto {
  spaceKey: string;
  title: string;
  content: string;
  parentId?: string;
}

@Injectable()
export class ConfluenceService {
  private readonly logger = new Logger(ConfluenceService.name);
  private readonly baseURL: string;
  private readonly email: string;
  private readonly apiToken: string;
  private readonly spaceKey: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.baseURL = this.configService.get<string>('CONFLUENCE_BASE_URL');
    this.email = this.configService.get<string>('CONFLUENCE_EMAIL');
    this.apiToken = this.configService.get<string>('CONFLUENCE_API_TOKEN');
    this.spaceKey = this.configService.get<string>('CONFLUENCE_SPACE_KEY');
    
    // Log configuration on startup (without sensitive data)
    this.logger.log(`Confluence Service initialized`);
    this.logger.log(`CONFLUENCE_BASE_URL: ${this.baseURL ? '✓ Set' : '✗ Missing'}`);
    this.logger.log(`CONFLUENCE_EMAIL: ${this.email ? '✓ Set' : '✗ Missing'}`);
    this.logger.log(`CONFLUENCE_API_TOKEN: ${this.apiToken ? '✓ Set' : '✗ Missing'}`);
    if (this.baseURL) {
      this.logger.log(`Sandbox mode: ${this.isSandboxMode() ? 'YES (showsiren detected)' : 'NO (production)'}`);
    }
  }

  private getHeaders() {
    const auth = Buffer.from(`${this.email}:${this.apiToken}`).toString('base64');
    return {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
  }

  async getSpaces() {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/space`, {
          headers: this.getHeaders(),
        }),
      );
      this.logger.log('Spaces fetched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error fetching spaces', error);
    }
  }

  async getSpace(spaceKey: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/space/${spaceKey}`, {
          headers: this.getHeaders(),
        }),
      );
      this.logger.log(`Space ${spaceKey} fetched successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching space ${spaceKey}`, error);
    }
  }

  async getPages(spaceKey: string, limit = 25) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/content`, {
          headers: this.getHeaders(),
          params: {
            spaceKey,
            type: 'page',
            limit,
            expand: 'version,space,history',
          },
        }),
      );
      this.logger.log(`Pages fetched for space ${spaceKey}`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching pages for space ${spaceKey}`, error);
    }
  }

  async getPageById(pageId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/content/${pageId}`, {
          headers: this.getHeaders(),
          params: {
            expand: 'body.export_view,body.view,body.storage,version,space,history',
          },
        }),
      );
      this.logger.log(`Page ${pageId} fetched successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching page ${pageId}`, error);
    }
  }

  async createPage(createPageDto: CreatePageDto) {
    const { spaceKey, title, content, parentId } = createPageDto;
    try {
      const payload: any = {
        type: 'page',
        title,
        space: {
          key: spaceKey,
        },
        body: {
          storage: {
            value: content,
            representation: 'storage',
          },
        },
      };

      if (parentId) {
        payload.ancestors = [{ id: parentId }];
      }

      const response = await firstValueFrom(
        this.httpService.post(`${this.baseURL}/rest/api/content`, payload, {
          headers: this.getHeaders(),
        }),
      );
      this.logger.log('Page created successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error creating page', error);
    }
  }

  async updatePage(pageId: string, title: string, content: string, version: number) {
    try {
      const response = await firstValueFrom(
        this.httpService.put(
          `${this.baseURL}/rest/api/content/${pageId}`,
          {
            type: 'page',
            title,
            version: {
              number: version + 1,
            },
            body: {
              storage: {
                value: content,
                representation: 'storage',
              },
            },
          },
          {
            headers: this.getHeaders(),
          },
        ),
      );
      this.logger.log(`Page ${pageId} updated successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error updating page ${pageId}`, error);
    }
  }

  async deletePage(pageId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.delete(`${this.baseURL}/rest/api/content/${pageId}`, {
          headers: this.getHeaders(),
        }),
      );
      this.logger.log(`Page ${pageId} deleted successfully`);
      return response.data;
    } catch (error) {
      this.handleError(`Error deleting page ${pageId}`, error);
    }
  }

  async searchContent(cql: string, limit = 25) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/content/search`, {
          headers: this.getHeaders(),
          params: {
            cql,
            limit,
          },
        }),
      );
      this.logger.log('Content searched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error searching content', error);
    }
  }

  async getPageComments(pageId: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/rest/api/content/${pageId}/child/comment`, {
          headers: this.getHeaders(),
          params: {
            expand: 'body.view,version,history',
          },
        }),
      );
      this.logger.log(`Comments fetched for page ${pageId}`);
      return response.data;
    } catch (error) {
      this.handleError(`Error fetching comments for page ${pageId}`, error);
    }
  }

  async addComment(pageId: string, comment: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.baseURL}/rest/api/content`,
          {
            type: 'comment',
            container: {
              id: pageId,
              type: 'page',
            },
            body: {
              storage: {
                value: comment,
                representation: 'storage',
              },
            },
          },
          {
            headers: this.getHeaders(),
          },
        ),
      );
      this.logger.log(`Comment added to page ${pageId}`);
      return response.data;
    } catch (error) {
      this.handleError(`Error adding comment to page ${pageId}`, error);
    }
  }

  isSandboxMode(): boolean {
    // Detect sandbox mode by checking if baseURL contains "showsiren"
    return this.baseURL?.includes('showsiren') || false;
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
