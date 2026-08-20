import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, CapacityPlan } from '@prisma/client';

@Injectable()
export class CapacityPlansService {
  constructor(private prisma: PrismaService) {}

  private parsePeriodToMonth(period: string): Date {
    // Accept YYYY-MM and map to first day of month (UTC-ish)
    const [y, m] = period.split('-').map((v) => parseInt(v, 10));
    if (!y || !m) return new Date(period);
    return new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
  }

  private utilization(cp: CapacityPlan) {
    return cp.totalCapacity > 0 ? (cp.allocated / cp.totalCapacity) * 100 : 0;
  }

  async create(data: Prisma.CapacityPlanCreateInput): Promise<CapacityPlan> {
    return this.prisma.capacityPlan.create({
      data,
    });
  }

  async findAll(filters?: {
    userId?: string;
    period?: string;
    department?: string;
    userIds?: string[];
  }): Promise<CapacityPlan[]> {
    const where: Prisma.CapacityPlanWhereInput = {};

    if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.userId = { in: filters.userIds };
    } else if (filters?.userId) {
      where.userId = filters.userId;
    }
    if (filters?.department) where.department = filters.department;
    if (filters?.period) where.month = this.parsePeriodToMonth(filters.period);

    return this.prisma.capacityPlan.findMany({
      where,
      orderBy: [
        { month: 'desc' },
        { allocated: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<CapacityPlan> {
    const capacityPlan = await this.prisma.capacityPlan.findUnique({
      where: { id },
    });

    if (!capacityPlan) {
      throw new NotFoundException(`Capacity plan with ID ${id} not found`);
    }

    return capacityPlan;
  }

  async update(id: string, data: Prisma.CapacityPlanUpdateInput): Promise<CapacityPlan> {
    try {
      return await this.prisma.capacityPlan.update({
        where: { id },
        data,
      });
    } catch (error) {
      throw new NotFoundException(`Capacity plan with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<CapacityPlan> {
    try {
      return await this.prisma.capacityPlan.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Capacity plan with ID ${id} not found`);
    }
  }

  // Get capacity overview for a period
  async getCapacityOverview(period: string, userIds?: string[]) {
    if (userIds && userIds.length === 0) {
      return {
        period,
        totalCapacity: 0,
        totalAllocated: 0,
        totalAvailable: 0,
        overallUtilization: 0,
        resourceCount: 0,
        overallocatedCount: 0,
        fullyAllocatedCount: 0,
        underAllocatedCount: 0,
        overallocatedResources: [],
      };
    }
    const month = this.parsePeriodToMonth(period);
    const capacityPlans = await this.prisma.capacityPlan.findMany({
      where: {
        month,
        ...(userIds ? { userId: { in: userIds } } : {}),
      },
    });

    const totalCapacity = capacityPlans.reduce(
      (sum, cp) => sum + cp.totalCapacity,
      0,
    );
    const totalAllocated = capacityPlans.reduce(
      (sum, cp) => sum + cp.allocated,
      0,
    );
    const totalAvailable = capacityPlans.reduce(
      (sum, cp) => sum + cp.available,
      0,
    );

    const overallocated = capacityPlans.filter(cp => this.utilization(cp) > 100);
    const fullyAllocated = capacityPlans.filter(
      cp => this.utilization(cp) >= 90 && this.utilization(cp) <= 100,
    );
    const underAllocated = capacityPlans.filter(cp => this.utilization(cp) < 90);

    return {
      period,
      totalCapacity,
      totalAllocated,
      totalAvailable,
      overallUtilization: totalCapacity > 0 ? (totalAllocated / totalCapacity) * 100 : 0,
      resourceCount: capacityPlans.length,
      overallocatedCount: overallocated.length,
      fullyAllocatedCount: fullyAllocated.length,
      underAllocatedCount: underAllocated.length,
      overallocatedResources: overallocated.map(cp => ({
        userId: cp.userId,
        utilization: this.utilization(cp),
        allocated: cp.allocated,
        totalCapacity: cp.totalCapacity,
      })),
    };
  }

  // Get user capacity history
  async getUserCapacityHistory(userId: string, limit: number = 12) {
    return this.prisma.capacityPlan.findMany({
      where: { userId },
      orderBy: {
        month: 'desc',
      },
      take: limit,
    });
  }

  // Get team capacity (by role or all)
  async getTeamCapacity(period: string, role?: string, userIds?: string[]) {
    const month = this.parsePeriodToMonth(period);
    const where: Prisma.CapacityPlanWhereInput = { month };
    if (userIds) {
      if (userIds.length === 0) return [];
      where.userId = { in: userIds };
    }

    const capacityPlans = await this.prisma.capacityPlan.findMany({
      where,
    });

    // If role filter is requested, we need to look up users (CapacityPlan doesn't have a User relation in schema)
    let userRoleById: Record<string, string> = {};
    if (role) {
      const users = await this.prisma.user.findMany({
        where: { role: role as any },
        select: { id: true, role: true },
      });
      userRoleById = users.reduce((acc, u) => {
        acc[u.id] = u.role as any;
        return acc;
      }, {} as Record<string, string>);
    } else {
      const users = await this.prisma.user.findMany({
        select: { id: true, role: true },
      });
      userRoleById = users.reduce((acc, u) => {
        acc[u.id] = u.role as any;
        return acc;
      }, {} as Record<string, string>);
    }

    const byRole = capacityPlans.reduce((acc, cp) => {
      const userRole = cp.userId ? (userRoleById[cp.userId] || 'UNASSIGNED') : 'UNASSIGNED';
      if (role && userRole !== role) return acc;
      if (!acc[userRole]) {
        acc[userRole] = {
          role: userRole,
          resourceCount: 0,
          totalCapacity: 0,
          totalAllocated: 0,
          totalAvailable: 0,
          avgUtilization: 0,
        };
      }
      acc[userRole].resourceCount++;
      acc[userRole].totalCapacity += cp.totalCapacity;
      acc[userRole].totalAllocated += cp.allocated;
      acc[userRole].totalAvailable += cp.available;
      return acc;
    }, {} as Record<string, any>);

    // Calculate average utilization for each role
    Object.values(byRole).forEach((roleData: any) => {
      roleData.avgUtilization =
        roleData.totalCapacity > 0
          ? (roleData.totalAllocated / roleData.totalCapacity) * 100
          : 0;
    });

    return Object.values(byRole);
  }

  // Get available resources for a period
  async getAvailableResources(period: string, minAvailableHours: number = 40, userIds?: string[]) {
    if (userIds && userIds.length === 0) return [];
    const month = this.parsePeriodToMonth(period);
    return this.prisma.capacityPlan.findMany({
      where: {
        month,
        available: {
          gte: minAvailableHours,
        },
        ...(userIds ? { userId: { in: userIds } } : {}),
      },
      orderBy: {
        available: 'desc',
      },
    });
  }
}
