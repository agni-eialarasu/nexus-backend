import { Controller, Get, Post, Query, Body, Param } from '@nestjs/common';
import { ConfluenceService } from './confluence.service';

@Controller('api/confluence')
export class ConfluenceController {
  constructor(private readonly confluenceService: ConfluenceService) {}

  @Get('spaces')
  async getSpaces() {
    try {
      const spaces = await this.confluenceService.getSpaces();
      const isSandbox = this.confluenceService.isSandboxMode();
      return {
        success: true,
        count: spaces.results?.length || 0,
        spaces: spaces.results || [],
        sandbox: isSandbox,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch spaces',
        hint: 'Check your CONFLUENCE_BASE_URL, CONFLUENCE_EMAIL, and CONFLUENCE_API_TOKEN in .env file',
      };
    }
  }

  @Get('space/:spaceKey')
  async getSpace(@Param('spaceKey') spaceKey: string) {
    try {
      const space = await this.confluenceService.getSpace(spaceKey);
      return {
        success: true,
        space,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch space',
      };
    }
  }

  @Get('pages')
  async getPages(@Query('spaceKey') spaceKey?: string, @Query('limit') limit?: string) {
    try {
      if (!spaceKey) {
        return {
          success: false,
          error: 'Space key is required. Provide it as a query parameter: ?spaceKey=YOUR_SPACE_KEY',
          hint: 'You can also set CONFLUENCE_SPACE_KEY in .env and use the default space',
        };
      }
      const pages = await this.confluenceService.getPages(spaceKey, limit ? parseInt(limit) : 50);
      return {
        success: true,
        count: pages.results?.length || 0,
        pages: pages.results || [],
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch pages',
      };
    }
  }

  @Get('page/:pageId')
  async getPageById(@Param('pageId') pageId: string) {
    try {
      const page = await this.confluenceService.getPageById(pageId);
      return {
        success: true,
        page,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch page',
      };
    }
  }

  @Post('page')
  async createPage(@Body() body: { spaceKey: string; title: string; content: string; parentId?: string }) {
    try {
      if (!body.spaceKey || !body.title || !body.content) {
        return {
          success: false,
          error: 'spaceKey, title, and content are required',
        };
      }
      const page = await this.confluenceService.createPage({
        spaceKey: body.spaceKey,
        title: body.title,
        content: body.content,
        parentId: body.parentId,
      });
      return {
        success: true,
        page,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to create page',
      };
    }
  }

  @Get('search')
  async searchContent(@Query('cql') cql: string, @Query('limit') limit?: string) {
    try {
      if (!cql) {
        return {
          success: false,
          error: 'CQL query is required. Example: ?cql=space=ENG',
        };
      }
      const results = await this.confluenceService.searchContent(cql, limit ? parseInt(limit) : 25);
      return {
        success: true,
        count: results.results?.length || 0,
        results: results.results || [],
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to search content',
      };
    }
  }

  @Get('page/:pageId/comments')
  async getPageComments(@Param('pageId') pageId: string) {
    try {
      const comments = await this.confluenceService.getPageComments(pageId);
      return {
        success: true,
        count: comments.results?.length || 0,
        comments: comments.results || [],
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to fetch comments',
      };
    }
  }

  @Post('page/:pageId/comments')
  async addComment(@Param('pageId') pageId: string, @Body() body: { comment: string }) {
    try {
      if (!body.comment) {
        return {
          success: false,
          error: 'Comment text is required',
        };
      }
      const comment = await this.confluenceService.addComment(pageId, body.comment);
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
}

