import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Request, RequestStatus, RequestPriority } from '@prisma/client';

@Injectable()
export class RequestsService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.RequestCreateInput): Promise<Request> {
    // For Staffing requests, estimatedCost is optional (default to 0)
    const requestType = String((data as any)?.requestType || '').toUpperCase();
    const est = Number((data as any)?.estimatedCost ?? 0);
    if (requestType !== 'STAFFING' && (!Number.isFinite(est) || est <= 0)) {
      throw new BadRequestException('estimatedCost is required when creating a request');
    }
    // Calculate evaluation score if estimated value + strategic alignment are provided
    let evaluationScore: number | undefined;

    const strategicAlignmentScore =
      data.strategicAlignment !== undefined && data.strategicAlignment !== null
        ? ((data.strategicAlignment as number) || 0)
        : 5; // default mid-score if UI no longer asks for 1-10

    if (data.estimatedValue !== undefined) {
      evaluationScore = this.calculateEvaluationScore({
        estimatedValue: data.estimatedValue as number,
        strategicAlignment: strategicAlignmentScore,
        complexity: (data.complexity as number) || 0,
        estimatedCost: (data.estimatedCost as number) || 0,
      });
    }

    return this.prisma.request.create({
      data: {
        ...data,
        evaluationScore,
      },
      include: {
        Owner: true,
        Creator: true,
      },
    });
  }

  async findAll(filters?: {
    status?: RequestStatus;
    priority?: RequestPriority;
    ownerId?: string;
    creatorId?: string;
    userIds?: string[];
    department?: string;
    projectId?: string;
    requestType?: string;
    minScore?: number;
  }): Promise<Request[]> {
    const where: Prisma.RequestWhereInput = {};

    if (filters?.status) where.status = filters.status;
    if (filters?.priority) where.priority = filters.priority;
    if (filters?.ownerId) where.ownerId = filters.ownerId;
    if (filters?.creatorId) where.creatorId = filters.creatorId;
    if (filters?.department) where.department = filters.department;
    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.requestType) where.requestType = filters.requestType;
    if (filters?.minScore) {
      where.evaluationScore = {
        gte: filters.minScore,
      };
    }
    if (filters?.userIds && !filters.ownerId && !filters.creatorId) {
      if (filters.userIds.length === 0) return [];
      where.OR = [
        { creatorId: { in: filters.userIds } },
        { ownerId: { in: filters.userIds } },
      ];
    }

    return this.prisma.request.findMany({
      where,
      include: {
        Owner: true,
        Creator: true,
      },
      orderBy: [
        { evaluationScore: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<Request> {
    const request = await this.prisma.request.findUnique({
      where: { id },
      include: {
        Owner: true,
        Creator: true,
        Approvals: true,
        Discussions: true,
      },
    });

    if (!request) {
      throw new NotFoundException(`Request with ID ${id} not found`);
    }

    return request;
  }

  async update(id: string, data: Prisma.RequestUpdateInput): Promise<Request> {
    // Recalculate evaluation score if relevant fields are being updated
    const updateData = { ...data };

    const currentRequest = await this.prisma.request.findUnique({
      where: { id },
    });

    if (!currentRequest) {
      throw new NotFoundException(`Request with ID ${id} not found`);
    }

    const estimatedValue = (data.estimatedValue as number) ?? currentRequest.estimatedValue;
    const strategicAlignment =
      (data.strategicAlignment as number) ??
      (currentRequest.strategicAlignment != null ? currentRequest.strategicAlignment : 5);
    const complexity = (data.complexity as number) ?? currentRequest.complexity;
    const estimatedCost = (data.estimatedCost as number) ?? currentRequest.estimatedCost;

    if (estimatedValue !== null) {
      updateData.evaluationScore = this.calculateEvaluationScore({
        estimatedValue: estimatedValue || 0,
        strategicAlignment: strategicAlignment || 0,
        complexity: (complexity as number) || 0,
        estimatedCost: (estimatedCost as number) || 0,
      });
    }

    return this.prisma.request.update({
      where: { id },
      data: updateData,
      include: {
        Owner: true,
        Creator: true,
        Approvals: true,
      },
    });
  }

  async remove(id: string): Promise<Request> {
    try {
      return await this.prisma.request.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Request with ID ${id} not found`);
    }
  }

  // Update request status
  async updateStatus(id: string, status: RequestStatus): Promise<Request> {
    return this.update(id, { status });
  }

  // Approve a request and optionally convert to project
  async approveRequest(id: string, convertToProject: boolean = false): Promise<Request> {
    const request = await this.update(id, { status: 'APPROVED', approvedDate: new Date() });

    if (convertToProject) {
      const est = Number(request.estimatedCost ?? 0);
      if (!Number.isFinite(est) || est <= 0) {
        throw new BadRequestException('Request must have an estimatedCost to convert to a project.');
      }
      // Create a project from the approved request (schema doesn't currently include requestId/portfolioId linkage)
      const project = await this.prisma.project.create({
        data: {
          name: request.title,
          description: request.description,
          status: 'PLANNING',
          priority: 'MEDIUM',
          tags: ['intake'],
          budgetedCost: est,
          startDate: request.approvedDate || new Date(),
          plannedEndDate: request.approvedDate ? new Date(request.approvedDate.getTime() + 1000 * 60 * 60 * 24 * 60) : undefined,
        } as any,
      });

      // Store created project ID on request for traceability
      await this.prisma.request.update({
        where: { id: request.id },
        data: { projectId: project.id },
      });
    }

    return request;
  }

  // Reject a request
  async rejectRequest(id: string, rejectionReason?: string): Promise<Request> {
    return this.update(id, {
      status: 'REJECTED',
      rejectionReason,
    });
  }

  // Get request statistics
  async getRequestStats(userIds?: string[]) {
    const where: Prisma.RequestWhereInput = {};
    if (userIds) {
      if (userIds.length === 0) {
        return {
          total: 0,
          byStatus: {},
          byPriority: {},
          averageScore: 0,
        };
      }
      where.OR = [
        { creatorId: { in: userIds } },
        { ownerId: { in: userIds } },
      ];
    }

    const [total, byStatus, byPriority, avgScore] = await Promise.all([
      this.prisma.request.count({ where }),
      this.prisma.request.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
      this.prisma.request.groupBy({
        by: ['priority'],
        where,
        _count: true,
      }),
      this.prisma.request.aggregate({
        where,
        _avg: {
          evaluationScore: true,
        },
      }),
    ]);

    return {
      total,
      byStatus: byStatus.reduce((acc, item) => {
        acc[item.status] = item._count;
        return acc;
      }, {} as Record<string, number>),
      byPriority: byPriority.reduce((acc, item) => {
        acc[item.priority] = item._count;
        return acc;
      }, {} as Record<string, number>),
      averageScore: avgScore._avg.evaluationScore || 0,
    };
  }

  // Get pending requests sorted by evaluation score
  async getPendingRequests(limit: number = 20, userIds?: string[]) {
    const where: Prisma.RequestWhereInput = {
      status: { in: ['SUBMITTED', 'IN_EVALUATION', 'SUBMITTED_FOR_APPROVAL'] as any },
    };
    if (userIds) {
      if (userIds.length === 0) return [];
      where.OR = [
        { creatorId: { in: userIds } },
        { ownerId: { in: userIds } },
      ];
    }

    return this.prisma.request.findMany({
      where,
      include: {
        Owner: { select: { id: true, email: true, displayName: true } },
        Creator: { select: { id: true, email: true, displayName: true } },
      },
      orderBy: {
        evaluationScore: 'desc',
      },
      take: limit,
    });
  }

  // Calculate evaluation score based on multiple factors
  // Formula: (Estimated Value * 0.4 + Strategic Alignment * 0.4) - (Complexity * 0.1 + Cost Normalized * 0.1)
  private calculateEvaluationScore(params: {
    estimatedValue: number;
    strategicAlignment: number;
    complexity: number;
    estimatedCost: number;
  }): number {
    const { estimatedValue, strategicAlignment, complexity, estimatedCost } = params;

    // Normalize cost estimate to 0-10 scale (assuming max cost of $1M)
    const maxCost = 1000000;
    const normalizedCost = Math.min((estimatedCost / maxCost) * 10, 10);

    // Calculate weighted score
    const score =
      estimatedValue * 0.4 +
      strategicAlignment * 0.4 -
      complexity * 0.1 -
      normalizedCost * 0.1;

    // Return score rounded to 2 decimal places
    return Math.round(score * 100) / 100;
  }
}
