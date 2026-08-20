import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Roadmap } from '@prisma/client';

@Injectable()
export class RoadmapsService {
  constructor(private prisma: PrismaService) {}

  private roadmapAccessWhere(userIds: string[]): Prisma.RoadmapWhereInput {
    return {
      Portfolio: {
        OR: [
          { ownerId: { in: userIds } },
          { PortfolioMembers: { some: { userId: { in: userIds } } } },
          {
            Projects: {
              some: {
                OR: [
                  { leadUserId: { in: userIds } },
                  { managerUserId: { in: userIds } },
                  { members: { some: { userId: { in: userIds } } } },
                  { resourceAssignments: { some: { userId: { in: userIds } } } },
                ],
              },
            },
          },
        ],
      },
    };
  }

  async create(data: Prisma.RoadmapCreateInput): Promise<Roadmap> {
    return this.prisma.roadmap.create({
      data,
      include: {
        Portfolio: {
          select: {
            id: true,
            name: true,
          },
        },
        Items: true,
      },
    });
  }

  async findAll(filters?: {
    portfolioId?: string;
    userIds?: string[];
  }): Promise<Roadmap[]> {
    const baseWhere: Prisma.RoadmapWhereInput = {};

    if (filters?.portfolioId) baseWhere.portfolioId = filters.portfolioId;
    const where: Prisma.RoadmapWhereInput = filters?.userIds
      ? (filters.userIds.length === 0 ? { id: { in: [] } } : { AND: [baseWhere, this.roadmapAccessWhere(filters.userIds)] })
      : baseWhere;

    return this.prisma.roadmap.findMany({
      where,
      include: {
        Portfolio: {
          select: {
            id: true,
            name: true,
          },
        },
        Items: {
          orderBy: {
            startDate: 'asc',
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<Roadmap> {
    const roadmap = await this.prisma.roadmap.findUnique({
      where: { id },
      include: {
        Portfolio: true,
        Items: {
          include: {
            Project: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
          orderBy: {
            startDate: 'asc',
          },
        },
      },
    });

    if (!roadmap) {
      throw new NotFoundException(`Roadmap with ID ${id} not found`);
    }

    return roadmap;
  }

  async update(id: string, data: Prisma.RoadmapUpdateInput): Promise<Roadmap> {
    try {
      return await this.prisma.roadmap.update({
        where: { id },
        data,
        include: {
          Portfolio: true,
          Items: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Roadmap with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Roadmap> {
    try {
      return await this.prisma.roadmap.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Roadmap with ID ${id} not found`);
    }
  }

  // ---- Roadmap Items ----

  async createItem(roadmapId: string, data: Prisma.RoadmapItemCreateInput) {
    // ensure parent exists
    await this.findOne(roadmapId);
    const createData: Prisma.RoadmapItemCreateInput = {
      ...data,
      Roadmap: { connect: { id: roadmapId } },
    } as any;
    return this.prisma.roadmapItem.create({
      data: createData,
      include: {
        Roadmap: { select: { id: true, name: true } },
        Project: { select: { id: true, name: true, status: true } },
      },
    });
  }

  async updateItem(id: string, data: Prisma.RoadmapItemUpdateInput) {
    try {
      return await this.prisma.roadmapItem.update({
        where: { id },
        data,
        include: {
          Roadmap: { select: { id: true, name: true } },
          Project: { select: { id: true, name: true, status: true } },
        },
      });
    } catch {
      throw new NotFoundException(`Roadmap item with ID ${id} not found`);
    }
  }

  async removeItem(id: string) {
    try {
      return await this.prisma.roadmapItem.delete({ where: { id } });
    } catch {
      throw new NotFoundException(`Roadmap item with ID ${id} not found`);
    }
  }

  // Get roadmap timeline view
  async getTimeline(id: string) {
    const roadmap = await this.findOne(id);

    return {
      roadmap: {
        id: roadmap.id,
        name: roadmap.name,
        description: roadmap.description,
        startDate: roadmap.startDate,
        endDate: roadmap.endDate,
        viewType: (roadmap as any).viewType,
      },
      items: (roadmap as any).Items || [],
    };
  }

  // Get portfolio roadmap overview
  async getPortfolioRoadmap(portfolioId: string, userIds?: string[]) {
    const where: Prisma.RoadmapWhereInput = { portfolioId };
    if (userIds) {
      if (userIds.length === 0) return [];
      Object.assign(where, this.roadmapAccessWhere(userIds));
    }
    const roadmaps = await this.prisma.roadmap.findMany({
      where,
      include: {
        Items: {
          include: {
            Project: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: {
            startDate: 'asc',
          },
        },
      },
    });

    return roadmaps;
  }

  // Get upcoming milestones
  async getUpcomingMilestones(portfolioId?: string, days: number = 30, userIds?: string[]) {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);

    // Schema doesn't have a RoadmapMilestone model; approximate with upcoming roadmap items by endDate
    const where: Prisma.RoadmapItemWhereInput = {
      endDate: {
        gte: new Date(),
        lte: futureDate,
      },
    };

    if (portfolioId) {
      where.Roadmap = { portfolioId };
    }
    if (userIds) {
      if (userIds.length === 0) return [];
      where.Roadmap = {
        ...(where.Roadmap || {}),
        ...this.roadmapAccessWhere(userIds),
      } as any;
    }

    return this.prisma.roadmapItem.findMany({
      where,
      include: {
        Roadmap: {
          select: {
            id: true,
            name: true,
            Portfolio: { select: { id: true, name: true } },
          },
        },
        Project: { select: { id: true, name: true, status: true } },
      },
      orderBy: {
        endDate: 'asc',
      },
      take: 200,
    });
  }
}
