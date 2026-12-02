import { Router, IRouter } from 'express';
import routeRoutes from './route.routes';
import searchRoutes from './search.routes';
import travelRoutes from '../travel/travel.routes';

const router: IRouter = Router();

router.use('/routes', routeRoutes);
router.use('/search', searchRoutes);
router.use('/travel', travelRoutes);

export default router;
