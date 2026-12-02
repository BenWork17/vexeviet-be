import { prisma, ReviewStatus, RouteStatus } from '@vexeviet/database';
import { createLogger } from '@vexeviet/common';
import { normalizeVietnamese } from './text-search';
import type { LiveBusRouteEvidence } from './rag.types';

const logger = createLogger('route-service:rag-live-routes');

export interface LiveRouteRetrieverPort {
  findRoutesForTrip(params: {
    origin?: string | null;
    destination: string;
    limit?: number;
  }): Promise<LiveBusRouteEvidence[]>;
}

function cityMatches(candidate: string, target: string): boolean {
  const normCandidate = normalizeVietnamese(candidate);
  const normTarget = normalizeVietnamese(target);
  if (!normCandidate || !normTarget) return false;
  return normCandidate.includes(normTarget) || normTarget.includes(normCandidate);
}

export class MysqlLiveRouteRetriever implements LiveRouteRetrieverPort {
  private readonly skipMysql: boolean;

  constructor(options?: { skipMysql?: boolean }) {
    this.skipMysql = options?.skipMysql ?? process.env.NODE_ENV === 'test';
  }

  async findRoutesForTrip(params: {
    origin?: string | null;
    destination: string;
    limit?: number;
  }): Promise<LiveBusRouteEvidence[]> {
    if (this.skipMysql) return [];

    const maxRoutes = params.limit ?? 4;
    const destination = params.destination.trim();
    const origin = params.origin?.trim() || '';
    if (!destination) return [];

    try {
      const candidates = await prisma.route.findMany({
        where: {
          status: RouteStatus.ACTIVE,
          deletedAt: null,
        },
        include: {
          operator: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: [{ price: 'asc' }, { departureTime: 'asc' }],
        take: 60,
      });

      const matched = candidates
        .filter((route) => {
          const destOk = cityMatches(route.destination, destination);
          if (!destOk) return false;
          if (!origin) return true;
          return cityMatches(route.origin, origin);
        })
        .slice(0, maxRoutes);

      if (matched.length === 0) return [];

      const operatorIds = Array.from(new Set(matched.map((r) => r.operatorId)));

      const [ratingGroups, recentReviews] = await Promise.all([
        prisma.operatorReview.groupBy({
          by: ['operatorId'],
          where: {
            operatorId: { in: operatorIds },
            status: ReviewStatus.VISIBLE,
          },
          _avg: { rating: true },
          _count: { id: true },
        }),
        prisma.operatorReview.findMany({
          where: {
            operatorId: { in: operatorIds },
            status: ReviewStatus.VISIBLE,
            comment: { not: null },
          },
          select: {
            operatorId: true,
            rating: true,
            comment: true,
          },
          orderBy: { createdAt: 'desc' },
          take: operatorIds.length * 2,
        }),
      ]);

      const ratingByOp = new Map(
        ratingGroups.map((g) => [
          g.operatorId,
          {
            avg: g._avg.rating ? Math.round(g._avg.rating * 10) / 10 : 0,
            count: g._count.id,
          },
        ])
      );

      const snippetByOp = new Map<string, string>();
      for (const rev of recentReviews) {
        if (!snippetByOp.has(rev.operatorId) && rev.comment && rev.comment.trim().length > 0) {
          snippetByOp.set(rev.operatorId, `${rev.rating}★: "${rev.comment.trim().slice(0, 140)}"`);
        }
      }

      return matched.map((route, idx) => {
        const opName =
          `${route.operator.firstName || ''} ${route.operator.lastName || ''}`.trim() ||
          'Nhà xe đối tác VeXeViet';
        const stats = ratingByOp.get(route.operatorId);
        return {
          refId: `BUS-${idx + 1}`,
          routeId: route.id,
          operatorId: route.operatorId,
          operatorName: opName,
          origin: route.origin,
          destination: route.destination,
          busType: route.busType,
          departureTime: route.departureTime.toISOString(),
          durationMinutes: route.duration,
          priceVnd: Number(route.price),
          averageRating: stats?.avg ?? 0,
          reviewCount: stats?.count ?? 0,
          recentReviewSnippet: snippetByOp.get(route.operatorId) ?? null,
        };
      });
    } catch (err) {
      logger.warn(`Live bus route retrieval skipped: ${(err as Error).message}`);
      return [];
    }
  }
}
