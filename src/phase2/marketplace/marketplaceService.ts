export type ListingStatus = 'ACTIVE' | 'PENDING' | 'SOLD';

export interface SafeMeetupZone {
  id: string;
  zoneName: string;
  description: string;
}

export interface Listing {
  id: string;
  title: string;
  price: number; // 0 for FREE
  condition: string;
  description?: string;
  category?: string;
  status?: ListingStatus;
  imageUrl: string;
  sellerId: string;
  sellerName: string;
  safeMeetupZoneId?: string;
  safeMeetupZone?: string | SafeMeetupZone;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'seller';
  text: string;
  timestamp: string;
  type?: 'text' | 'meetup-selector' | 'meetup-confirmation' | 'payment-options';
}

export const DEFAULT_SAFE_MEETUP_ZONES: SafeMeetupZone[] = [
  {
    id: 'zone-up-lobby',
    zoneName: 'University Police Department Lobby',
    description: '24/7 monitored campus police lobby near main entrance.',
  },
  {
    id: 'zone-usu-desk',
    zoneName: 'University Student Union (USU) Information Desk',
    description: 'High-traffic central student hub with staff nearby.',
  },
  {
    id: 'zone-library-plaza',
    zoneName: 'University Library Main Entrance Plaza',
    description: 'Well-lit public plaza on campus.',
  },
];

const LISTING_STATUS_STORAGE_KEY = 'csulb_marketplace_listing_statuses_v1';
const SERVICE_LISTINGS_STORAGE_KEY = 'csulb_marketplace_service_listings_v1';

export function normalizeListingStatus(status?: string): ListingStatus {
  if (status === 'PENDING' || status === 'SOLD') return status;
  return 'ACTIVE';
}

export function readPersistedStatusMap(): Record<string, ListingStatus> {
  try {
    const raw = localStorage.getItem(LISTING_STATUS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const clean: Record<string, ListingStatus> = {};
    for (const [key, val] of Object.entries(parsed)) {
      clean[String(key)] = normalizeListingStatus(val);
    }
    return clean;
  } catch {
    return {};
  }
}

export function persistListingStatus(id: string | number, status: ListingStatus): Record<string, ListingStatus> {
  const current = readPersistedStatusMap();
  const updated: Record<string, ListingStatus> = {
    ...current,
    [String(id)]: normalizeListingStatus(status),
  };
  try {
    localStorage.setItem(LISTING_STATUS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('csulb:marketplace-status-updated'));
  } catch {}
  return updated;
}

export function applyPersistedStatuses<T extends { id: string | number; status?: string }>(items: T[]): Array<T & { status: ListingStatus }> {
  const statusMap = readPersistedStatusMap();
  return items.map((item) => {
    const key = String(item.id);
    const resolved = statusMap[key] ?? normalizeListingStatus(item.status);
    return {
      ...item,
      status: resolved,
    };
  });
}

const DEFAULT_LISTINGS: Listing[] = [
  {
    id: '1',
    title: 'Calculus 8th Edition - Stewart',
    price: 25,
    condition: 'Used',
    category: 'textbooks',
    status: 'ACTIVE',
    description: 'Used textbook in good condition. Minor highlighting.',
    imageUrl: 'https://via.placeholder.com/150',
    sellerId: 'nadhirah.michael-ho01@student.csulb.edu',
    sellerName: 'Alex',
    safeMeetupZoneId: 'zone-up-lobby',
    safeMeetupZone: 'University Police Department Lobby',
  },
  {
    id: '2',
    title: 'Free Desk Lamp',
    price: 0,
    condition: 'Good',
    category: 'furniture',
    status: 'ACTIVE',
    description: 'Moving out of dorm, free desk lamp working perfectly.',
    imageUrl: 'https://via.placeholder.com/150',
    sellerId: 'student2@student.csulb.edu',
    sellerName: 'Taylor',
    safeMeetupZoneId: 'zone-usu-desk',
    safeMeetupZone: 'University Student Union (USU) Information Desk',
  },
];

export class MarketplaceService {
  private listings: Listing[];

  constructor() {
    this.listings = this.loadInitialListings();
  }

  private loadInitialListings(): Listing[] {
    try {
      const raw = localStorage.getItem(SERVICE_LISTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Listing[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return applyPersistedStatuses(parsed);
        }
      }
    } catch {}
    return applyPersistedStatuses(DEFAULT_LISTINGS);
  }

  private saveListings(): void {
    try {
      localStorage.setItem(SERVICE_LISTINGS_STORAGE_KEY, JSON.stringify(this.listings));
    } catch {}
  }

  public createListing(data: Omit<Listing, 'id'>): Listing {
    const status = normalizeListingStatus(data.status ?? 'ACTIVE');
    const id = Math.random().toString(36).substring(2, 9);
    const safeMeetupZoneId = data.safeMeetupZoneId || DEFAULT_SAFE_MEETUP_ZONES[0].id;
    const newListing: Listing = {
      ...data,
      category: data.category || 'other',
      safeMeetupZoneId,
      status,
      id,
    };
    persistListingStatus(id, status);
    this.listings = applyPersistedStatuses([newListing, ...this.listings]);
    this.saveListings();
    return newListing;
  }

  public getListings(category?: string, status?: ListingStatus): Listing[] {
    this.listings = applyPersistedStatuses(this.listings);
    return this.listings.filter((item) => {
      const matchesCategory = category ? item.category === category : true;
      const matchesStatus = status ? normalizeListingStatus(item.status) === status : true;
      return matchesCategory && matchesStatus;
    });
  }

  public updateListingStatus(id: string, status: ListingStatus): Listing | undefined {
    const normalized = normalizeListingStatus(status);
    persistListingStatus(id, normalized);
    const target = this.listings.find((item) => String(item.id) === String(id));
    if (target) {
      target.status = normalized;
    }
    this.saveListings();
    return target;
  }

  // Test Suite Compatibility Aliases
  public createPost(data: any): any {
    return this.createListing(data);
  }

  public getPosts(category?: string): any[] {
    return this.getListings(category);
  }
}