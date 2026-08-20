import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, KeyResult } from '@prisma/client';

@Injectable()
export class KeyResultsService {
  constructor(private prisma: PrismaService) {}

  private calcPercentComplete(opts: {
    direction?: string | null;
    startValue?: number | null;
    currentValue: number;
    targetValue: number;
  }) {
    const direction = String(opts.direction || 'increase').toLowerCase();
    const current = Number(opts.currentValue || 0);
    const target = Number(opts.targetValue || 0);

    if (direction === 'decrease') {
      const start = opts.startValue == null ? current : Number(opts.startValue);
      // If we don't have a valid baseline, treat as 0% until baseline is known.
      if (!isFinite(start) || !isFinite(target) || start === target) return 100;
      // Expect start > target for "decrease"; otherwise fall back to increase.
      if (start <= target || target === 0) {
        return Math.round(target > 0 ? Math.min((current / target) * 100, 100) : 0);
      }
      const pct = ((start - current) / (start - target)) * 100;
      return Math.round(Math.max(0, Math.min(100, pct)));
    }

    return Math.round(target > 0 ? Math.min((current / target) * 100, 100) : 0);
  }

  async create(data: Prisma.KeyResultCreateInput): Promise<KeyResult> {
    const direction = (data as any).direction ?? 'increase';
    const startValue = (data as any).startValue ?? (String(direction).toLowerCase() === 'decrease' ? (data as any).currentValue : null);
    const currentValue = Number((data as any).currentValue || 0);
    const targetValue = Number((data as any).targetValue || 0);
    const percentComplete = this.calcPercentComplete({ direction, startValue, currentValue, targetValue });

    const keyResult = await this.prisma.keyResult.create({
      data: {
        ...(data as any),
        direction,
        startValue,
        percentComplete,
      },
      include: {
        Objective: true,
      },
    });

    // Update parent objective progress
    if (keyResult.objectiveId) {
      await this.updateObjectiveProgress(keyResult.objectiveId);
    }

    return keyResult;
  }

  async findAll(filters?: {
    objectiveId?: string;
  }): Promise<KeyResult[]> {
    const where: Prisma.KeyResultWhereInput = {};

    if (filters?.objectiveId) where.objectiveId = filters.objectiveId;

    return this.prisma.keyResult.findMany({
      where,
      include: {
        Objective: {
          select: {
            id: true,
            title: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<KeyResult> {
    const keyResult = await this.prisma.keyResult.findUnique({
      where: { id },
      include: {
        Objective: true,
      },
    });

    if (!keyResult) {
      throw new NotFoundException(`Key Result with ID ${id} not found`);
    }

    return keyResult;
  }

  async update(id: string, data: Prisma.KeyResultUpdateInput): Promise<KeyResult> {
    try {
      // If any progress-driving fields change, recompute percentComplete for consistency.
      const needsRecalc =
        (data as any).currentValue !== undefined ||
        (data as any).targetValue !== undefined ||
        (data as any).direction !== undefined ||
        (data as any).startValue !== undefined;

      let nextData: any = data as any;
      if (needsRecalc) {
        const existing = await this.prisma.keyResult.findUnique({ where: { id } });
        if (existing) {
          const direction = (nextData.direction ?? (existing as any).direction ?? 'increase');
          const startValue =
            nextData.startValue !== undefined
              ? nextData.startValue
              : (existing as any).startValue ?? (String(direction).toLowerCase() === 'decrease' ? existing.currentValue : null);
          const currentValue = nextData.currentValue !== undefined ? Number(nextData.currentValue) : existing.currentValue;
          const targetValue = nextData.targetValue !== undefined ? Number(nextData.targetValue) : existing.targetValue;
          nextData = {
            ...nextData,
            direction,
            startValue,
            percentComplete: this.calcPercentComplete({ direction, startValue, currentValue, targetValue }),
          };
        }
      }

      const keyResult = await this.prisma.keyResult.update({
        where: { id },
        data: nextData,
        include: {
          Objective: true,
        },
      });

      // Update parent objective progress
      if (keyResult.objectiveId) {
        await this.updateObjectiveProgress(keyResult.objectiveId);
      }

      return keyResult;
    } catch (error) {
      throw new NotFoundException(`Key Result with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<KeyResult> {
    try {
      const keyResult = await this.prisma.keyResult.delete({
        where: { id },
      });

      // Update parent objective progress
      if (keyResult.objectiveId) {
        await this.updateObjectiveProgress(keyResult.objectiveId);
      }

      return keyResult;
    } catch (error) {
      throw new NotFoundException(`Key Result with ID ${id} not found`);
    }
  }

  // Update key result current value and calculate progress
  async updateProgress(
    id: string,
    currentValue: number,
  ): Promise<KeyResult> {
    const keyResult = await this.prisma.keyResult.findUnique({
      where: { id },
    });

    if (!keyResult) {
      throw new NotFoundException(`Key Result with ID ${id} not found`);
    }

    return this.update(id, {
      currentValue,
      percentComplete: this.calcPercentComplete({
        direction: (keyResult as any).direction,
        startValue: (keyResult as any).startValue,
        currentValue,
        targetValue: keyResult.targetValue,
      }),
    });
  }

  // Private helper to update objective progress
  private async updateObjectiveProgress(objectiveId: string) {
    const keyResults = await this.prisma.keyResult.findMany({
      where: { objectiveId },
    });

    if (keyResults.length === 0) {
      return;
    }

    await this.prisma.objective.update({
      where: { id: objectiveId },
      data: {
        percentComplete: Math.round(
          keyResults.reduce((sum, kr) => sum + (kr.percentComplete || 0), 0) / keyResults.length,
        ),
      },
    });
  }

  // Get key results statistics
  async getKeyResultStats(objectiveId?: string) {
    const where: Prisma.KeyResultWhereInput = objectiveId
      ? { objectiveId }
      : {};

    const [total, avg] = await Promise.all([
      this.prisma.keyResult.count({ where }),
      this.prisma.keyResult.aggregate({
        where,
        _avg: { percentComplete: true },
      }),
    ]);

    return { total, averageProgress: avg._avg.percentComplete || 0 };
  }
}
