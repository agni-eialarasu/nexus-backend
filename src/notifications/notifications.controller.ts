import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { Prisma, NotificationPriority } from '@prisma/client';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  create(@Body() createNotificationDto: Prisma.NotificationCreateInput) {
    return this.notificationsService.create(createNotificationDto);
  }

  @Post('bulk')
  createBulkNotifications(
    @Body()
    body: {
      userIds: string[];
      notification: {
        title: string;
        message: string;
        type: string;
        priority?: NotificationPriority;
        actionUrl?: string;
        metadata?: any;
      };
    },
  ) {
    return this.notificationsService.createBulkNotifications(
      body.userIds,
      body.notification,
    );
  }

  @Get()
  findAll(
    @Query('userId') userId?: string,
    @Query('read') read?: string,
    @Query('priority') priority?: NotificationPriority,
    @Query('type') type?: string,
  ) {
    return this.notificationsService.findAll({
      userId,
      read: read !== undefined ? read === 'true' : undefined,
      priority,
      type,
    });
  }

  @Get('user/:userId')
  getUserNotifications(
    @Param('userId') userId: string,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.getUserNotifications(
      userId,
      unreadOnly === 'true',
      limit ? parseInt(limit) : 50,
    );
  }

  @Get('user/:userId/unread-count')
  getUnreadCount(@Param('userId') userId: string) {
    return this.notificationsService.getUnreadCount(userId);
  }

  @Get('stats')
  getNotificationStats(@Query('userId') userId?: string) {
    return this.notificationsService.getNotificationStats(userId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.notificationsService.findOne(id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateNotificationDto: Prisma.NotificationUpdateInput,
  ) {
    return this.notificationsService.update(id, updateNotificationDto);
  }

  @Put(':id/mark-read')
  markAsRead(@Param('id') id: string) {
    return this.notificationsService.markAsRead(id);
  }

  @Put('user/:userId/mark-all-read')
  markAllAsRead(@Param('userId') userId: string) {
    return this.notificationsService.markAllAsRead(userId);
  }

  @Delete('cleanup')
  deleteOldReadNotifications(@Query('daysOld') daysOld?: string) {
    return this.notificationsService.deleteOldReadNotifications(
      daysOld ? parseInt(daysOld) : 30,
    );
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.notificationsService.remove(id);
  }
}
