import { Router, type IRouter } from 'express';

export const router: IRouter = Router();

router.get('/', (_req, res) => {
  res.json({ status: 'ok', version: '0.1.0', ts: new Date().toISOString() });
});
