// src/routes/studyGroup.routes.ts
import { Router } from 'express';
import { StudyGroupController } from '../controllers/studyGroup.controller';

const studyGroupRouter = Router();

studyGroupRouter.post('/', StudyGroupController.createGroup);
studyGroupRouter.get('/', StudyGroupController.getGroups);
studyGroupRouter.post('/join', StudyGroupController.joinGroup);

export default studyGroupRouter;