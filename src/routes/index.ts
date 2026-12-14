import express from 'express';
import { AuthRoutes } from '../app/modules/auth/auth.route';
import { UserRoutes } from '../app/modules/user/user.route';
import { TripRoutes } from '../app/modules/trip/trip.route';
import { EventRoutes } from '../app/modules/event/event.route';
import { ChatRoutes } from '../app/modules/chat/chat.routes';
import { MessageRoutes } from '../app/modules/message/message.routes';
import { DisclaimerRoutes } from '../app/modules/disclaimer/disclaimer.route';
import { PlaceRoutes } from '../app/modules/place/place.route';
import { DealRoutes } from '../app/modules/deal/deal.route';
import { PlanRoutes } from '../app/modules/plan/plan.route';
import { SubscriptionRoutes } from '../app/modules/subscription/subscription.route';
import { NotificationRoutes } from '../app/modules/notification/notification.routes';
import { AdminRoutes } from '../app/modules/admin/admin.route';
import { DestinationRoutes } from '../app/modules/destination/destination.route';
import { FaqRoutes } from '../app/modules/faq/faq.route';
import { VerificationRoutes } from '../app/modules/verification/verification.route';
import { objectIdParam } from '../app/middlewares/validateObjectId';
const router = express.Router();

// `:id` must be a 24-hex ObjectId on these routers (400 INVALID_ID otherwise).
// Not applied to /place (Google place ids) or /destination (accepts slugs).
UserRoutes.param('id', objectIdParam());
TripRoutes.param('id', objectIdParam());
EventRoutes.param('id', objectIdParam());
ChatRoutes.param('id', objectIdParam(['admin-chat']));
MessageRoutes.param('id', objectIdParam());
DealRoutes.param('id', objectIdParam());
PlanRoutes.param('id', objectIdParam());
SubscriptionRoutes.param('id', objectIdParam());
NotificationRoutes.param('id', objectIdParam());

const apiRoutes = [
  {
    path: '/user',
    route: UserRoutes,
  },
  {
    path: '/auth',
    route: AuthRoutes,
  },
  {
    path: '/trip',
    route: TripRoutes,
  },
  {
    path: '/event',
    route: EventRoutes,
  },
  {
    path: "/chat",
    route: ChatRoutes
  },
  {
    path: "/message",
    route: MessageRoutes
  },
  {
    path: "/disclaimer",
    route: DisclaimerRoutes
  },
  {
    path: "/place",
    route: PlaceRoutes
  },
  {
    path: "/deal",
    route: DealRoutes
  },
  {
    path: "/plan",
    route: PlanRoutes
  },
  {
    path: "/subscription",
    route: SubscriptionRoutes
  },
  {
    path: "/notification",
    route: NotificationRoutes
  },
  {
    path: "/admin",
    route: AdminRoutes
  },
  {
    path: "/destination",
    route: DestinationRoutes
  },
  {
    path: "/faq",
    route: FaqRoutes
  },
  {
    path: "/verification",
    route: VerificationRoutes
  }
];

apiRoutes.forEach(route => router.use(route.path, route.route));

// GET /api/v1 — small JSON index
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Seluna API v1',
    data: { routes: apiRoutes.map(r => r.path), health: '/health' },
  });
});

export default router;
