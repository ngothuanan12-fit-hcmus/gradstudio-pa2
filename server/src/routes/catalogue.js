// docs/api/02-catalogue.md: six read-only routes, open to visitors.
import { Router } from 'express';
import { studioClock } from '../clock.js';
import { hasService, listExtras, listPhotos, listReviews, listServices, readOpeningHours } from '../db/catalogue.js';
import { invalid } from '../errors.js';

export default function catalogueRoutes({ config, pool }) {
  const router = Router();

  router.get('/services', async (_req, res) => {
    res.json(await listServices(pool));
  });

  router.get('/extras', async (_req, res) => {
    res.json(await listExtras(pool));
  });

  router.get('/photos', async (req, res) => {
    const { serviceId } = req.query;
    // Checked against the known services before it is used; a repeated parameter is an array, never a service.
    if (serviceId !== undefined && !(await hasService(pool, serviceId))) {
      throw invalid({ serviceId: 'Không có dịch vụ này.' });
    }
    res.json(await listPhotos(pool, serviceId ?? null));
  });

  router.get('/reviews', async (_req, res) => {
    res.json(await listReviews(pool));
  });

  router.get('/opening-hours', async (_req, res) => {
    res.json(await readOpeningHours(pool));
  });

  router.get('/clock', (_req, res) => {
    res.json(studioClock(config));
  });

  return router;
}
