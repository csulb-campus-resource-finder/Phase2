export type StudyMode = 'IN_PERSON' | 'REMOTE' | 'HYBRID';

export interface StudyGroup {
  id: string;
  courseCode: string;
  title: string;
  description: string;
  mode: StudyMode;
  maxMembers: number;
  createdAt?: string | Date;
}

export interface StudyGroupMember {
  id: string;
  studyGroupId: string;
  userId: string;
  joinedAt?: string | Date;
}

export interface CreateStudyGroupDTO {
  courseCode: string;
  title: string;
  description: string;
  mode: StudyMode;
  maxMembers?: number;
  creatorId?: string;
  creatorEmail?: string;
  creatorName?: string;
}

export interface JoinStudyGroupDTO {
  groupId: string;
  studyGroupId?: string;
  userId?: string;
  userEmail?: string;
  userName?: string;
}