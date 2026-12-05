export interface UserGamificationProfile {
  userId: string;
  points: number;
  badges: string[];
}

export interface RedeemResult {
  success: boolean;
  error?: string;
  rewardTitle?: string;
  pointsSpent?: number;
  remainingPoints?: number;
  profile?: UserGamificationProfile;
}

export class RewardsEngine {
  private profiles: Map<string, UserGamificationProfile> = new Map();

  private getOrCreateProfile(userId: string): UserGamificationProfile {
    const normalizedId = String(userId).trim().toLowerCase();
    let profile = this.profiles.get(normalizedId);
    if (!profile) {
      profile = {
        userId: normalizedId,
        points: 340,
        badges: ['New Student', 'Campus Helper'],
      };
      this.profiles.set(normalizedId, profile);
    }
    return profile;
  }

  public awardPoints(userId: string, points: number, reason: string): UserGamificationProfile {
    const profile = this.getOrCreateProfile(userId);
    profile.points += points;

    if (profile.points >= 400 && !profile.badges.includes('Community Pillar')) {
      profile.badges.push('Community Pillar');
    }
    if (profile.points >= 500 && !profile.badges.includes('Beach Legend')) {
      profile.badges.push('Beach Legend');
    }

    this.profiles.set(profile.userId, profile);
    return profile;
  }

  public redeemReward(
    userId: string,
    rewardTitle: string,
    pointCost: number
  ): RedeemResult {
    const profile = this.getOrCreateProfile(userId);
    const cleanTitle = String(rewardTitle || '').trim();
    const numericCost = Number(pointCost);

    if (!cleanTitle || !Number.isFinite(numericCost) || numericCost <= 0) {
      return { success: false, error: 'Valid rewardTitle and positive pointCost are required.' };
    }

    if (profile.points < numericCost) {
      return {
        success: false,
        error: `Not enough points. Need ${numericCost} PTS, have ${profile.points} PTS.`,
      };
    }

    profile.points -= numericCost;
    if (!profile.badges.includes(cleanTitle)) {
      profile.badges.push(cleanTitle);
    }

    this.profiles.set(profile.userId, profile);

    return {
      success: true,
      rewardTitle: cleanTitle,
      pointsSpent: numericCost,
      remainingPoints: profile.points,
      profile,
    };
  }

  public getProfile(userId: string): UserGamificationProfile {
    return this.getOrCreateProfile(userId);
  }
}