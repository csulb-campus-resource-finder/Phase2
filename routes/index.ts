import { Router } from 'express';

import { CarpoolController } from '../controllers/carpool.controller';
import { CommunityHubController } from '../controllers/communityHub.controller';
import studyGroupRoutes from './studyGroup.routes';

const router = Router();

// UC #12: Unified Community Engagement Action & Safe Zones
router.post('/community/actions', CommunityHubController.executeCommunityAction);
router.get('/community/safe-zones', CommunityHubController.getSafeMeetupZones);

// Feature #20 & UC #20: Club Directory
router.get('/clubs', CommunityHubController.browseClubs);
router.post('/clubs/:clubId/report-link', CommunityHubController.reportBrokenClubLink);

// Feature #22: Peer Study Group Matcher
router.use('/study-groups', studyGroupRoutes);

// UC #8 & UC #18: Carpool Matching & In-App Requests
router.post('/carpool/search', CarpoolController.searchOrCreatePost);
router.post('/carpool/requests', CarpoolController.sendMatchRequest);
router.patch('/carpool/requests/:requestId', CarpoolController.respondToRequest);
router.post('/carpool/requests/:requestId/messages', CarpoolController.postInAppMessage);

export default router;