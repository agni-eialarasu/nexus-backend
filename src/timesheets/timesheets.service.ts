import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, TimesheetEntry, TimesheetStatus } from '@prisma/client';

@Injectable()
export class TimesheetsService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.TimesheetEntryCreateInput): Promise<TimesheetEntry> {
    const rawProjectId = (data as any)?.projectId;
    const projectId = rawProjectId ? String(rawProjectId) : null;
    if (!projectId || !projectId.trim()) {
      throw new BadRequestException('projectId is required for timesheet entries');
    }
    const exists = await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!exists) {
      throw new BadRequestException(`Invalid projectId "${projectId}"`);
    }
    return this.prisma.timesheetEntry.create({
      data,
      include: {
        User: {
          select: {
            id: true,
            email: true,
            username: true,
            displayName: true,
          },
        },
      },
    });
  }

  async findAll(filters?: {
    userId?: string;
    userIds?: string[];
    projectId?: string;
    startDate?: Date;
    endDate?: Date;
    status?: TimesheetStatus;
    billable?: boolean;
  }): Promise<TimesheetEntry[]> {
    const where: Prisma.TimesheetEntryWhereInput = {};

    if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.userId = { in: filters.userIds };
    } else if (filters?.userId) {
      where.userId = filters.userId;
    }
    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.status) where.status = filters.status;
    if (filters?.billable !== undefined) where.billable = filters.billable;

    if (filters?.startDate || filters?.endDate) {
      where.date = {};
      if (filters.startDate) where.date.gte = filters.startDate;
      if (filters.endDate) where.date.lte = filters.endDate;
    }

    return this.prisma.timesheetEntry.findMany({
      where,
      include: {
        User: {
          select: {
            id: true,
            email: true,
            username: true,
            displayName: true,
          },
        },
      },
      orderBy: {
        date: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<TimesheetEntry> {
    const entry = await this.prisma.timesheetEntry.findUnique({
      where: { id },
      include: {
        User: true,
      },
    });

    if (!entry) {
      throw new NotFoundException(`Timesheet entry with ID ${id} not found`);
    }

    return entry;
  }

  async update(id: string, data: Prisma.TimesheetEntryUpdateInput): Promise<TimesheetEntry> {
    try {
      // If projectId is being changed (or attempted to be cleared), validate it.
      if ((data as any)?.projectId !== undefined) {
        const raw = (data as any)?.projectId;
        const projectId =
          typeof raw === 'string'
            ? raw
            : raw && typeof raw === 'object' && 'set' in raw
              ? String((raw as any).set)
              : null;
        if (!projectId || !projectId.trim()) {
          throw new BadRequestException('projectId is required for timesheet entries');
        }
        const exists = await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
        if (!exists) {
          throw new BadRequestException(`Invalid projectId "${projectId}"`);
        }
      }
      return await this.prisma.timesheetEntry.update({
        where: { id },
        data,
        include: {
          User: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Timesheet entry with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<TimesheetEntry> {
    try {
      return await this.prisma.timesheetEntry.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Timesheet entry with ID ${id} not found`);
    }
  }

  // Submit timesheets for approval
  async submitForApproval(userId: string, startDate: Date, endDate: Date): Promise<TimesheetEntry[]> {
    const entries = await this.prisma.timesheetEntry.findMany({
      where: {
        userId,
        date: {
          gte: startDate,
          lte: endDate,
        },
        status: 'DRAFT',
      },
    });

    if (entries.length === 0) {
      throw new NotFoundException('No draft timesheet entries found for the specified period');
    }

    // Update all entries to PENDING status
    await this.prisma.timesheetEntry.updateMany({
      where: {
        id: { in: entries.map(e => e.id) },
      },
      data: {
        status: 'SUBMITTED',
      },
    });

    return this.findAll({
      userId,
      startDate,
      endDate,
      status: 'SUBMITTED',
    });
  }

  // Approve timesheets
  async approveTimesheets(
    entryIds: string[],
    approverId: string,
  ): Promise<TimesheetEntry[]> {
    await this.prisma.timesheetEntry.updateMany({
      where: {
        id: { in: entryIds },
        status: 'SUBMITTED',
      },
      data: {
        status: 'APPROVED',
        approvedBy: approverId,
        approvedAt: new Date(),
      },
    });

    return this.prisma.timesheetEntry.findMany({
      where: {
        id: { in: entryIds },
      },
      include: {
        User: true,
      },
    });
  }

  // Reject timesheets
  async rejectTimesheets(entryIds: string[], approverId: string): Promise<TimesheetEntry[]> {
    await this.prisma.timesheetEntry.updateMany({
      where: {
        id: { in: entryIds },
        status: 'SUBMITTED',
      },
      data: {
        status: 'REJECTED',
        approvedBy: approverId,
        approvedAt: new Date(),
      },
    });

    return this.prisma.timesheetEntry.findMany({
      where: {
        id: { in: entryIds },
      },
      include: {
        User: true,
      },
    });
  }

  // Get user's timesheet for a period
  async getUserTimesheet(userId: string, startDate: Date, endDate: Date) {
    const entries = await this.findAll({
      userId,
      startDate,
      endDate,
    });

    const totalHours = entries.reduce((sum, e) => sum + e.hours, 0);
    const billableHours = entries
      .filter(e => e.billable)
      .reduce((sum, e) => sum + e.hours, 0);

    const byProject = entries.reduce((acc, entry) => {
      const projectId = entry.projectId;
      if (!acc[projectId]) {
        acc[projectId] = {
          projectId,
          hours: 0,
          entries: [],
        };
      }
      acc[projectId].hours += entry.hours;
      acc[projectId].entries.push(entry);
      return acc;
    }, {} as Record<string, any>);

    return {
      userId,
      period: { startDate, endDate },
      totalHours,
      billableHours,
      nonBillableHours: totalHours - billableHours,
      byProject: Object.values(byProject),
      entries,
    };
  }

  // Get project timesheet summary
  async getProjectTimesheetSummary(projectId: string, startDate?: Date, endDate?: Date, userIds?: string[]) {
    const where: Prisma.TimesheetEntryWhereInput = { projectId, status: 'APPROVED' };
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }
    if (userIds) {
      if (userIds.length === 0) {
        return {
          projectId,
          period: { startDate, endDate },
          totalHours: 0,
          billableHours: 0,
          nonBillableHours: 0,
          byUser: [],
        };
      }
      where.userId = { in: userIds };
    }

    const entries = await this.prisma.timesheetEntry.findMany({
      where,
      include: {
        User: { select: { id: true, email: true, displayName: true } },
      },
      orderBy: { date: 'desc' },
    });

    const totalHours = entries.reduce((sum, e) => sum + e.hours, 0);
    const billableHours = entries
      .filter(e => e.billable)
      .reduce((sum, e) => sum + e.hours, 0);

    const byUser = entries.reduce((acc, entry) => {
      const userId = entry.userId;
      if (!acc[userId]) {
        acc[userId] = {
          user: entry.User,
          hours: 0,
          billableHours: 0,
        };
      }
      acc[userId].hours += entry.hours;
      if (entry.billable) {
        acc[userId].billableHours += entry.hours;
      }
      return acc;
    }, {} as Record<string, any>);

    return {
      projectId,
      period: { startDate, endDate },
      totalHours,
      billableHours,
      nonBillableHours: totalHours - billableHours,
      byUser: Object.values(byUser),
    };
  }

  // Get pending approvals
  async getPendingApprovals(approverId?: string, userIds?: string[]) {
    const where: Prisma.TimesheetEntryWhereInput = {
      status: 'SUBMITTED',
    };
    if (userIds) {
      if (userIds.length === 0) return [];
      where.userId = { in: userIds };
    }

    const entries = await this.prisma.timesheetEntry.findMany({
      where,
      include: {
        User: {
          select: {
            id: true,
            displayName: true,
          },
        },
      },
      orderBy: {
        date: 'asc',
      },
    });

    // Group by user
    const byUser = entries.reduce((acc, entry) => {
      const userId = entry.userId;
      if (!acc[userId]) {
        acc[userId] = {
          user: entry.User,
          entries: [],
          totalHours: 0,
        };
      }
      acc[userId].entries.push(entry);
      acc[userId].totalHours += entry.hours;
      return acc;
    }, {} as Record<string, any>);

    return Object.values(byUser);
  }

  // Get timesheet statistics
  async getTimesheetStats(projectId?: string, portfolioId?: string, startDate?: Date, endDate?: Date, userIds?: string[]) {
    const where: Prisma.TimesheetEntryWhereInput = {
      status: 'APPROVED',
    };

    if (projectId) where.projectId = projectId;
    if (userIds) {
      if (userIds.length === 0) {
        return {
          totalHours: 0,
          billableHours: 0,
          nonBillableHours: 0,
        };
      }
      where.userId = { in: userIds };
    }
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = startDate;
      if (endDate) where.date.lte = endDate;
    }

    const [totalHours, billableHours] = await Promise.all([
      this.prisma.timesheetEntry.aggregate({
        where,
        _sum: {
          hours: true,
        },
      }),
      this.prisma.timesheetEntry.aggregate({
        where: { ...where, billable: true },
        _sum: {
          hours: true,
        },
      }),
    ]);

    return {
      totalHours: totalHours._sum.hours || 0,
      billableHours: billableHours._sum.hours || 0,
      nonBillableHours: (totalHours._sum.hours || 0) - (billableHours._sum.hours || 0),
    };
  }
}
