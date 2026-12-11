// src/routes/studyGroup.routes.ts
import { Router } from 'express';
import { StudyGroupController } from '../controllers/studyGroup.controller';

const studyGroupRouter = Router();

studyGroupRouter.post('/', StudyGroupController.createGroup);
studyGroupRouter.get('/', StudyGroupController.getGroups);
studyGroupRouter.post('/join', StudyGroupController.joinGroup);
studyGroupRouter.post('/leave', StudyGroupController.leaveGroup);
studyGroupRouter.post('/delete', StudyGroupController.deleteGroup);

export default studyGroupRouter;