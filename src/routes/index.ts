import { Router } from 'express';
import { authRouter } from './auth.js';
import { friendsRouter } from './friends.js';
import { healthRouter } from './health.js';
import { mapRouter } from './map.js';
import { postsRouter } from './posts.js';
import { trackingRouter } from './tracking.js';
import { teamsRouter } from './teams.js';
import { usersRouter } from './users.js';

export const routes = Router();

routes.use(healthRouter);
routes.use(authRouter);
routes.use(mapRouter);
routes.use(trackingRouter);
routes.use(teamsRouter);
routes.use(friendsRouter);
routes.use(postsRouter);
routes.use(usersRouter);
