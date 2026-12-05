export interface StudentOrganizationModel {
  id: string;
  orgName: string;
  email: string;
  discordLink: string;
}

export interface CampusEventModel {
  id: string;
  orgId: string;
  eventName: string;
  eventDate: string | Date;
  location: string;
}

export interface EventRSVPModel {
  id?: string;
  eventId: string;
  userId: string;
  status: string;
}

export interface CampusEvent {
  id: string;
  orgId?: string;
  eventName?: string;
  eventDate?: string | Date;
  title: string;
  organization: string;
  date: string;
  location: string;
  rsvps: string[];
  attendees?: string[];
}

export interface StudentClub {
  id: string;
  orgName?: string;
  email?: string;
  discordLink?: string;
  name: string;
  category: string;
  discordUrl: string;
  meetingTime: string;
  location: string;
}

export class EventsAndClubsService {
  private events: CampusEvent[] = [
    {
      id: 'ev1',
      orgId: 'org-asi',
      eventName: 'Week of Welcome',
      eventDate: '2026-09-02T10:00:00.000Z',
      title: 'Week of Welcome',
      organization: 'ASI',
      date: 'Sept 2, 2026',
      location: "Speaker's Lawn",
      rsvps: [],
      attendees: [],
    },
    {
      id: 'ev2',
      orgId: 'org-beach-events',
      eventName: 'Campus Movie Night',
      eventDate: '2026-10-15T19:30:00.000Z',
      title: 'Campus Movie Night',
      organization: 'Beach Events',
      date: 'Oct 15, 2026',
      location: 'USU West Lawn',
      rsvps: [],
      attendees: [],
    },
  ];

  private clubs: StudentClub[] = [
    {
      id: 'c1',
      orgName: 'ACM CSULB',
      email: 'acm@csulb.edu',
      discordLink: 'https://discord.com/invite/zYRBYU2nqD',
      name: 'ACM CSULB',
      category: 'Technology',
      discordUrl: 'https://discord.com/invite/zYRBYU2nqD',
      meetingTime: 'Wednesdays 5:00 PM',
      location: 'ECS 302',
    },
    {
      id: 'c2',
      orgName: 'IEEE CSULB',
      email: 'ieee@csulb.edu',
      discordLink: 'https://discord.com/invite/EWVPk4H',
      name: 'IEEE CSULB',
      category: 'Engineering',
      discordUrl: 'https://discord.com/invite/EWVPk4H',
      meetingTime: 'Thursdays 6:00 PM',
      location: 'VEC 112',
    },
  ];

  public buildRsvpPayload(eventId: string, userId: string, status = 'Attending'): EventRSVPModel {
    return {
      eventId,
      userId,
      status,
    };
  }

  public rsvpEvent(eventId: string, userId: string, status = 'Attending'): boolean {
    const event = this.events.find((e) => e.id === eventId);
    if (!event) return false;

    if (!event.attendees) {
      event.attendees = [];
    }

    if (event.attendees.includes(userId)) {
      return false;
    }

    event.attendees.push(userId);
    if (!event.rsvps.includes(`${userId}:${status}`)) {
      event.rsvps.push(`${userId}:${status}`);
    }

    return true;
  }

  public getEvents(): CampusEvent[] {
    return this.events;
  }

  public getClubs(): StudentClub[] {
    return this.clubs;
  }
}