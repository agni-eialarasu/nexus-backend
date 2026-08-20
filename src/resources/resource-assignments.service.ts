import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, ResourceAssignment } from '@prisma/client';
import { requireTenantId } from '../tenant/tenant.util';

@Injectable()
export class ResourceAssignmentsService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.ResourceAssignmentCreateInput): Promise<ResourceAssignment> {
    // Frontend may omit startDate; Prisma requires it. Default to "now" to avoid hard crashes.
    const raw: any = data as any;
    const startDateRaw = raw?.startDate;
    const normalized = {
      ...raw,
      startDate: startDateRaw ? new Date(startDateRaw) : new Date(),
    };

    const assignment = await this.prisma.resourceAssignment.create({
      data: normalized,
      include: {
        User: {
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
          },
        },
        Project: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
      },
    });

    // Update capacity plan for the user
    await this.updateUserCapacity(assignment.userId);

    return assignment;
  }

  async findAll(filters?: {
    userId?: string;
    projectId?: string;
    portfolioId?: string;
    role?: string;
    active?: boolean;
    userIds?: string[];
  }): Promise<ResourceAssignment[]> {
    const where: Prisma.ResourceAssignmentWhereInput = {};

    if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.userId = { in: filters.userIds };
    } else if (filters?.userId) {
      where.userId = filters.userId;
    }
    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.role) where.role = filters.role;

    if (filters?.portfolioId) {
      where.Project = {
        portfolioId: filters.portfolioId,
      };
    }

    if (filters?.active !== undefined) {
      const now = new Date();
      if (filters.active) {
        where.AND = [
          { startDate: { lte: now } },
          {
            OR: [
              { endDate: null },
              { endDate: { gte: now } },
            ],
          },
        ];
      } else {
        where.endDate = { lt: now };
      }
    }

    return this.prisma.resourceAssignment.findMany({
      where,
      include: {
        User: {
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
          },
        },
        Project: {
          select: {
            id: true,
            name: true,
            status: true,
            Portfolio: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        startDate: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<ResourceAssignment> {
    const assignment = await this.prisma.resourceAssignment.findUnique({
      where: { id },
      include: {
        User: true,
        Project: true,
      },
    });

    if (!assignment) {
      throw new NotFoundException(`Resource assignment with ID ${id} not found`);
    }

    return assignment;
  }

  async update(id: string, data: Prisma.ResourceAssignmentUpdateInput): Promise<ResourceAssignment> {
    try {
      const assignment = await this.prisma.resourceAssignment.update({
        where: { id },
        data,
        include: {
          User: true,
          Project: true,
        },
      });

      // Update capacity plan for the user
      await this.updateUserCapacity(assignment.userId);

      return assignment;
    } catch (error) {
      throw new NotFoundException(`Resource assignment with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<ResourceAssignment> {
    try {
      const assignment = await this.prisma.resourceAssignment.delete({
        where: { id },
      });

      // Update capacity plan for the user
      await this.updateUserCapacity(assignment.userId);

      return assignment;
    } catch (error) {
      throw new NotFoundException(`Resource assignment with ID ${id} not found`);
    }
  }

  // Get user's current assignments
  async getUserAssignments(userId: string) {
    const now = new Date();

    return this.prisma.resourceAssignment.findMany({
      where: {
        userId,
        startDate: { lte: now },
        OR: [
          { endDate: null },
          { endDate: { gte: now } },
        ],
      },
      include: {
        Project: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
      },
    });
  }

  // Get project's resource team
  async getProjectTeam(projectId: string, userIds?: string[]) {
    const now = new Date();

    return this.prisma.resourceAssignment.findMany({
      where: {
        projectId,
        ...(userIds ? { userId: { in: userIds } } : {}),
        startDate: { lte: now },
        OR: [
          { endDate: null },
          { endDate: { gte: now } },
        ],
      },
      include: {
        User: {
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            costRate: true,
          },
        },
      },
    });
  }

  // Check for overallocated resources
  async getOverallocatedResources(portfolioId?: string, userIds?: string[]) {
    const where: Prisma.ResourceAssignmentWhereInput = {
      startDate: { lte: new Date() },
      OR: [
        { endDate: null },
        { endDate: { gte: new Date() } },
      ],
    };

    if (portfolioId) {
      where.Project = {
        portfolioId,
      };
    }
    if (userIds) {
      if (userIds.length === 0) return [];
      where.userId = { in: userIds };
    }

    const assignments = await this.prisma.resourceAssignment.findMany({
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
    });

    // Group by user and sum allocated hours (assume monthly capacity baseline of 160 hours)
    const userAllocations = assignments.reduce((acc, assignment) => {
      const userId = assignment.userId;
      if (!acc[userId]) {
        acc[userId] = {
          user: assignment.User,
          totalAllocatedHours: 0,
          assignments: [],
        };
      }
      acc[userId].totalAllocatedHours += assignment.hoursAllocated || 0;
      acc[userId].assignments.push(assignment);
      return acc;
    }, {} as Record<string, any>);

    // Filter users with > 160 hours allocated
    return Object.values(userAllocations).filter(
      (ua: any) => ua.totalAllocatedHours > 160,
    );
  }

  // Private helper to update user capacity
  private async updateUserCapacity(userId: string) {
    const tenantId = requireTenantId();
    const now = new Date();
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));

    // Get all active assignments for the user
    const assignments = await this.prisma.resourceAssignment.findMany({
      where: {
        userId,
        startDate: { lte: now },
        OR: [
          { endDate: null },
          { endDate: { gte: now } },
        ],
      },
    });

    // Assume standard capacity of 160 hours per month
    const totalCapacity = 160;
    const allocatedHours = assignments.reduce((sum, a) => sum + (a.hoursAllocated || 0), 0);
    const availableHours = Math.max(totalCapacity - allocatedHours, 0);

    // Upsert capacity plan for current month
    await this.prisma.capacityPlan.upsert({
      where: {
        userId_month: {
          userId,
          month,
        },
      },
      create: {
        tenantId,
        userId,
        month,
        totalCapacity,
        allocated: allocatedHours,
        available: availableHours,
        approved: allocatedHours,
      },
      update: {
        allocated: allocatedHours,
        available: availableHours,
        approved: allocatedHours,
      },
    });
  }
}
