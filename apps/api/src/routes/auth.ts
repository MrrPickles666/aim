import { Router, type IRouter, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

export const router: IRouter = Router();

const JWT_SECRET = process.env['JWT_SECRET'] ?? 'dev-secret-change-in-production';

const GitHubCallbackSchema = z.object({
  code: z.string(),
});

/** POST /auth/github — exchange GitHub OAuth code for AIM JWT */
router.post('/github', async (req: Request, res: Response): Promise<void> => {
  const parse = GitHubCallbackSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Missing OAuth code' });
    return;
  }

  const clientId = process.env['GITHUB_CLIENT_ID'];
  const clientSecret = process.env['GITHUB_CLIENT_SECRET'];

  if (!clientId || !clientSecret) {
    res.status(503).json({ error: 'OAuth not configured' });
    return;
  }

  // Exchange code for GitHub access token
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code: parse.data.code }),
  });

  const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tokenData.access_token) {
    res.status(401).json({ error: tokenData.error ?? 'OAuth exchange failed' });
    return;
  }

  // Fetch GitHub user info
  const userRes = await fetch('https://api.github.com/user', {
    headers: { Authorization: `token ${tokenData.access_token}` },
  });
  const user = (await userRes.json()) as { login: string; id: number; avatar_url: string };

  const aimToken = jwt.sign(
    { sub: String(user.id), login: user.login, avatar: user.avatar_url },
    JWT_SECRET,
    { expiresIn: '30d' }
  );

  res.json({ token: aimToken, login: user.login });
});
