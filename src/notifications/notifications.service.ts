import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Notification, NotificationPriority } from '@prisma/client';
import { requireTenantId } from '../tenant/tenant.util';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async create(data: any): Promise<Notification> {
    const tenantId = requireTenantId();
    const userId = data?.userId || data?.User?.connect?.id;
    if (!userId) throw new NotFoundException('userId is required');

    // Prefer unchecked input so we can supply scalar FK + tenantId.
    const payload: Prisma.NotificationUncheckedCreateInput = {
      tenantId,
      id: (data?.id as any) || undefined,
      userId: String(userId),
      type: data.type as any,
      priority: (data.priority as any) || 'NORMAL',
      title: String(data.title || ''),
      message: String(data.message || ''),
      entityType: data.entityType ?? undefined,
      entityId: data.entityId ?? undefined,
      actionUrl: data.actionUrl ?? undefined,
      isRead: data.isRead ?? undefined,
      readAt: data.readAt ?? undefined,
      createdAt: data.createdAt ?? undefined,
    };

    return this.prisma.notification.create({
      data: payload,
      include: {
        User: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
      },
    });
  }

  async findAll(filters?: {
    userId?: string;
    read?: boolean;
    priority?: NotificationPriority;
    type?: string;
  }): Promise<Notification[]> {
    const where: Prisma.NotificationWhereInput = {};

    if (filters?.userId) where.userId = filters.userId;
    if (filters?.read !== undefined) where.isRead = filters.read;
    if (filters?.priority) where.priority = filters.priority;
    if (filters?.type) where.type = filters.type as any;

    return this.prisma.notification.findMany({
      where,
      include: {
        User: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<Notification> {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
      include: {
        User: true,
      },
    });

    if (!notification) {
      throw new NotFoundException(`Notification with ID ${id} not found`);
    }

    return notification;
  }

  async update(id: string, data: Prisma.NotificationUpdateInput): Promise<Notification> {
    try {
      return await this.prisma.notification.update({
        where: { id },
        data,
        include: {
          User: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Notification with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Notification> {
    try {
      return await this.prisma.notification.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Notification with ID ${id} not found`);
    }
  }

  // Mark notification as read
  async markAsRead(id: string): Promise<Notification> {
    return this.update(id, {
      isRead: true,
      readAt: new Date(),
    });
  }

  // Mark all user notifications as read
  async markAllAsRead(userId: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return result.count;
  }

  // Get unread count for user
  async getUnreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    });
  }

  // Get user notifications
  async getUserNotifications(
    userId: string,
    unreadOnly: boolean = false,
    limit: number = 50,
  ) {
    const where: Prisma.NotificationWhereInput = {
      userId,
    };

    if (unreadOnly) {
      where.isRead = false;
    }

    return this.prisma.notification.findMany({
      where,
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
      take: limit,
    });
  }

  // Create notification for multiple users
  async createBulkNotifications(
    userIds: string[],
    notificationData: {
      title: string;
      message: string;
      type: string;
      priority?: NotificationPriority;
      actionUrl?: string;
      metadata?: any;
    },
  ): Promise<Notification[]> {
    const notifications = await Promise.all(
      userIds.map(userId =>
        this.create({
          title: notificationData.title,
          message: notificationData.message,
          type: notificationData.type as any,
          priority: notificationData.priority || 'NORMAL',
          actionUrl: notificationData.actionUrl,
          entityType: notificationData.metadata?.entityType,
          entityId: notificationData.metadata?.entityId,
          User: { connect: { id: userId } },
        }),
      ),
    );

    return notifications;
  }

  // Delete old read notifications (cleanup)
  async deleteOldReadNotifications(daysOld: number = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await this.prisma.notification.deleteMany({
      where: {
        isRead: true,
        readAt: {
          lt: cutoffDate,
        },
      },
    });

    return result.count;
  }

  // Get notification statistics
  async getNotificationStats(userId?: string) {
    const where: Prisma.NotificationWhereInput = userId ? { userId } : {};

    const [total, unread, byPriority, byType] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { ...where, isRead: false } }),
      this.prisma.notification.groupBy({
        by: ['priority'],
        where,
        _count: true,
      }),
      this.prisma.notification.groupBy({
        by: ['type'],
        where,
        _count: true,
      }),
    ]);

    return {
      total,
      unread,
      read: total - unread,
      byPriority: byPriority.reduce((acc, item) => {
        acc[item.priority] = item._count;
        return acc;
      }, {} as Record<string, number>),
      byType: byType.reduce((acc, item) => {
        acc[item.type] = item._count;
        return acc;
      }, {} as Record<string, number>),
    };
  }
}
