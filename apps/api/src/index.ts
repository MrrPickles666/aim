import express, { type Application } from 'express';
import cors from 'cors';
import { router as syncRouter } from './routes/sync.js';
import { router as authRouter } from './routes/auth.js';
import { router as healthRouter } from './routes/health.js';
import { migrate } from './db/client.js';

const app: Application = express();
const PORT = process.env['PORT'] ?? 3001;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.use('/health', healthRouter);
app.use('/auth', authRouter);
app.use('/sync', syncRouter);

app.listen(PORT, async () => {
  await migrate();
  console.log(`AIM API running on http://localhost:${PORT}`);
});

export default app;
