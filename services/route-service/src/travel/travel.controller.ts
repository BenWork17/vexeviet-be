import { Request, Response, NextFunction } from 'express';
import { getRequestId } from '@vexeviet/common';
import { travelAiService, TravelAiService } from './travel-ai.service';
import type { TravelAnalyzeRequest } from './travel.types';
import type { TravelAskRequest } from './rag/rag.types';

export class TravelController {
  private readonly service: TravelAiService;

  constructor(service: TravelAiService = travelAiService) {
    this.service = service;
  }

  analyzeTrip = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = req.body as TravelAnalyzeRequest;
      const { result, meta } = await this.service.analyzeTrip(payload);

      res.status(200).json({
        success: true,
        data: result,
        meta,
        requestId: getRequestId(),
      });
    } catch (error) {
      next(error);
    }
  };

  askRagConcierge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = req.body as TravelAskRequest;
      const { result, meta } = await this.service.askTravelConcierge(payload);

      res.status(200).json({
        success: true,
        data: result,
        meta,
        requestId: getRequestId(),
      });
    } catch (error) {
      next(error);
    }
  };

  getRagStatus = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const status = await this.service.getRagStatus();
      res.status(200).json({
        success: true,
        data: status,
        requestId: getRequestId(),
      });
    } catch (error) {
      next(error);
    }
  };

  reindexRag = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const status = await this.service.reindexRag();
      res.status(200).json({
        success: true,
        data: status,
        message: 'Travel RAG knowledge corpus synced and re-indexed successfully',
        requestId: getRequestId(),
      });
    } catch (error) {
      next(error);
    }
  };
}

export const travelController = new TravelController();
