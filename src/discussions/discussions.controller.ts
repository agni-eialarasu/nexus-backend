import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DiscussionsService } from './discussions.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';

@Controller('discussions')
@UseGuards(JwtAuthGuard)
export class DiscussionsController {
  constructor(
    private readonly discussionsService: DiscussionsService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  create(@Body() createDiscussionDto: Prisma.DiscussionCreateInput) {
    return this.discussionsService.create(createDiscussionDto);
  }

  @Get()
  findAll(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('requestId') requestId?: string,
    @Query('creatorId') creatorId?: string,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.discussionsService.findAll({
      projectId,
      portfolioId,
      requestId,
      creatorId,
      entityType,
      entityId,
    });
  }

  @Post('ensure')
  ensureEntityDiscussion(
    @Body()
    body: { entityType: string; entityId: string; title?: string },
    @Req() req: any,
  ) {
    const email = String(req?.user?.email || '');
    return this.usersService.ensureByEmail(email).then((u) =>
      this.discussionsService.ensureEntityDiscussion(
        body.entityType,
        body.entityId,
        body.title || 'Discussion',
        u?.id || undefined,
      ),
    );
  }

  @Get('entity/:entityType/:entityId')
  getEntityDiscussions(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
  ) {
    return this.discussionsService.getEntityDiscussions(entityType, entityId);
  }

  @Post(':id/posts')
  addPost(
    @Param('id') discussionId: string,
    @Body() body: { content: string; parentId?: string | null },
    @Req() req: any,
  ) {
    const email = String(req?.user?.email || '');
    return this.usersService.ensureByEmail(email).then((u) =>
      this.discussionsService.addPost(discussionId, {
        userId: u.id,
        content: body.content,
        parentId: body.parentId,
      }),
    );
  }

  @Get('recent')
  getRecentDiscussions(
    @Query('limit') limit?: string,
    @Query('entityType') entityType?: string,
  ) {
    return this.discussionsService.getRecentDiscussions(
      limit ? parseInt(limit) : 20,
      entityType,
    );
  }

  @Get('stats')
  getDiscussionStats(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.discussionsService.getDiscussionStats(entityType, entityId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.discussionsService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateDiscussionDto: Prisma.DiscussionUpdateInput) {
    return this.discussionsService.update(id, updateDiscussionDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.discussionsService.remove(id);
  }
}
