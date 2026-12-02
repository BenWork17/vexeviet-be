import { Router, IRouter } from 'express';
import { adminOnly, authMiddleware } from '../middlewares/auth.middleware';
import { travelController } from './travel.controller';
import { validateTravelAnalyze, validateTravelAsk } from './travel.validator';

const router: IRouter = Router();

// Public Hybrid RAG Travel Itinerary Analysis & Q&A (rate-limited at API Gateway)
router.post('/analyze', validateTravelAnalyze, travelController.analyzeTrip);
router.post('/rag/ask', validateTravelAsk, travelController.askRagConcierge);
router.get('/rag/status', travelController.getRagStatus);

// Admin-only corpus sync & vector re-indexing
router.post('/rag/reindex', authMiddleware, adminOnly, travelController.reindexRag);

export default router;
