// Imports the React library along with useState and useEffect hooks from 'react'.
import React, { useState, useEffect } from 'react';
// Phase 1 frontend component imports
import { LoginPortal } from './LoginPortal';
import { LoginWith2FA } from './LoginWith2FA';
import { CampusMap } from './CampusMap';
import { IndoorNavigator } from './IndoorNavigator';
import { BasicNeedsDirectory } from './BasicNeedsDirectory';
import { PersonalDashboard } from './PersonalDashboard';
import { ScheduleViewer } from './ScheduleViewer';
import { ProfilePage } from './ProfilePage';
import MFASetup from './MFASetup';
import { AboutPage } from './AboutPage';
import { AuthAndProfileModal } from './AuthandProfileModal';
import { ExternalLinks } from './ExternalLinks';
import { OfflineBanner, OfflineFeatureNotice, OFFLINE_READY_TABS, useOnlineStatus } from './OfflineBanner';
// Phase 2 feature imports
import { SellerChatModal } from '../phase2/SellerChatModal';
import { EventsAndClubsService, CampusEvent, StudentClub } from '../phase2/events/eventsService.js';
import {
  LiveEventsService,
  CSULBEvent,
  CSULBOrganization,
  CSULB_ENGAGE_EVENTS_URL,
  CSULB_ENGAGE_ORGS_URL,
} from '../phase2/events/liveEventsService.js';
import { getActiveMarketplaceSession, buildMarketplaceHeaders } from '../phase2/utils/marketplaceAuth.js';
import { StudyGroupsView } from '../phase2/StudyGroupsViews';
import {
  DEFAULT_SAFE_MEETUP_ZONES,
  ListingStatus as MarketplaceListingStatus,
  SafeMeetupZone,
  applyPersistedStatuses,
  normalizeListingStatus as normalizeMarketplaceStatus,
  persistListingStatus,
} from '../phase2/marketplace/marketplaceService.js';
import { fetchSafeMeetupZones } from '../phase2/services/api.js';
import { FoodAndStudySpotsPanel } from '../components/FoodAndStudySpotsPanel';
import { CampusExperienceDashboard } from '../components/CampusExperienceDashboard';
import { CarpoolMatchSearch } from '../components/CarpoolMatchSearch';
import { CarpoolPostForm } from '../components/CarpoolPostForm';
import { CarpoolProfileCard } from '../components/CarpoolProfileCard';
import {
  carpoolApi,
  type CarpoolPost,
  type CarpoolMatchRequest,
  type MyCarpoolRequest,
} from '../phase2/services/carpool.service';

// Dynamically resolves and creates URL references to asset files in src/.
const logoImage = new URL('../logo.png', import.meta.url).href;
const campusBgImage = new URL('../campus-bg.jpg', import.meta.url).href;

export const CLASS_COLOR_PALETTE = [
  { name: 'CSULB Gold', hex: '#FFC72C', bg: '#FFFBEB', border: '#F59E0B', text: '#92400E' },
  { name: 'Beach Navy', hex: '#002B49', bg: '#F0F9FF', border: '#0284C7', text: '#0369A1' },
  { name: 'Emerald', hex: '#059669', bg: '#ECFDF5', border: '#10B981', text: '#065F46' },
  { name: 'Purple', hex: '#7C3AED', bg: '#F5F3FF', border: '#8B5CF6', text: '#5B21B6' },
  { name: 'Coral Red', hex: '#DC2626', bg: '#FEF2F2', border: '#EF4444', text: '#991B1B' },
  { name: 'Teal', hex: '#0D9488', bg: '#F0FDFA', border: '#14B8A6', text: '#115E59' },
];

const SCHEDULE_COLORS_KEY = 'csulb_schedule_course_colors';

export function getCourseColorsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SCHEDULE_COLORS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setCourseColor(courseCode: string, hexColor: string): Record<string, string> {
  const current = getCourseColorsMap();
  const updated = {
    ...current,
    [courseCode.trim()]: hexColor,
  };
  try {
    localStorage.setItem(SCHEDULE_COLORS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('csulb:schedule-colors-updated'));
  } catch {}
  return updated;
}

export function getDefaultColorForCourse(courseCode: string, index = 0): string {
  const saved = getCourseColorsMap()[courseCode.trim()];
  if (saved) return saved;
  return CLASS_COLOR_PALETTE[index % CLASS_COLOR_PALETTE.length].hex;
}

interface ParsedClass {
  course_code: string;
  time_window: string;
  location: string;
}

interface ICSClassItem {
  course_code: string;
  start_time: string;
  end_time: string;
  day: string;
  location: string;
}

interface UserAccount {
  email: string;
  username: string;
  role: string;
}

interface Listing {
  id: number | string;
  sellerId?: string;
  seller_email?: string;
  title: string;
  description: string;
  price: number;
  category?: string;
  safeMeetupZoneId?: string;
  status?: MarketplaceListingStatus;
  image_data?: string | null;
  imageUrl?: string;
  created_at?: string;
}

const MARKETPLACE_STATUS_STYLES: Record<MarketplaceListingStatus, React.CSSProperties> = {
  ACTIVE: { background: '#DCFCE7', color: '#166534' },
  PENDING: { background: '#FEF3C7', color: '#92400E' },
  SOLD: { background: '#FEE2E2', color: '#991B1B' },
};

export interface UserGamificationProfile {
  userId: string;
  points: number;
  badges: string[];
}

export interface RedeemableBadge {
  id: string;
  name: string;
  cost: number;
  icon: string;
  description: string;
  category: 'Badge' | 'Reward' | 'Physical Award';
}

export class RewardsEngine {
  private profiles: Map<string, UserGamificationProfile> = new Map();

  private catalog: RedeemableBadge[] = [
    { id: 'b1', name: 'Campus VIP', cost: 150, icon: '🌟', description: 'Exclusive badge highlighting top community contributors.', category: 'Badge' },
    { id: 'b2', name: 'Night Owl Coder', cost: 200, icon: '💻', description: 'Awarded for late-night commits and repository updates.', category: 'Badge' },
    { id: 'b3', name: 'Beach Legend', cost: 350, icon: '🌴', description: 'Ultimate CSULB student status badge with priority perk multipliers.', category: 'Badge' },
    { id: 'b4', name: 'Hackathon Champion', cost: 250, icon: '⚡', description: 'Unlocked by building top-tier campus projects and winning hackathons.', category: 'Badge' },
    { id: 'b5', name: 'Open Source Contributor', cost: 180, icon: '🌐', description: 'Recognizes active participation in student developer organizations and public repositories.', category: 'Badge' },
    { id: 'b6', name: "Dean's List Achiever", cost: 300, icon: '🎓', description: 'Showcases academic excellence and high cumulative GPA status.', category: 'Badge' },
    { id: 'b7', name: 'Peer Mentor', cost: 220, icon: '🤝', description: 'Awarded to tutors and mentors supporting fellow classmates.', category: 'Badge' },
    { id: 'r1', name: '$10 Campus Bookstore Gift Card', cost: 300, icon: '📚', description: 'Valid for textbooks, stationery, and CSULB merch.', category: 'Reward' },
    { id: 'r2', name: 'Free Coffee Pass at USU', cost: 100, icon: '☕', description: 'Enjoy a free artisan drink at the University Student Union.', category: 'Reward' },
    { id: 'p1', name: 'CSULB Branded Lanyard & ID Holder', cost: 120, icon: '🔑', description: 'Physical award pickup at the USU Information Desk.', category: 'Physical Award' },
    { id: 'p2', name: 'Stainless Steel Beach Water Bottle', cost: 250, icon: '🍼', description: 'Insulated campus water bottle to keep drinks cold all day.', category: 'Physical Award' },
    { id: 'p3', name: 'Official CSULB Embroidered Hoodie', cost: 600, icon: '🧥', description: 'Cozy gold & black campus hoodie for chilly lecture halls.', category: 'Physical Award' },
  ];

  private storageKey(userId: string): string {
    return `csulb_perk_points_${(userId || 'guest').trim().toLowerCase()}`;
  }

  // Badges are saved per user too, so redeemed badges survive logging out and refreshing.
  private badgesKey(userId: string): string {
    return `csulb_perk_badges_${(userId || 'guest').trim().toLowerCase()}`;
  }

  private saveProfile(userId: string, profile: UserGamificationProfile): void {
    try {
      localStorage.setItem(this.storageKey(userId), String(profile.points));
      localStorage.setItem(this.badgesKey(userId), JSON.stringify(profile.badges));
    } catch {}
  }

  public awardPoints(userId: string, points: number, _reason: string): UserGamificationProfile {
    const profile = this.getProfile(userId);
    profile.points += points;

    if (profile.points >= 400 && !profile.badges.includes('Community Pillar')) {
      profile.badges.push('Community Pillar');
    }
    if (profile.points >= 500 && !profile.badges.includes('Beach Legend')) {
      profile.badges.push('Beach Legend');
    }

    this.profiles.set(userId, profile);
    this.saveProfile(userId, profile);
    return profile;
  }

  public getProfile(userId: string): UserGamificationProfile {
    const existing = this.profiles.get(userId);
    let points = existing ? existing.points : 340;
    let badges: string[] = existing ? existing.badges : ['New Student', 'Campus Helper'];
    try {
      const saved = localStorage.getItem(this.storageKey(userId));
      if (saved !== null && !Number.isNaN(Number(saved))) {
        points = Number(saved);
      }
      const savedBadges = JSON.parse(localStorage.getItem(this.badgesKey(userId)) || 'null');
      if (Array.isArray(savedBadges)) {
        badges = savedBadges.map(String);
      }
    } catch {}
    const profile: UserGamificationProfile = existing
      ? { ...existing, points, badges }
      : { userId, points, badges };
    this.profiles.set(userId, profile);
    return profile;
  }

  // Replace this device's copy with the balance saved on the server.
  public setProfile(userId: string, points: number, badges: string[]): UserGamificationProfile {
    const profile: UserGamificationProfile = { userId, points, badges: [...badges] };
    this.profiles.set(userId, profile);
    this.saveProfile(userId, profile);
    return profile;
  }

  public getCatalog(): RedeemableBadge[] {
    return this.catalog;
  }

  public purchaseItem(userId: string, itemId: string): { success: boolean; message: string; profile: UserGamificationProfile } {
    const profile = this.getProfile(userId);
    const item = this.catalog.find((i) => i.id === itemId);

    if (!item) {
      return { success: false, message: 'Item not found in catalog.', profile };
    }

    if (profile.points < item.cost) {
      return { success: false, message: `Insufficient points! You need ${item.cost} PTS but only have ${profile.points} PTS.`, profile };
    }

    profile.points -= item.cost;

    if (item.category === 'Badge' && !profile.badges.includes(item.name)) {
      profile.badges.push(item.name);
    }

    this.profiles.set(userId, profile);
    this.saveProfile(userId, profile);
    return {
      success: true,
      message: `Successfully checked out "${item.name}"! Check your email for pickup/redemption instructions.`,
      profile,
    };
  }
}

const eventsService = new EventsAndClubsService();
const liveEventsService = new LiveEventsService();
const rewardsEngine = new RewardsEngine();

function extractListingsArray(data: any): Listing[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.listings)) return data.listings;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

function CreateListingFormWithPhoto({
  defaultSellerEmail,
  currentUserRole,
  onBack,
  onPostSuccess,
}: {
  defaultSellerEmail: string;
  currentUserRole: string;
  onBack: () => void;
  onPostSuccess: () => void;
}) {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('textbooks');
  const [safeMeetupZones, setSafeMeetupZones] = useState<SafeMeetupZone[]>(DEFAULT_SAFE_MEETUP_ZONES);
  const [safeMeetupZoneId, setSafeMeetupZoneId] = useState<string>(DEFAULT_SAFE_MEETUP_ZONES[0].id);
  const [description, setDescription] = useState('');
  const [sellerEmail, setSellerEmail] = useState(defaultSellerEmail);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchSafeMeetupZones()
      .then((data) => {
        const zones: SafeMeetupZone[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data?.zones)
              ? data.zones
              : [];
        if (zones.length > 0) {
          setSafeMeetupZones(zones);
          setSafeMeetupZoneId((prev) => (zones.some((z) => z.id === prev) ? prev : zones[0].id));
        }
      })
      .catch(() => {});
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveEmail = (sellerEmail || defaultSellerEmail || getActiveMarketplaceSession()?.email || '')
      .trim()
      .toLowerCase();
    const effectiveRole = (currentUserRole || getActiveMarketplaceSession()?.role || '').trim();

    if (!effectiveEmail || !effectiveRole) {
      alert('You must be signed in with both an email address and a role to publish a listing.');
      return;
    }

    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      alert('Price must be $0.00 or greater.');
      return;
    }

    setLoading(true);

    try {
      const baseHeaders = buildMarketplaceHeaders(false);
      const requestHeaders: Record<string, string> = {
        ...baseHeaders,
        'x-user-email': effectiveEmail,
        'x-user-role': effectiveRole,
      };

      let res: Response;
      if (imageFile) {
        const formData = new FormData();
        formData.append('sellerId', effectiveEmail);
        formData.append('seller_email', effectiveEmail);
        formData.append('title', title.trim());
        formData.append('price', String(numericPrice));
        formData.append('category', category);
        formData.append('safeMeetupZoneId', safeMeetupZoneId);
        formData.append('description', description.trim());
        formData.append('status', 'ACTIVE');
        formData.append('image', imageFile);

        res = await fetch('/api/v1/marketplace/listings', {
          method: 'POST',
          headers: requestHeaders,
          body: formData,
        });
      } else {
        const fallbackImage = 'https://via.placeholder.com/300x180?text=CSULB+Listing';
        res = await fetch('/api/v1/marketplace/listings', {
          method: 'POST',
          headers: {
            ...requestHeaders,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sellerId: effectiveEmail,
            seller_email: effectiveEmail,
            title: title.trim(),
            price: numericPrice,
            category,
            safeMeetupZoneId,
            description: description.trim(),
            status: 'ACTIVE',
            imageUrl: fallbackImage,
            image_data: fallbackImage,
          }),
        });
      }

      const rawText = await res.text();
      let parsedData: any = {};
      try {
        parsedData = rawText ? JSON.parse(rawText) : {};
      } catch {
        parsedData = { error: rawText };
      }

      if (res.ok) {
        const created = parsedData?.listing ?? parsedData;
        const createdId = created?.id;
        if (createdId !== undefined && createdId !== null) {
          persistListingStatus(
            createdId,
            normalizeMarketplaceStatus(created?.status ?? parsedData?.status ?? 'ACTIVE')
          );
        }
        rewardsEngine.awardPoints(effectiveEmail, 25, 'Published a marketplace listing with photo');
        alert('Listing published to NeonDB (+25 reward points earned)!');
        onPostSuccess();
      } else {
        alert(parsedData.error || parsedData.message || `Failed to publish listing (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Network error publishing listing:', err);
      alert('Network error publishing listing.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ background: '#FFFFFF', padding: '1.75rem', borderRadius: '1.25rem', marginBottom: '24px', border: '1px solid #E5E7EB', boxShadow: '0 4px 6px rgba(0,0,0,0.04)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h3 style={{ margin: 0, color: '#111827', fontSize: '18px', fontWeight: '800' }}>🛍️ Create Marketplace Listing</h3>
        <button type="button" onClick={onBack} style={{ background: 'none', border: 'none', fontWeight: 'bold', cursor: 'pointer', color: '#6B7280' }}>✕ Cancel</button>
      </div>

      <div style={{ marginBottom: '14px' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px', color: '#374151' }}>Seller Email / User ID</label>
        <input
          type="email"
          value={sellerEmail}
          onChange={(e) => setSellerEmail(e.target.value)}
          placeholder="seller@student.csulb.edu"
          required
          style={{ width: '100%', padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', boxSizing: 'border-box', background: '#F9FAFB' }}
        />
      </div>

      <div style={{ marginBottom: '14px' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px', color: '#374151' }}>Item Title</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. CSULB Textbook - CECS 323" required style={{ width: '100%', padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
      </div>

      <div style={{ marginBottom: '14px' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px', color: '#374151' }}>Category</label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', boxSizing: 'border-box', background: '#FFFFFF' }}>
          <option value="textbooks">Textbooks</option>
          <option value="electronics">Electronics</option>
          <option value="furniture">Furniture</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div style={{ marginBottom: '14px' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px', color: '#374151' }}>Safe Meetup Zone</label>
        <select
          value={safeMeetupZoneId}
          onChange={(e) => setSafeMeetupZoneId(e.target.value)}
          style={{ width: '100%', padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', boxSizing: 'border-box', background: '#FFFFFF' }}
        >
          {safeMeetupZones.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.zoneName}
            </option>
          ))}
        </select>
      </div>

      <div style={{ marginBottom: '14px' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px', color: '#374151' }}>Price ($)</label>
        <input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="45.00" required style={{ width: '100%', padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
      </div>

      <div style={{ marginBottom: '14px' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px', color: '#374151' }}>Description</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Condition, pickup location on campus..." rows={3} style={{ width: '100%', padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
      </div>

      <div style={{ marginBottom: '16px' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '6px', color: '#374151' }}>Upload Listing Photo</label>
        <input type="file" accept="image/*" onChange={handleImageChange} style={{ fontSize: '14px', width: '100%', padding: '8px', background: '#F9FAFB', border: '1px solid #D1D5DB', borderRadius: '0.5rem' }} />
        {imagePreview && (
          <div style={{ marginTop: '10px', textAlign: 'center' }}>
            <img src={imagePreview} alt="Preview" style={{ maxWidth: '100%', height: '140px', objectFit: 'cover', borderRadius: '0.5rem', border: '1px solid #E5E7EB' }} />
          </div>
        )}
      </div>

      <button type="submit" disabled={loading} style={{ width: '100%', background: '#FFC72C', color: '#111827', padding: '12px', border: 'none', borderRadius: '0.75rem', fontWeight: '800', cursor: 'pointer' }}>
        {loading ? 'Publishing to NeonDB...' : 'Publish Listing'}
      </button>
    </form>
  );
}

function RewardsShopView({ profile, onCheckout }: { profile: UserGamificationProfile; onCheckout: (itemId: string) => void }) {
  const catalog = rewardsEngine.getCatalog();

  return (
    <div>
      <div style={{ background: 'linear-gradient(135deg, #002B49 0%, #004b7a 100%)', borderRadius: '1rem', padding: '2rem', color: '#FFFFFF', marginBottom: '2rem', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
        <span style={{ background: '#FFC72C', color: '#002B49', padding: '4px 10px', borderRadius: '1rem', fontSize: '12px', fontWeight: '900', textTransform: 'uppercase' }}>
          Campus Rewards & Unlockable Badges
        </span>
        <h2 style={{ margin: '12px 0 6px 0', fontSize: '28px', fontWeight: '900' }}>Perk Points Store & Badges</h2>
        <p style={{ margin: 0, color: '#E0F2FE', fontSize: '15px' }}>Spend your points to unlock achievement badges, gift cards, and physical campus awards!</p>

        <div style={{ display: 'flex', gap: '30px', marginTop: '20px', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: '13px', color: '#93C5FD', display: 'block' }}>Your Balance</span>
            <span style={{ fontSize: '36px', fontWeight: '900', color: '#FFC72C' }}>{profile.points} PTS</span>
          </div>
          <div>
            <span style={{ fontSize: '13px', color: '#93C5FD', display: 'block' }}>Active Badges</span>
            <span style={{ fontSize: '24px', fontWeight: '800' }}>{profile.badges.length} Unlocked</span>
          </div>
        </div>
      </div>

      <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', marginBottom: '14px' }}>🏅 Your Unlocked Badges</h3>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '32px' }}>
        {profile.badges.map((badge, idx) => (
          <div key={idx} style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '14px 20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '24px' }}>✨</span>
            <div>
              <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#111827' }}>{badge}</h4>
              <span style={{ fontSize: '11px', color: '#059669', fontWeight: '700' }}>Equipped Profile Badge</span>
            </div>
          </div>
        ))}
      </div>

      <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', marginBottom: '14px' }}>🛍️ Catalog & Checkout Store</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px' }}>
        {catalog.map((item) => {
          const canAfford = profile.points >= item.cost;
          const alreadyOwned = item.category === 'Badge' && profile.badges.includes(item.name);

          let badgeBg = '#F3E8FF';
          let badgeColor = '#7C3AED';
          if (item.category === 'Reward') {
            badgeBg = '#E0F2FE';
            badgeColor = '#0369A1';
          } else if (item.category === 'Physical Award') {
            badgeBg = '#FEF3C7';
            badgeColor = '#D97706';
          }

          return (
            <div key={item.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '32px' }}>{item.icon}</span>
                  <span style={{ fontSize: '11px', fontWeight: '700', padding: '3px 8px', borderRadius: '0.5rem', background: badgeBg, color: badgeColor }}>
                    {item.category}
                  </span>
                </div>
                <h4 style={{ margin: '12px 0 6px 0', fontSize: '16px', fontWeight: '800', color: '#111827' }}>{item.name}</h4>
                <p style={{ fontSize: '13px', color: '#4B5563', marginBottom: '12px' }}>{item.description}</p>
                <p style={{ fontSize: '15px', fontWeight: '900', color: '#059669', margin: 0 }}>Price: {item.cost} PTS</p>
              </div>

              <button
                onClick={() => onCheckout(item.id)}
                disabled={!canAfford || alreadyOwned}
                style={{
                  marginTop: '16px',
                  width: '100%',
                  background: alreadyOwned ? '#10B981' : canAfford ? '#002B49' : '#E5E7EB',
                  color: alreadyOwned ? '#FFFFFF' : canAfford ? '#FFC72C' : '#9CA3AF',
                  border: 'none',
                  padding: '10px',
                  borderRadius: '0.75rem',
                  fontWeight: '800',
                  cursor: canAfford && !alreadyOwned ? 'pointer' : 'not-allowed',
                  fontSize: '13px',
                }}
              >
                {alreadyOwned ? '✓ Owned & Unlocked' : canAfford ? '🛒 Checkout & Redeem' : 'Need More Points'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CampusEventsAndClubsView({
  currentUserEmail,
  onRsvpSuccess,
}: {
  currentUserEmail: string;
  onRsvpSuccess: () => void;
}) {
  const [events, setEvents] = useState<CampusEvent[]>(eventsService.getEvents());
  const [clubs, setClubs] = useState<any[]>(eventsService.getClubs());
  const [liveEvents, setLiveEvents] = useState<CSULBEvent[]>([]);
  const [liveOrgs, setLiveOrgs] = useState<CSULBOrganization[]>([]);
  const [loadingLive, setLoadingLive] = useState(true);
  // Live CSULB Engage events: search box and how many cards are shown.
  const [liveSearch, setLiveSearch] = useState('');
  const [liveEventsShown, setLiveEventsShown] = useState(9);
  const [liveOrgsShown, setLiveOrgsShown] = useState(9);
  const [joinedClubIds, setJoinedClubIds] = useState<Set<string>>(new Set());

  // Quick-create Event state
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [newEventName, setNewEventName] = useState('');
  const [newEventOrg, setNewEventOrg] = useState('CSULB ACM & AI Collective');
  const [newEventDate, setNewEventDate] = useState('2026-12-10T17:00');
  const [newEventLocation, setNewEventLocation] = useState('ECS 302');

  // Quick-create Club state
  const [showAddClub, setShowAddClub] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubCategory, setNewClubCategory] = useState('Academic / Tech');
  const [newClubDesc, setNewClubDesc] = useState('');
  const [newClubDiscord, setNewClubDiscord] = useState('https://discord.com/invite/zYRBYU2nqD');
  const [newClubEventName, setNewClubEventName] = useState('');
  const [newClubEventDate, setNewClubEventDate] = useState('2026-12-10T17:00');
  const [newClubEventLocation, setNewClubEventLocation] = useState('ECS 302');

  const loadDbEventsAndClubs = async () => {
    try {
      const [evRes, clubRes] = await Promise.all([
        fetch('/api/v1/events'),
        fetch('/api/v1/clubs'),
      ]);
      if (evRes.ok) {
        const dbEvents = await evRes.json();
        // Use the database list even when it's empty, so deleted events don't fall back to sample data.
        if (Array.isArray(dbEvents)) {
          setEvents(dbEvents);
        }
      }
      if (clubRes.ok) {
        const dbClubs = await clubRes.json();
        // Use the database list even when it's empty, so deleted clubs don't fall back to sample data.
        if (Array.isArray(dbClubs)) {
          setClubs(dbClubs);
          const normEmail = currentUserEmail.trim().toLowerCase();
          const alreadyJoined = new Set<string>();
          for (const c of dbClubs) {
            const matchesMemberEmails =
              Array.isArray(c.memberEmails) &&
              c.memberEmails.some((e: string) => String(e).toLowerCase() === normEmail);
            const matchesMembers =
              Array.isArray(c.members) &&
              c.members.some(
                (m: any) =>
                  String(m.userId || '').toLowerCase() === normEmail ||
                  String(m.user?.email || '').toLowerCase() === normEmail
              );
            if (matchesMemberEmails || matchesMembers) {
              alreadyJoined.add(c.id);
            }
          }
          setJoinedClubIds(alreadyJoined);
        }
      }
    } catch (err) {
      console.error('Failed to load DB events/clubs:', err);
    }
  };

  useEffect(() => {
    void loadDbEventsAndClubs();
    Promise.all([
      liveEventsService.fetchLiveEvents(),
      liveEventsService.fetchLiveOrganizations(),
    ])
      .then(([eventItems, orgItems]) => {
        setLiveEvents(eventItems);
        setLiveOrgs(orgItems);
      })
      .catch((err) => console.error('Failed to fetch live CSULB Engage data', err))
      .finally(() => setLoadingLive(false));
  }, [currentUserEmail]);

  const isUserRsvped = (ev: CampusEvent, email: string) => {
    const normEmail = email.trim().toLowerCase();
    if (!normEmail) return false;
    return ev.attendees?.some((a) => String(a).trim().toLowerCase() === normEmail) || false;
  };

  const handleRSVP = async (ev: CampusEvent) => {
    if (isUserRsvped(ev, currentUserEmail)) return;

    try {
      const res = await fetch(`/api/v1/events/${ev.id}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUserEmail,
          email: currentUserEmail,
          status: 'Attending',
        }),
      });
      const data = await res.json();

      if (res.ok) {
        rewardsEngine.awardPoints(currentUserEmail, 20, 'RSVPed for campus event');
        onRsvpSuccess();
        await loadDbEventsAndClubs();
        alert(
          `Successfully RSVPed for ${ev.eventName ?? ev.title}! (+20 reward points earned) A confirmation email has been sent to ${currentUserEmail}.`
        );
      } else {
        alert(data.error || 'You have already RSVPed for this event.');
      }
    } catch (err) {
      console.error('RSVP error:', err);
      alert('Network error saving RSVP.');
    }
  };

  const handleExitEvent = async (ev: CampusEvent) => {
    const normEmail = currentUserEmail.trim().toLowerCase();
    const isRsvped =
      ev.attendees?.some((a) => String(a).toLowerCase() === normEmail) || false;

    if (!isRsvped) {
      alert('You must RSVP for this event before you can exit it.');
      return;
    }

    const label = ev.eventName ?? ev.title ?? 'Campus Event';
    try {
      const res = await fetch(`/api/v1/events/${encodeURIComponent(ev.id)}/exit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUserEmail,
          email: currentUserEmail,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (normEmail) {
          rewardsEngine.awardPoints(normEmail, -20, `Exited event: ${label}`);
          onRsvpSuccess();
        }
        await loadDbEventsAndClubs();
        alert(`Exited "${label}". (-20 reward points)`);
      } else {
        alert(data.error || 'You have not RSVPed for this event.');
      }
    } catch (err) {
      console.error('Exit event error:', err);
      alert('Network error exiting event.');
    }
  };

  const handleDeleteEvent = async (ev: CampusEvent) => {
    const label = ev.eventName ?? ev.title ?? 'Campus Event';
    if (!window.confirm(`Delete campus event "${label}"?`)) return;

    try {
      const res = await fetch(`/api/v1/events/${encodeURIComponent(ev.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setEvents((prev) => prev.filter((item) => item.id !== ev.id));
        return;
      }
      // Don't hide it on failure: it would come back after logging out.
      const data = await res.json().catch(() => ({}));
      alert(data.error || 'Failed to delete campus event.');
    } catch (err) {
      console.error('Delete event error:', err);
      alert('Network error deleting campus event.');
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isoDate = new Date(newEventDate).toISOString();
      const res = await fetch('/api/v1/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgName: newEventOrg,
          title: newEventName,
          eventName: newEventName,
          eventDate: isoDate,
          location: newEventLocation,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setNewEventName('');
        setShowAddEvent(false);
        await loadDbEventsAndClubs();
        alert('Event inserted into CampusEvent table!');
      } else {
        alert(d.error || 'Failed to create campus event.');
      }
    } catch {
      alert('Network error creating campus event.');
    }
  };

  const handleRegisterClub = async (club: any) => {
    if (joinedClubIds.has(club.id)) return;

    const clubLabel = club.orgName ?? club.name ?? 'Club';
    try {
      const res = await fetch(`/api/v1/clubs/${club.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUserEmail,
          email: currentUserEmail,
          role: 'MEMBER',
        }),
      });
      const data = await res.json();

      if (res.ok) {
        rewardsEngine.awardPoints(currentUserEmail, 20, `Registered for ${clubLabel}`);
        onRsvpSuccess();
        setJoinedClubIds((prev) => new Set(prev).add(club.id));
        await loadDbEventsAndClubs();
        alert(
          `Successfully registered for ${clubLabel}! (+20 reward points earned) A confirmation email has been sent to ${currentUserEmail}.`
        );
      } else {
        if (String(data.error || '').toLowerCase().includes('already registered')) {
          setJoinedClubIds((prev) => new Set(prev).add(club.id));
        }
        alert(data.error || 'You are already registered for this club.');
      }
    } catch (err) {
      console.error('Club registration error:', err);
      alert('Network error registering for club.');
    }
  };

  const handleExitClub = async (club: any) => {
    if (!joinedClubIds.has(club.id)) {
      alert('You must register for this club before you can exit it.');
      return;
    }

    const clubLabel = club.orgName ?? club.name ?? 'Club';
    const normEmail = currentUserEmail.trim().toLowerCase();

    try {
      const res = await fetch(`/api/v1/clubs/${encodeURIComponent(club.id)}/exit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUserEmail,
          email: currentUserEmail,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        if (normEmail) {
          rewardsEngine.awardPoints(normEmail, -20, `Exited ${clubLabel}`);
          onRsvpSuccess();
        }
        setJoinedClubIds((prev) => {
          const next = new Set(prev);
          next.delete(club.id);
          return next;
        });
        await loadDbEventsAndClubs();
        alert(`Exited "${clubLabel}". (-20 reward points)`);
      } else {
        alert(data.error || 'You have not registered for this club.');
      }
    } catch (err) {
      console.error('Exit club error:', err);
      alert('Network error exiting club.');
    }
  };

  const handleDeleteClub = async (club: any) => {
    const clubLabel = club.orgName ?? club.name ?? 'Club';
    if (!window.confirm(`Delete club "${clubLabel}"?`)) return;

    try {
      const res = await fetch(`/api/v1/clubs/${encodeURIComponent(club.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setClubs((prev) => prev.filter((item) => item.id !== club.id));
        return;
      }
      // Don't hide it on failure: it would come back after logging out.
      const data = await res.json().catch(() => ({}));
      alert(data.error || 'Failed to delete club.');
    } catch (err) {
      console.error('Delete club error:', err);
      alert('Network error deleting club.');
    }
  };

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newClubName.trim();
    const trimmedCategory = newClubCategory.trim();
    const trimmedDesc = newClubDesc.trim();
    const trimmedDiscord = newClubDiscord.trim();
    const eventTitle = newClubEventName.trim() || `${trimmedName} Kickoff Meeting`;
    const eventIsoDate = new Date(newClubEventDate || Date.now()).toISOString();
    const eventLocation = newClubEventLocation.trim() || 'ECS 302';

    if (!trimmedName || !trimmedCategory) {
      alert('Club name and category are required.');
      return;
    }

    try {
      const res = await fetch('/api/v1/clubs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          orgName: trimmedName,
          category: trimmedCategory,
          description: trimmedDesc,
          discordUrl: trimmedDiscord,
          email: currentUserEmail,
          createInitialEvent: true,
          initialEvent: {
            orgName: trimmedName,
            title: eventTitle,
            eventName: eventTitle,
            startsAt: eventIsoDate,
            eventDate: eventIsoDate,
            location: eventLocation,
          },
        }),
      });

      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(d.error || 'Failed to create club.');
        return;
      }

      const createdClubId = d?.club?.id ?? d?.id ?? null;
      const serverCreatedEvent = Boolean(d?.event || d?.clubEvent || d?.initialEvent);

      if (!serverCreatedEvent) {
        const evRes = await fetch('/api/v1/club-events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(createdClubId ? { clubId: createdClubId } : {}),
            orgName: trimmedName,
            title: eventTitle,
            eventName: eventTitle,
            startsAt: eventIsoDate,
            eventDate: eventIsoDate,
            location: eventLocation,
          }),
        });
        if (!evRes.ok) {
          const evErr = await evRes.json().catch(() => ({}));
          alert(evErr.error || 'Club created, but failed to insert initial ClubEvent.');
          await loadDbEventsAndClubs();
          return;
        }
      }

      setNewClubName('');
      setNewClubDesc('');
      setNewClubDiscord('');
      setNewClubEventName('');
      setShowAddClub(false);
      await loadDbEventsAndClubs();
      alert('Club and initial ClubEvent created in NeonDB!');
    } catch {
      alert('Network error creating club.');
    }
  };

  const handleReportBrokenLink = async (club: any) => {
    try {
      const res = await fetch(`/api/v1/clubs/${club.id}/report-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          linkUrl: club.discordLink ?? club.discordUrl,
          reason: 'Reported broken or expired invite link by student',
        }),
      });
      if (res.ok) {
        alert(`Reported broken link for ${club.name ?? club.orgName} to NeonDB.`);
      }
    } catch {
      alert('Failed to submit link report.');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', margin: 0 }}>
          🎉 Campus Events & RSVP
        </h3>
        <button
          type="button"
          onClick={() => setShowAddEvent((prev) => !prev)}
          style={{ background: '#FFC72C', color: '#002B49', border: 'none', padding: '8px 14px', borderRadius: '0.75rem', fontWeight: '800', fontSize: '13px', cursor: 'pointer' }}
        >
          {showAddEvent ? '✕ Close' : '➕ Add Campus Event'}
        </button>
      </div>

      {showAddEvent && (
        <form onSubmit={handleCreateEvent} style={{ background: '#F9FAFB', padding: '16px', borderRadius: '1rem', border: '1px solid #E5E7EB', marginBottom: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          <input value={newEventName} onChange={(e) => setNewEventName(e.target.value)} placeholder="Event Name" required style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input value={newEventOrg} onChange={(e) => setNewEventOrg(e.target.value)} placeholder="Host Club / Organization" required style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input type="datetime-local" value={newEventDate} onChange={(e) => setNewEventDate(e.target.value)} required style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input value={newEventLocation} onChange={(e) => setNewEventLocation(e.target.value)} placeholder="Location (e.g. ECS 302)" required style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <button type="submit" style={{ background: '#002B49', color: '#FFC72C', border: 'none', borderRadius: '0.5rem', fontWeight: '800', padding: '10px', cursor: 'pointer' }}>
            Save Campus Event
          </button>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px', marginBottom: '32px' }}>
        {events.map((ev) => {
          const normEmail = currentUserEmail.trim().toLowerCase();
          const isRsvped =
            ev.attendees?.some((a) => String(a).toLowerCase() === normEmail) || false;
          return (
            <div key={ev.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#002B49', background: '#E0F2FE', padding: '3px 8px', borderRadius: '0.5rem' }}>{ev.organization}</span>
                <h4 style={{ margin: '10px 0 6px 0', fontSize: '16px', fontWeight: '800', color: '#111827' }}>{ev.eventName ?? ev.title}</h4>
                <p style={{ fontSize: '13px', color: '#4B5563', margin: '4px 0' }}>📅 {ev.date}</p>
                <p style={{ fontSize: '13px', color: '#4B5563', margin: '4px 0' }}>📍 {ev.location}</p>
                <p style={{ fontSize: '12px', color: '#059669', fontWeight: '700', marginTop: '8px' }}>
                  👥 {Math.floor((ev.attendees?.length || 0) / 2) || ev.attendees?.length || 0} Students Attending
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button
                  type="button"
                  disabled={isRsvped}
                  onClick={() => handleRSVP(ev)}
                  style={{
                    width: '100%',
                    background: isRsvped ? '#10B981' : '#002B49',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '10px',
                    borderRadius: '0.75rem',
                    fontWeight: '800',
                    cursor: 'pointer',
                    fontSize: '13px',
                    opacity: isRsvped ? 0.9 : 1,
                  }}
                >
                  {isRsvped ? '✓ RSVP Confirmed' : '🎟️ RSVP for Event'}
                </button>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={!isRsvped}
                    onClick={() => handleExitEvent(ev)}
                    style={{
                      flex: 1,
                      background: isRsvped ? '#FEF3C7' : '#D1D5DB',
                      color: '#92400E',
                      border: '1px solid #F59E0B',
                      padding: '8px',
                      borderRadius: '0.75rem',
                      fontWeight: '800',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    ↩ Exit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(ev)}
                    style={{
                      flex: 1,
                      background: '#DC2626',
                      color: '#FFFFFF',
                      border: 'none',
                      padding: '8px',
                      borderRadius: '0.75rem',
                      fontWeight: '800',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live CSULB Engage Events: every upcoming event, details shown on the card */}
      {(() => {
        const usingFallback = liveEvents.length > 0 && liveEvents.every((ev) => ev.isFallback);
        const q = liveSearch.trim().toLowerCase();
        const filtered = liveEvents.filter((ev) =>
          !q ||
          [ev.title, ev.organization, ev.location, ev.description, ...(ev.categories ?? [])]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        );
        return (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', margin: 0 }}>
                📡 Live CSULB Engage Events
              </h3>
              <a href={CSULB_ENGAGE_EVENTS_URL} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', fontWeight: '800', color: '#002B49', textDecoration: 'underline' }}>
                Open BeachSync Events ↗
              </a>
            </div>

            {!loadingLive && !usingFallback && (
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
                <input
                  type="search"
                  value={liveSearch}
                  onChange={(e) => {
                    setLiveSearch(e.target.value);
                    setLiveEventsShown(9);
                  }}
                  placeholder="Search events, clubs or places…"
                  aria-label="Search live CSULB events"
                  style={{ flex: '1 1 240px', padding: '9px 12px', borderRadius: '0.6rem', border: '1px solid #D1D5DB', fontSize: '14px' }}
                />
                <span style={{ fontSize: '12px', color: '#059669', fontWeight: 700 }}>
                  ● Live from CSULB Engage • {liveEvents.length} upcoming event{liveEvents.length === 1 ? '' : 's'}
                </span>
              </div>
            )}

            {usingFallback && !loadingLive && (
              <p role="status" style={{ fontSize: '13px', color: '#92400E', background: '#FEF3C7', borderRadius: '0.6rem', padding: '8px 12px', fontWeight: 700, marginBottom: '14px' }}>
                Couldn't reach CSULB Engage right now, so live events can't be shown. Make sure the server is running, then refresh.
              </p>
            )}

            {loadingLive ? (
              <p style={{ color: '#6B7280', fontSize: '14px', marginBottom: '32px' }}>Loading live CSULB Engage events...</p>
            ) : !usingFallback && liveEvents.length === 0 ? (
              <p style={{ color: '#6B7280', fontSize: '14px', marginBottom: '32px' }}>No upcoming events are posted on CSULB Engage right now.</p>
            ) : !usingFallback && filtered.length === 0 ? (
              <p style={{ color: '#6B7280', fontSize: '14px', marginBottom: '32px' }}>No live events match "{liveSearch.trim()}".</p>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px', marginBottom: '14px' }}>
                  {filtered.slice(0, liveEventsShown).map((item) => (
                    <article key={item.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                      {item.imageUrl && (
                        <img src={item.imageUrl} alt="" loading="lazy" style={{ width: '100%', height: '140px', objectFit: 'cover', background: '#F3F4F6' }} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                      )}
                      <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                        {item.organization && (
                          <span style={{ alignSelf: 'flex-start', fontSize: '11px', fontWeight: '700', color: '#002B49', background: '#FEF3C7', padding: '3px 8px', borderRadius: '0.5rem' }}>
                            {item.organization}
                          </span>
                        )}
                        <h4 style={{ margin: '4px 0 2px 0', fontSize: '15px', fontWeight: '800', color: '#111827' }}>{item.title}</h4>
                        <p style={{ fontSize: '13px', color: '#111827', margin: 0, fontWeight: 700 }}>📅 {item.date}</p>
                        <p style={{ fontSize: '13px', color: '#4B5563', margin: 0 }}>📍 {item.location}</p>
                        {item.description && (
                          <p style={{ fontSize: '13px', color: '#374151', margin: '4px 0 0 0', lineHeight: 1.45 }}>{item.description}</p>
                        )}
                        {item.categories && item.categories.length > 0 && (
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                            {item.categories.map((c) => (
                              <span key={c} style={{ fontSize: '11px', fontWeight: 700, color: '#0369A1', background: '#E0F2FE', padding: '2px 8px', borderRadius: '999px' }}>{c}</span>
                            ))}
                          </div>
                        )}
                        <a href={item.link} target="_blank" rel="noopener noreferrer" style={{ marginTop: 'auto', paddingTop: '8px', fontSize: '12px', fontWeight: 800, color: '#002B49' }}>
                          {item.isFallback ? '🔗 View events on Engage ↗' : 'RSVP on Engage ↗'}
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
                {filtered.length > liveEventsShown && (
                  <button type="button" onClick={() => setLiveEventsShown((n) => n + 9)} style={{ display: 'block', margin: '0 auto 32px', background: '#002B49', color: '#FFC72C', border: 'none', padding: '10px 18px', borderRadius: '0.75rem', fontWeight: 800, fontSize: '13px', cursor: 'pointer' }}>
                    Show more events ({filtered.length - liveEventsShown} more)
                  </button>
                )}
                {filtered.length <= liveEventsShown && <div style={{ marginBottom: '18px' }} />}
              </>
            )}
          </>
        );
      })()}

      {/* Live CSULB Engage Organizations */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', margin: 0 }}>
          🏛️ CSULB Student Organizations (Engage)
        </h3>
        <a href={CSULB_ENGAGE_ORGS_URL} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', fontWeight: '800', color: '#002B49', textDecoration: 'underline' }}>
          Explore All Organizations ↗
        </a>
      </div>

      {!loadingLive && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px', marginBottom: '14px' }}>
            {liveOrgs.slice(0, liveOrgsShown).map((org) => (
              <div key={org.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {org.imageUrl && (
                    <img src={org.imageUrl} alt="" loading="lazy" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', background: '#F3F4F6', flexShrink: 0 }} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                  )}
                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#0369A1', background: '#E0F2FE', padding: '3px 8px', borderRadius: '0.5rem' }}>
                    {org.category}
                  </span>
                </div>
                <h4 style={{ margin: '4px 0 2px 0', fontSize: '15px', fontWeight: '800', color: '#111827' }}>{org.name}</h4>
                <p style={{ fontSize: '12px', color: '#4B5563', margin: 0, lineHeight: '1.45' }}>{org.summary}</p>
                <a href={org.link} target="_blank" rel="noopener noreferrer" style={{ marginTop: 'auto', paddingTop: '8px', fontSize: '12px', fontWeight: 800, color: '#002B49' }}>
                  Organization page ↗
                </a>
              </div>
            ))}
          </div>
          {liveOrgs.length > liveOrgsShown ? (
            <button type="button" onClick={() => setLiveOrgsShown((n) => n + 9)} style={{ display: 'block', margin: '0 auto 32px', background: '#FFC72C', color: '#002B49', border: 'none', padding: '10px 18px', borderRadius: '0.75rem', fontWeight: 800, fontSize: '13px', cursor: 'pointer' }}>
              Show more organizations ({liveOrgs.length - liveOrgsShown} more)
            </button>
          ) : (
            <div style={{ marginBottom: '18px' }} />
          )}
        </>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', margin: 0 }}>
          🤝 Student Clubs & Registration
        </h3>
        <button
          type="button"
          onClick={() => setShowAddClub((prev) => !prev)}
          style={{ background: '#FFC72C', color: '#002B49', border: 'none', padding: '8px 14px', borderRadius: '0.75rem', fontWeight: '800', fontSize: '13px', cursor: 'pointer' }}
        >
          {showAddClub ? '✕ Close' : '➕ Create Club'}
        </button>
      </div>

      {showAddClub && (
        <form onSubmit={handleCreateClub} style={{ background: '#F9FAFB', padding: '16px', borderRadius: '1rem', border: '1px solid #E5E7EB', marginBottom: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          <input value={newClubName} onChange={(e) => setNewClubName(e.target.value)} placeholder="Club Name" required style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input value={newClubCategory} onChange={(e) => setNewClubCategory(e.target.value)} placeholder="Category" required style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input value={newClubDesc} onChange={(e) => setNewClubDesc(e.target.value)} placeholder="Short Description" style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input value={newClubDiscord} onChange={(e) => setNewClubDiscord(e.target.value)} placeholder="Discord Invite URL" style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input value={newClubEventName} onChange={(e) => setNewClubEventName(e.target.value)} placeholder="Initial Event Name (optional)" style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input type="datetime-local" value={newClubEventDate} onChange={(e) => setNewClubEventDate(e.target.value)} style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <input value={newClubEventLocation} onChange={(e) => setNewClubEventLocation(e.target.value)} placeholder="Initial Event Location (e.g. ECS 302)" style={{ padding: '10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }} />
          <button type="submit" style={{ background: '#002B49', color: '#FFC72C', border: 'none', borderRadius: '0.5rem', fontWeight: '800', padding: '10px', cursor: 'pointer' }}>
            Save Club & Event
          </button>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px' }}>
        {clubs.map((club) => {
          const isJoined = joinedClubIds.has(club.id);
          return (
            <div key={club.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#7C3AED', background: '#F3E8FF', padding: '3px 8px', borderRadius: '0.5rem' }}>{club.category}</span>
                <h4 style={{ margin: '10px 0 6px 0', fontSize: '16px', fontWeight: '800', color: '#111827' }}>{club.orgName ?? club.name}</h4>
                {club.description && <p style={{ fontSize: '12px', color: '#6B7280', margin: '4px 0 8px 0' }}>{club.description}</p>}
                <p style={{ fontSize: '13px', color: '#4B5563', margin: '4px 0' }}>🕒 {club.meetingTime}</p>
                <p style={{ fontSize: '13px', color: '#4B5563', margin: '4px 0' }}>📍 {club.location}</p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button
                  type="button"
                  disabled={isJoined}
                  onClick={() => handleRegisterClub(club)}
                  style={{
                    width: '100%',
                    background: isJoined ? '#10B981' : '#002B49',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '10px',
                    borderRadius: '0.75rem',
                    fontWeight: '800',
                    cursor: isJoined ? 'not-allowed' : 'pointer',
                    fontSize: '13px',
                  }}
                >
                  {isJoined ? '✓ Registered Member' : '✅ Register for Club'}
                </button>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={!isJoined}
                    onClick={() => handleExitClub(club)}
                    style={{
                      flex: 1,
                      background: isJoined ? '#FEF3C7' : '#D1D5DB',
                      color: isJoined ? '#92400E' : '#6B7280',
                      border: '1px solid #F59E0B',
                      padding: '8px',
                      borderRadius: '0.75rem',
                      fontWeight: '800',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    ↩ Exit
                  </button>
                  <button
                    type="button"
                    disabled={!isJoined}
                    onClick={() => handleDeleteClub(club)}
                    style={{
                      flex: 1,
                      background: isJoined ? '#DC2626' : '#D1D5DB',
                      color: '#FFFFFF',
                      border: 'none',
                      padding: '8px',
                      borderRadius: '0.75rem',
                      fontWeight: '800',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    🗑️ Delete
                  </button>
                </div>
                <a
                  href={
                    (/ai\s*(and|&)\s*data\s*collective/i.test(club.orgName ?? club.name ?? '')
                       ? 'https://discord.com/invite/rwVshDy8ua'
                       : (club.orgName ?? club.name ?? '').toLowerCase().includes('acm')
                        ? 'https://discord.com/invite/zYRBYU2nqD'
                        : null) ??
                    club.discordLink ??
                    club.discordUrl ??
                    'https://discord.gg/csulb'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'block',
                    textAlign: 'center',
                    background: '#5865F2',
                    color: '#FFFFFF',
                    textDecoration: 'none',
                    padding: '9px',
                    borderRadius: '0.75rem',
                    fontWeight: '800',
                    fontSize: '12px',
                  }}
                >
                  💬 Join Discord Community
                </a>
                <button
                  type="button"
                  onClick={() => handleReportBrokenLink(club)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#9CA3AF',
                    fontSize: '11px',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Report broken invite link
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PostgresMarketplaceFeed({
  refreshKey,
  currentUserEmail,
  currentUserRole,
  currentSellerId = '',
  onOpenChat,
}: {
  refreshKey: number;
  currentUserEmail: string;
  currentUserRole: string;
  currentSellerId?: string;
  onOpenChat: (listing: Listing) => void;
}) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | MarketplaceListingStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<MarketplaceListingStatus>('ACTIVE');

  useEffect(() => {
    setLoading(true);
    fetch('/api/v1/marketplace/listings')
      .then(async (res) => {
        const text = await res.text();
        try {
          return text ? JSON.parse(text) : [];
        } catch {
          return [];
        }
      })
      .then((data) => {
        const rows = extractListingsArray(data);
        if (rows.length > 0 || Array.isArray(data)) {
          setListings(applyPersistedStatuses(rows));
        }
      })
      .catch((err) => {
        console.error('Failed to fetch marketplace listings', err);
        setListings((prev) => applyPersistedStatuses(prev));
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  useEffect(() => {
    const syncStatuses = () => {
      setListings((prev) => applyPersistedStatuses(prev));
    };
    window.addEventListener('csulb:marketplace-status-updated', syncStatuses);
    window.addEventListener('storage', syncStatuses);
    return () => {
      window.removeEventListener('csulb:marketplace-status-updated', syncStatuses);
      window.removeEventListener('storage', syncStatuses);
    };
  }, []);

  const getAuthHeaders = () => {
    const headers = buildMarketplaceHeaders(true);
    if (currentUserEmail) headers['x-user-email'] = currentUserEmail;
    if (currentUserRole) headers['x-user-role'] = currentUserRole;
    return headers;
  };

  const startEditing = (item: Listing) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditPrice(String(item.price));
    setEditDescription(item.description || '');
    setEditStatus(normalizeMarketplaceStatus(item.status));
  };

  const handleStatusChange = async (listingId: number | string, nextStatus: MarketplaceListingStatus) => {
    const normalized = normalizeMarketplaceStatus(nextStatus);
    persistListingStatus(listingId, normalized);
    setListings((prev) =>
      prev.map((row) => (row.id === listingId ? { ...row, status: normalized } : row))
    );

    try {
      const res = await fetch(`/api/v1/marketplace/listings/${listingId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: normalized }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to update listing status on server; saved locally.');
        return;
      }
      const confirmedStatus = normalizeMarketplaceStatus(data.listing?.status ?? normalized);
      persistListingStatus(listingId, confirmedStatus);
      setListings((prev) =>
        prev.map((row) =>
          row.id === listingId
            ? {
                ...row,
                ...(data.listing || {}),
                // Keep the seller's email, so the Edit/Delete buttons stay for the seller.
                seller_email:
                  [data.listing?.seller_email, row.seller_email].find(
                    (value) => typeof value === 'string' && value.includes('@')
                  ) || row.seller_email,
                status: confirmedStatus,
              }
            : row
        )
      );
    } catch {
      alert('Network error updating listing status; saved locally.');
    }
  };

  const handleSaveEdit = async (listingId: number | string) => {
    const numericPrice = Number(editPrice);
    if (!editTitle.trim() || Number.isNaN(numericPrice) || numericPrice < 0) {
      alert('Please enter a valid title and a price of $0.00 or higher.');
      return;
    }

    const normalizedNextStatus = normalizeMarketplaceStatus(editStatus);
    persistListingStatus(listingId, normalizedNextStatus);

    try {
      const res = await fetch(`/api/v1/marketplace/listings/${listingId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          title: editTitle.trim(),
          price: numericPrice,
          description: editDescription,
          status: normalizedNextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to update listing.');
        return;
      }
      const confirmedStatus = normalizeMarketplaceStatus(data.listing?.status ?? normalizedNextStatus);
      persistListingStatus(listingId, confirmedStatus);
      setListings((prev) =>
        prev.map((row) =>
          row.id === listingId
            ? {
                ...row,
                ...(data.listing || {}),
                // Keep the seller's email, so the Edit/Delete buttons stay for the seller.
                seller_email:
                  [data.listing?.seller_email, row.seller_email].find(
                    (value) => typeof value === 'string' && value.includes('@')
                  ) || row.seller_email,
                status: confirmedStatus,
              }
            : row
        )
      );
      setEditingId(null);
    } catch {
      alert('Network error updating listing.');
    }
  };

  const handleDelete = async (listingId: number | string) => {
    if (!window.confirm('Delete this listing?')) return;

    try {
      const res = await fetch(`/api/v1/marketplace/listings/${listingId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to delete listing.');
        return;
      }
      setListings((prev) => prev.filter((row) => row.id !== listingId));
    } catch {
      alert('Network error deleting listing.');
    }
  };

  if (loading) return <p style={{ textAlign: 'center', color: '#6B7280' }}>Loading marketplace listings from NeonDB...</p>;

  const visibleListings =
    statusFilter === 'ALL'
      ? listings
      : listings.filter((item) => normalizeMarketplaceStatus(item.status) === statusFilter);

  const normalizedEmail = String(currentUserEmail || '').trim().toLowerCase();
  const normalizedSellerId = String(currentSellerId || '').trim().toLowerCase();
  const isAdmin = String(currentUserRole || '').trim().toLowerCase() === 'admin';

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', margin: 0 }}>🛍️ CSULB Campus Marketplace Feed</h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {(['ALL', 'ACTIVE', 'PENDING', 'SOLD'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStatusFilter(option)}
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                border: statusFilter === option ? 'none' : '1px solid #D1D5DB',
                background: statusFilter === option ? '#002B49' : '#FFFFFF',
                color: statusFilter === option ? '#FFC72C' : '#374151',
                fontWeight: 800,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              {option === 'ALL' ? 'All' : option.charAt(0) + option.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {visibleListings.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#6B7280', padding: '40px' }}>No marketplace listings found for this filter.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px' }}>
          {visibleListings.map((item) => {
            const sellerIdField = String(item.sellerId || '').trim().toLowerCase();
            const sellerEmailField = String(item.seller_email || '').trim().toLowerCase();

            const isOwner =
              isAdmin ||
              (Boolean(normalizedEmail) &&
                (sellerIdField === normalizedEmail || sellerEmailField === normalizedEmail)) ||
              (Boolean(normalizedSellerId) &&
                (sellerIdField === normalizedSellerId || sellerEmailField === normalizedSellerId));

            const isEditing = editingId === item.id;
            const itemStatus = normalizeMarketplaceStatus(item.status);
            const rawImg = item.image_data || item.imageUrl;
            const imgSrc = rawImg && rawImg !== 'EMPTY_STRING' ? rawImg : null;

            return (
              <div key={item.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ height: '160px', background: '#F3F4F6' }}>
                    {imgSrc ? (
                      <img src={imgSrc} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#9CA3AF', fontSize: '13px' }}>
                        No Photo Available
                      </div>
                    )}
                  </div>
                  <div style={{ padding: '16px' }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Title"
                          style={{ padding: '8px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', fontSize: '14px' }}
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          placeholder="Price"
                          style={{ padding: '8px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', fontSize: '14px' }}
                        />
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(normalizeMarketplaceStatus(e.target.value))}
                          style={{ padding: '8px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', fontSize: '13px', fontWeight: 700 }}
                        >
                          <option value="ACTIVE">Active</option>
                          <option value="PENDING">Pending</option>
                          <option value="SOLD">Sold</option>
                        </select>
                        <textarea
                          rows={2}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="Description"
                          style={{ padding: '8px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', fontSize: '13px' }}
                        />
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                          <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#111827' }}>{item.title}</h4>
                          <span
                            style={{
                              ...MARKETPLACE_STATUS_STYLES[itemStatus],
                              padding: '3px 8px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 800,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {itemStatus}
                          </span>
                        </div>
                        <div style={{ fontSize: '16px', fontWeight: '900', color: '#059669', marginBottom: '8px' }}>
                          {Number(item.price) === 0 ? 'FREE' : `$${Number(item.price).toFixed(2)}`}
                        </div>
                        <p style={{ fontSize: '13px', color: '#4B5563', marginBottom: '12px' }}>{item.description}</p>
                      </>
                    )}
                    <p style={{ fontSize: '11px', color: '#9CA3AF', margin: '8px 0 0 0' }}>
                      Seller:{' '}
                      {[item.seller_email, (item as any).sellerEmail, item.sellerId].find(
                        (value) => typeof value === 'string' && value.includes('@')
                      ) || 'CSULB student'}
                    </p>
                  </div>
                </div>
                <div style={{ padding: '0 16px 16px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {isEditing ? (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => handleSaveEdit(item.id)}
                        style={{ flex: 1, background: '#059669', color: '#FFFFFF', border: 'none', padding: '9px', borderRadius: '0.75rem', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        style={{ flex: 1, background: '#E5E7EB', color: '#374151', border: 'none', padding: '9px', borderRadius: '0.75rem', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => onOpenChat(item)}
                        style={{ width: '100%', background: '#002B49', color: '#FFC72C', border: 'none', padding: '10px', borderRadius: '0.75rem', fontWeight: '800', cursor: 'pointer', fontSize: '14px' }}
                      >
                        💬 Contact Seller
                      </button>
                      {isOwner && (
                        <>
                          <select
                            value={itemStatus}
                            onChange={(e) => void handleStatusChange(item.id, normalizeMarketplaceStatus(e.target.value))}
                            aria-label="Listing availability status"
                            style={{ padding: '7px 10px', borderRadius: '0.6rem', border: '1px solid #D1D5DB', fontSize: '12px', fontWeight: 800, background: '#F9FAFB', color: '#111827' }}
                          >
                            <option value="ACTIVE">Active</option>
                            <option value="PENDING">Pending</option>
                            <option value="SOLD">Sold</option>
                          </select>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              onClick={() => startEditing(item)}
                              style={{ flex: 1, background: '#FFC72C', color: '#111827', border: 'none', padding: '8px', borderRadius: '0.75rem', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
                            >
                              ✏️ Edit
                            </button>
                            <button
                              onClick={() => handleDelete(item.id)}
                              style={{ flex: 1, background: '#DC2626', color: '#FFFFFF', border: 'none', padding: '8px', borderRadius: '0.75rem', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
                            >
                              🗑️ Delete
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Sub-component for OCR Schedule Image Upload
function ScheduleUploader({ onUploadSuccess }: { onUploadSuccess: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [classes, setClasses] = useState<ParsedClass[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const token = localStorage.getItem('sso_token');
      const response = await fetch('/api/v1/schedule/upload-image', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || 'Failed to process schedule image.');
      }

      const data: ParsedClass[] = await response.json();
      setClasses(data);
      alert('Schedule image processed and synced successfully!');
      onUploadSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: '#FFFFFF', padding: '1.75rem', borderRadius: '1.25rem', marginBottom: '24px', border: '1px solid #E5E7EB', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.02)' }}>
      <h3 style={{ margin: '0 0 10px 0', color: '#111827', fontSize: '18px', fontWeight: '800' }}>📸 Upload Schedule Screenshot (OCR Sync)</h3>
      <p style={{ fontSize: '14px', color: '#4B5563', marginBottom: '16px', lineHeight: '1.5' }}>
        Upload a screenshot of your Student Center schedule to automatically extract and sync your classes.
      </p>

      <input
        type="file"
        accept="image/png, image/jpeg, image/webp"
        onChange={handleFileChange}
        style={{ display: 'block', width: '100%', fontSize: '14px', marginBottom: '16px', padding: '10px', background: '#F9FAFB', border: '1px solid #D1D5DB', borderRadius: '0.75rem' }}
      />

      <button
        onClick={handleUpload}
        disabled={!file || loading}
        style={{
          background: '#FFC72C',
          color: '#111827',
          padding: '12px 20px',
          border: 'none',
          borderRadius: '0.85rem',
          cursor: 'pointer',
          fontWeight: '800',
          fontSize: '14px',
          opacity: !file || loading ? 0.5 : 1,
          boxShadow: '0 2px 4px rgba(255,199,44,0.3)',
        }}
      >
        {loading ? 'Processing OCR & Syncing...' : 'Upload & Sync Schedule Image'}
      </button>

      {error && <p style={{ marginTop: '12px', fontSize: '14px', color: '#DC2626', fontWeight: 'bold' }}>⚠️ {error}</p>}

      {classes.length > 0 && (
        <div style={{ marginTop: '18px', background: '#F0FDF4', padding: '12px', borderRadius: '0.75rem', border: '1px solid #BBF7D0' }}>
          <h4 style={{ fontSize: '14px', fontWeight: '800', color: '#065F46', marginBottom: '8px' }}>Successfully Synced Classes:</h4>
          <ul style={{ listStyleType: 'disc', paddingLeft: '20px', margin: 0 }}>
            {classes.map((cls, idx) => (
              <li key={idx} style={{ fontSize: '13px', color: '#064E3B', marginBottom: '4px', fontWeight: '600' }}>
                <strong>{cls.course_code}</strong> — {cls.time_window} ({cls.location})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Sub-component for .ics Calendar File Upload
function ICSUploader({ onUploadSuccess }: { onUploadSuccess: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [classes, setClasses] = useState<ICSClassItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const token = localStorage.getItem('sso_token');
      const response = await fetch('/api/v1/schedule/upload-ics', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || 'Failed to parse .ics file.');
      }

      const data: ICSClassItem[] = await response.json();
      setClasses(data);
      alert('Calendar file parsed and synced successfully!');
      onUploadSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: '#FFFFFF', padding: '1.75rem', borderRadius: '1.25rem', marginBottom: '24px', border: '1px solid #E5E7EB', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.02)' }}>
      <h3 style={{ margin: '0 0 10px 0', color: '#111827', fontSize: '18px', fontWeight: '800' }}>📅 Upload Calendar File (.ics)</h3>
      <p style={{ fontSize: '14px', color: '#4B5563', marginBottom: '16px', lineHeight: '1.5' }}>
        Select your exported calendar file to instantly sync your class times and locations.
      </p>

      <input
        type="file"
        accept=".ics"
        onChange={handleFileChange}
        style={{ display: 'block', width: '100%', fontSize: '14px', marginBottom: '16px', padding: '10px', background: '#F9FAFB', border: '1px solid #D1D5DB', borderRadius: '0.75rem' }}
      />

      <button
        onClick={handleUpload}
        disabled={!file || loading}
        style={{
          background: '#FFC72C',
          color: '#111827',
          padding: '12px 20px',
          border: 'none',
          borderRadius: '0.85rem',
          cursor: 'pointer',
          fontWeight: '800',
          fontSize: '14px',
          opacity: !file || loading ? 0.5 : 1,
          boxShadow: '0 2px 4px rgba(255,199,44,0.3)',
        }}
      >
        {loading ? 'Parsing .ics File...' : 'Upload & Sync .ics File'}
      </button>

      {error && <p style={{ marginTop: '12px', fontSize: '14px', color: '#DC2626', fontWeight: 'bold' }}>⚠️ {error}</p>}

      {classes.length > 0 && (
        <div style={{ marginTop: '18px', background: '#F0FDF4', padding: '12px', borderRadius: '0.75rem', border: '1px solid #BBF7D0' }}>
          <h4 style={{ fontSize: '14px', fontWeight: '800', color: '#065F46', marginBottom: '8px' }}>Synced Classes from Calendar:</h4>
          <ul style={{ listStyleType: 'disc', paddingLeft: '20px', margin: 0 }}>
            {classes.map((cls, idx) => (
              <li key={idx} style={{ fontSize: '13px', color: '#064E3B', marginBottom: '4px', fontWeight: '600' }}>
                <strong>{cls.course_code}</strong> — {cls.day}: {cls.start_time} - {cls.end_time} ({cls.location})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Defines a functional React component that renders a form for students to add custom classes manually.
function ScheduleUploadForm({ onUploadSuccess }: { onUploadSuccess: () => void }) {
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [days, setDays] = useState('Mon,Wed');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:15');
  const [building, setBuilding] = useState('ECS');
  const [room, setRoom] = useState('100');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formattedDays = days.split(',').map((d) => d.trim());

    const payload = {
      courses: [
        {
          code: courseCode,
          name: courseName,
          days: formattedDays,
          startTime,
          endTime,
          building,
          room,
        },
      ],
    };

    try {
      const token = localStorage.getItem('sso_token');
      const res = await fetch('/api/schedules/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        alert('Class added successfully!');
        setCourseCode('');
        setCourseName('');
        onUploadSuccess();
      } else {
        alert(data.error || 'Failed to add class.');
      }
    } catch (err) {
      console.error('Error adding course:', err);
      alert('Network error while adding class.');
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ background: '#FFFFFF', padding: '1.75rem', borderRadius: '1.25rem', marginBottom: '24px', border: '1px solid #E5E7EB', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.02)' }}>
      <h3 style={{ margin: '0 0 12px 0', color: '#111827', fontSize: '18px', fontWeight: '800' }}>✏️ Add Custom Class to Schedule</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <input placeholder="Course Code (e.g. CECS 323)" value={courseCode} onChange={(e) => setCourseCode(e.target.value)} required style={{ padding: '12px 14px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px', background: '#F9FAFB' }} />
        <input placeholder="Course Name (e.g. Database)" value={courseName} onChange={(e) => setCourseName(e.target.value)} required style={{ padding: '12px 14px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px', background: '#F9FAFB' }} />
        <input placeholder="Days (Mon,Wed)" value={days} onChange={(e) => setDays(e.target.value)} required style={{ padding: '12px 14px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px', background: '#F9FAFB' }} />
        <input placeholder="Start Time (09:30)" value={startTime} onChange={(e) => setStartTime(e.target.value)} required style={{ padding: '12px 14px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px', background: '#F9FAFB' }} />
        <input placeholder="End Time (10:45)" value={endTime} onChange={(e) => setEndTime(e.target.value)} required style={{ padding: '12px 14px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px', background: '#F9FAFB' }} />
        <input placeholder="Building (ECS)" value={building} onChange={(e) => setBuilding(e.target.value)} required style={{ padding: '12px 14px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px', background: '#F9FAFB' }} />
        <input placeholder="Room (311)" value={room} onChange={(e) => setRoom(e.target.value)} required style={{ padding: '12px 14px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px', background: '#F9FAFB' }} />
      </div>
      <button type="submit" style={{ background: '#FFC72C', color: '#111827', padding: '12px 20px', border: 'none', borderRadius: '0.85rem', cursor: 'pointer', fontWeight: '800', fontSize: '14px', boxShadow: '0 2px 4px rgba(255,199,44,0.3)' }}>
        ➕ Save Class to Schedule
      </button>
    </form>
  );
}

// Defines and exports the primary root application component.
// Sign-in lasts for one browser-tab session: a refresh keeps you signed in, but opening
// the app fresh (a new tab, or after closing the browser) always starts at the login page.
const SESSION_FLAG_KEY = 'crf_signed_in_this_session';

function markSignedInThisSession() {
  try {
    sessionStorage.setItem(SESSION_FLAG_KEY, '1');
  } catch {
    // storage blocked: the user just signs in again next time
  }
}

function clearSignedInThisSession() {
  try {
    sessionStorage.removeItem(SESSION_FLAG_KEY);
  } catch {
    // ignore
  }
}

/** True when the JWT's "exp" time has passed (tokens last 7 days). */
function isTokenExpired(jwtToken: string): boolean {
  try {
    const part = jwtToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')));
    return typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

/**
 * The saved sign-in, but only if it was made in this tab session and hasn't expired.
 * Offline, a fresh open also reuses it: signing in needs the network, and the offline
 * features (saved schedule, emergency contacts) would otherwise be unreachable.
 */
function readSavedSignIn(): { token: string; user: any } | null {
  try {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (sessionStorage.getItem(SESSION_FLAG_KEY) !== '1' && !offline) return null;
    const savedToken = localStorage.getItem('sso_token');
    const savedUser = localStorage.getItem('sso_user');
    if (!savedToken || !savedUser || isTokenExpired(savedToken)) return null;
    return { token: savedToken, user: JSON.parse(savedUser) };
  } catch {
    return null;
  }
}

export default function App() {
  // Start signed in only when this tab already signed in (so a refresh doesn't flash the login page).
  const [token, setToken] = useState<string | null>(() => readSavedSignIn()?.token ?? null);
  const [user, setUser] = useState<any>(() => readSavedSignIn()?.user ?? null);

  // MFA state hooks - Start with LoginPortal by setting requiresMfaChoice to false initially
  const [requiresMfaChoice, setRequiresMfaChoice] = useState(false);
  const [mfaChoiceChallenge, setMfaChoiceChallenge] = useState<string | null>('initial-app-challenge');
  const [requiresMFA, setRequiresMFA] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [requiresMFASetup, setRequiresMFASetup] = useState(false);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaError, setMfaError] = useState('');
  const [mfaEmail, setMfaEmail] = useState('');

  // Direct Email OTP flow states
  const [requiresEmailOtpInput, setRequiresEmailOtpInput] = useState(false);
  // Forgot Password flow states
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetStatus, setResetStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  // Auth & Profile Modal Management
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [currentUserAccount, setCurrentUserAccount] = useState<UserAccount | null>(null);
  const [currentSellerId, setCurrentSellerId] = useState<string>('');
  // Profile photo shown next to the account name in the header.
  const [headerAvatar, setHeaderAvatar] = useState<string>('');

  // Navigation & Form Toggle states
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'schedule' | 'map' | 'indoor' | 'directory' | 'resources' | 'marketplace' | 'events' | 'campus-life' | 'study-groups' | 'carpool' | 'rewards' | 'profile' | 'about'
  >(() => {
    // Reopen the tab you were on after a refresh (cleared when the browser tab closes).
    try {
      return (sessionStorage.getItem('activeTab') as any) || 'dashboard';
    } catch {
      return 'dashboard';
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('activeTab', activeTab);
    } catch {}
  }, [activeTab]);

  // UC #4 / UC #6: offline detection and quick access to emergency contacts.
  const isOnline = useOnlineStatus();
  const [directoryInitialTab, setDirectoryInitialTab] = useState<'all' | 'emergency'>('all');
  const [directoryKey, setDirectoryKey] = useState(0);
  const openEmergencyContacts = () => {
    setDirectoryInitialTab('emergency');
    setDirectoryKey((k) => k + 1);
    setActiveTab('directory');
  };
  const [showManualForm, setShowManualForm] = useState(false);
  const [showOcrUploader, setShowOcrUploader] = useState(false);
  const [showIcsUploader, setShowIcsUploader] = useState(false);
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);

  // Phase 2 state
  const [showCreateListingForm, setShowCreateListingForm] = useState(false);
  const [marketplaceRefreshKey, setMarketplaceRefreshKey] = useState(0);
  const [activeChatListing, setActiveChatListing] = useState<Listing | null>(null);

  // Carpool state
  const [carpoolPosts, setCarpoolPosts] = useState<CarpoolPost[]>([]);
  const [loadingCarpoolPosts, setLoadingCarpoolPosts] = useState<boolean>(false);
  const [carpoolError, setCarpoolError] = useState<string | null>(null);
  const [showCreateCarpoolForm, setShowCreateCarpoolForm] = useState<boolean>(false);
  const [selectedCarpoolMatch, setSelectedCarpoolMatch] = useState<CarpoolPost | null>(null);
  const [myCarpoolRequests, setMyCarpoolRequests] = useState<MyCarpoolRequest[]>([]);
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(null);
  const [carpoolNotice, setCarpoolNotice] = useState<string | null>(null);
  const [requestingPostId, setRequestingPostId] = useState<string | null>(null);
  const [submittedRequestsByPost, setSubmittedRequestsByPost] = useState<
    Record<string, CarpoolMatchRequest[]>
  >({});

  // Restore the sign-in after a refresh in the same tab. A fresh open of the app
  // (new tab or browser restart) has no session flag, so it starts at the login page.
  useEffect(() => {
    const saved = readSavedSignIn();
    if (!saved) {
      clearSignedInThisSession();
      return;
    }
    try {
      const parsed = saved.user;
      setToken(saved.token);
      setUser(parsed);
      if (parsed?.email && parsed?.role) {
        setCurrentUserAccount({
          email: parsed.email,
          username: parsed.username || parsed.name || parsed.email.split('@')[0],
          role: parsed.role,
        });
      }
      if (parsed?.id) setCurrentSellerId(String(parsed.id).trim().toLowerCase());
    } catch {
      localStorage.removeItem('sso_token');
      localStorage.removeItem('sso_user');
    }
  }, []);

  useEffect(() => {
    const syncUserNameFromStorage = () => {
      try {
        const storedUser = localStorage.getItem('sso_user');
        if (!storedUser) return;
        const parsed = JSON.parse(storedUser);
        const nextName = parsed?.name || parsed?.username;
        if (nextName) {
          setUser((prev: any) => (prev ? { ...prev, name: nextName, username: nextName } : prev));
          setCurrentUserAccount((prev) => (prev ? { ...prev, username: nextName } : prev));
        }
        if (parsed?.id) {
          setCurrentSellerId(String(parsed.id).trim().toLowerCase());
        }
      } catch {}
    };

    window.addEventListener('csulb:user-updated', syncUserNameFromStorage);
    window.addEventListener('storage', syncUserNameFromStorage);
    return () => {
      window.removeEventListener('csulb:user-updated', syncUserNameFromStorage);
      window.removeEventListener('storage', syncUserNameFromStorage);
    };
  }, []);

  const activeSession = token ? getActiveMarketplaceSession() : null;
  const effectiveEmail = token
    ? (user?.email || currentUserAccount?.email || activeSession?.email || '').trim().toLowerCase()
    : '';
  const effectiveRole = token
    ? (user?.role || currentUserAccount?.role || activeSession?.role || '').trim()
    : '';

  useEffect(() => {
    const knownSellerIdMap: Record<string, string> = {
      'nadhirah.michael-ho01@student.csulb.edu': 'ff47816c-a6e9-46af-a1ee-dbeb7890deb9',
    };

    if (user?.id && String(user.id).includes('-')) {
      setCurrentSellerId(String(user.id).trim().toLowerCase());
    } else if (effectiveEmail && knownSellerIdMap[effectiveEmail]) {
      setCurrentSellerId(knownSellerIdMap[effectiveEmail]);
    } else if (effectiveEmail) {
      setCurrentSellerId(effectiveEmail);
    }

    if (!effectiveEmail) return;

    fetch('/api/v1/profile', {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-user-email': effectiveEmail,
        ...(effectiveRole ? { 'x-user-role': effectiveRole } : {}),
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((profileData) => {
        setHeaderAvatar(typeof profileData?.profilePicture === 'string' ? profileData.profilePicture : '');
        const apiId =
          profileData?.id ||
          profileData?.user?.id ||
          profileData?.sellerId ||
          profileData?.userId;
        if (apiId && String(apiId).includes('-')) {
          setCurrentSellerId(String(apiId).trim().toLowerCase());
        } else if (knownSellerIdMap[effectiveEmail]) {
          setCurrentSellerId(knownSellerIdMap[effectiveEmail]);
        }
      })
      .catch(() => {});
  }, [effectiveEmail, effectiveRole, token, user?.id]);

  // Clear the photo on sign-out, and show a new one as soon as it's uploaded on the Profile page.
  useEffect(() => {
    if (!token) setHeaderAvatar('');
  }, [token]);

  useEffect(() => {
    const onAvatarUpdated = (e: Event) => {
      const picture = (e as CustomEvent<{ profilePicture?: string }>).detail?.profilePicture;
      if (typeof picture === 'string') setHeaderAvatar(picture);
    };
    window.addEventListener('csulb:avatar-updated', onAvatarUpdated);
    return () => window.removeEventListener('csulb:avatar-updated', onAvatarUpdated);
  }, []);

  const [userProfile, setUserProfile] = useState<UserGamificationProfile>(
    rewardsEngine.getProfile(effectiveEmail || 'guest')
  );

  // 1. Put applyPointsUpdate right here (before the csulb:points-updated useEffect)
  const applyPointsUpdate = React.useCallback(
    (
      email: string,
      updater?: (current: UserGamificationProfile) => UserGamificationProfile
    ) => {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) return;

      const baseProfile = rewardsEngine.getProfile(normalizedEmail);
      const nextProfile = updater ? updater({ ...baseProfile }) : { ...baseProfile };

      setUserProfile(nextProfile);
      try {
        localStorage.setItem(
          `csulb_perk_points_${normalizedEmail}`,
          String(nextProfile.points)
        );
        window.dispatchEvent(new Event('csulb:points-updated'));
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    },
    []
  );

  // --- Keep reward points the same on every device signed in to this account ---
  // The server copy (Postgres) is loaded once after sign-in; after that, every change
  // made on this device is saved back to the server.
  const rewardsSyncedForRef = React.useRef<string>('');
  const rewardsPushTimerRef = React.useRef<number | undefined>(undefined);
  const rewardsTokenRef = React.useRef<string | null>(null);
  rewardsTokenRef.current = token;

  const pushRewardsToServer = React.useCallback((email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    // Never save before this device has loaded the server copy, or a new device
    // would overwrite the real balance with its starting points.
    if (!normalizedEmail || rewardsSyncedForRef.current !== normalizedEmail || !rewardsTokenRef.current) return;
    window.clearTimeout(rewardsPushTimerRef.current);
    rewardsPushTimerRef.current = window.setTimeout(() => {
      const profile = rewardsEngine.getProfile(normalizedEmail);
      fetch('/api/v1/rewards/sync', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rewardsTokenRef.current}`,
        },
        body: JSON.stringify({ points: profile.points, badges: profile.badges }),
      }).catch(() => {
        // Offline: the change stays on this device and is saved with the next change.
      });
    }, 400);
  }, []);

  useEffect(() => {
    const normalizedEmail = (effectiveEmail || '').trim().toLowerCase();
    if (!normalizedEmail || !token) return;
    let cancelled = false;
    rewardsSyncedForRef.current = '';

    fetch('/api/v1/rewards/sync', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => {
        if (cancelled) return;
        rewardsSyncedForRef.current = normalizedEmail;
        if (data?.profile) {
          // Another device already saved a balance: use it here too.
          rewardsEngine.setProfile(
            normalizedEmail,
            Number(data.profile.points) || 0,
            Array.isArray(data.profile.badges) ? data.profile.badges.map(String) : []
          );
          setUserProfile({ ...rewardsEngine.getProfile(normalizedEmail) });
          window.dispatchEvent(new Event('csulb:points-updated'));
        } else {
          // First device to sync: save this device's balance as the account's balance.
          pushRewardsToServer(normalizedEmail);
        }
      })
      .catch(() => {
        // Server unreachable (e.g. offline): keep this device's copy and don't overwrite the server.
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveEmail, token, pushRewardsToServer]);

  useEffect(() => {
    const refreshPoints = () => {
      if (effectiveEmail) {
        // Read the latest balance (other screens write it to this device's storage),
        // show it, and save it to the server. This doesn't re-send the event, so it can't loop.
        const latest = rewardsEngine.getProfile(effectiveEmail.trim().toLowerCase());
        setUserProfile({ ...latest });
        pushRewardsToServer(effectiveEmail);
      }
    };
    refreshPoints();
    window.addEventListener('csulb:points-updated', refreshPoints);
    return () => window.removeEventListener('csulb:points-updated', refreshPoints);
  }, [effectiveEmail, pushRewardsToServer]);

  // The id this student uses for carpool posts and ride requests.
  const carpoolUserId = currentSellerId || effectiveEmail;

  const loadCarpoolPosts = React.useCallback(async () => {
    setLoadingCarpoolPosts(true);
    setCarpoolError(null);
    try {
      const posts = await carpoolApi.searchPosts({});
      setCarpoolPosts(Array.isArray(posts) ? posts : []);
      if (carpoolUserId) {
        const mine = await carpoolApi.listMyRequests(carpoolUserId).catch(() => []);
        setMyCarpoolRequests(Array.isArray(mine) ? mine : []);
      }
    } catch (err) {
      setCarpoolError(err instanceof Error ? err.message : 'Failed to load carpool posts.');
    } finally {
      setLoadingCarpoolPosts(false);
    }
  }, [carpoolUserId]);

  useEffect(() => {
    if (activeTab === 'carpool') {
      void loadCarpoolPosts();
    }
  }, [activeTab, loadCarpoolPosts]);

  const syncAuthenticatedUser = (payload: any, fallbackEmail?: string) => {
    const tokenValue = payload?.token || payload?.accessToken;
    if (tokenValue) {
      localStorage.setItem('sso_token', tokenValue);
      markSignedInThisSession();
      setToken(tokenValue);
    }

    const rawUser = payload?.user || payload?.account || {};
    const email = (rawUser.email || payload?.email || fallbackEmail || '').trim().toLowerCase();
    const role = (rawUser.role || payload?.role || user?.role || currentUserAccount?.role || '').trim();
    const displayName =
      rawUser.name && rawUser.name !== 'Updated Name'
        ? rawUser.name
        : rawUser.username || (email ? email.split('@')[0] : 'Student');

    if (rawUser.id) {
      setCurrentSellerId(String(rawUser.id).trim().toLowerCase());
    }

    if (email) {
      const normalizedUser = {
        ...user,
        ...rawUser,
        email,
        ...(role ? { role } : {}),
        name: displayName,
        username: rawUser.username || displayName,
      };
      localStorage.setItem('sso_user', JSON.stringify(normalizedUser));
      setUser(normalizedUser);
      if (role) {
        setCurrentUserAccount({
          email,
          username: normalizedUser.username,
          role,
        });
      }
    }
  };

  const handleLoginResponse = (data: any) => {
    const resolvedEmail = data?.email || data?.user?.email || data?.account?.email;
    if (resolvedEmail) {
      setMfaEmail(resolvedEmail);
    }

    if (data.requiresMfaChoice || data.requires2FA || data.challenge) {
      setRequiresMfaChoice(true);
      setMfaChoiceChallenge(data.challenge || 'initial-app-challenge');
      return;
    }

    if (data.requiresMFA) {
      setRequiresMFA(true);
      setMfaChallenge(data.challenge);
      if (resolvedEmail) setMfaEmail(resolvedEmail);
      return;
    }

    const tokenValue = data?.token || data?.accessToken;
    if (tokenValue) {
      syncAuthenticatedUser(data, resolvedEmail);
      setRequiresMfaChoice(false);
      setRequiresMFA(false);
      setRequiresEmailOtpInput(false);
      if (data.requiresMFASetup) {
        setRequiresMFASetup(true);
      }
      return;
    }

    setRequiresMfaChoice(true);
  };

  const handleVerifyLoginMFA = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError('');

    let targetEmail = mfaEmail;
    if (!targetEmail) {
      try {
        const storedUser = localStorage.getItem('sso_user');
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          if (parsed.email) targetEmail = parsed.email;
        }
      } catch (err) {}
    }
    if (!targetEmail) {
      targetEmail = 'nadhirah.michael-ho01@student.csulb.edu';
    }

    try {
      const res = await fetch('/api/auth/mfa/verify-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, challenge: mfaChallenge, code: mfaCodeInput }),
      });
      const data = await res.json();

      if (res.ok) {
        syncAuthenticatedUser(data, targetEmail);
        setRequiresMFA(false);
        setRequiresMfaChoice(false);
        setRequiresEmailOtpInput(false);
      } else {
        setMfaError(data.error || 'Invalid authenticator code');
      }
    } catch (err) {
      setMfaError('Network error verifying MFA code.');
    }
  };

  const handleLogout = () => {
    clearSignedInThisSession();
    // Remove this account's saved API answers (schedule, profile...) from the offline cache,
    // so the next person on this computer can't read them offline. The app shell stays cached.
    if (typeof caches !== 'undefined') {
      caches
        .keys()
        .then((names) =>
          Promise.all(
            names.map(async (name) => {
              const cache = await caches.open(name);
              const requests = await cache.keys();
              await Promise.all(
                requests.filter((r) => new URL(r.url).pathname.startsWith('/api/')).map((r) => cache.delete(r))
              );
            })
          )
        )
        .catch(() => {});
    }
    localStorage.removeItem('token');
    localStorage.removeItem('sso_token');
    localStorage.removeItem('sso_user');
    setToken(null);
    setUser(null);
    setRequiresMfaChoice(false);
    setMfaChoiceChallenge('initial-app-challenge');
    setRequiresMFA(false);
    setMfaChallenge(null);
    setRequiresMFASetup(false);
    setRequiresEmailOtpInput(false);
    setMfaEmail('');
    setCurrentUserAccount(null);
    setCurrentSellerId('');
    setShowAuthModal(false);
    setActiveChatListing(null);
    setShowCreateCarpoolForm(false);
    setSelectedCarpoolMatch(null);
  };

  const handleSyncSuccess = () => {
    setScheduleRefreshKey((prev) => prev + 1);
    setShowManualForm(false);
    setShowOcrUploader(false);
    setShowIcsUploader(false);
  };

  const handleOpenChat = (listing: Listing) => {
    if (!effectiveEmail || !effectiveRole) {
      alert('Both an email address and a role are required to access Marketplace Chat.');
      return;
    }
    setActiveChatListing(listing);
  };

  // 2. Put the three handlers right here (after handleOpenChat and before the `if (!token && ...)` return)
  const handleListingCreated = () => {
    setShowCreateListingForm(false);
    setMarketplaceRefreshKey((prev) => prev + 1);
    if (effectiveEmail) applyPointsUpdate(effectiveEmail);
  };

  const handleRsvpUpdated = () => {
    if (effectiveEmail) applyPointsUpdate(effectiveEmail);
  };

  // UC #12: community actions go through the same rewardsEngine + Postgres sync as RSVPs.
  const handleCommunityActionPoints = (points: number, reason: string): boolean => {
    if (!effectiveEmail) return false;
    rewardsEngine.awardPoints(effectiveEmail, points, reason);
    applyPointsUpdate(effectiveEmail);
    return true;
  };

  const handleCarpoolPostCreated = (created: CarpoolPost) => {
    setCarpoolPosts((prev) => [created, ...prev]);
    setShowCreateCarpoolForm(false);
    if (effectiveEmail) {
      rewardsEngine.awardPoints(effectiveEmail, 15, 'Published a carpool post');
      applyPointsUpdate(effectiveEmail);
    }
  };

  const handleRequestCarpoolMatch = async (post: CarpoolPost) => {
    if (!effectiveEmail) {
      alert('Please sign in with your CSULB email to request a carpool match.');
      return;
    }

    const requesterId = currentSellerId || effectiveEmail;
    const requesterName =
      user?.name || user?.username || currentUserAccount?.username || effectiveEmail.split('@')[0];

    setRequestingPostId(post.id);
    try {
      const createdRequest = await carpoolApi.requestMatch(
        post.id,
        requesterId,
        requesterName
      );
      setSubmittedRequestsByPost((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] ?? []), createdRequest],
      }));
      setCarpoolNotice(`Ride request sent to ${post.displayName}. You'll see their answer under "My Ride Requests".`);
      const mine = await carpoolApi.listMyRequests(requesterId).catch(() => null);
      if (mine) setMyCarpoolRequests(mine);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to send carpool match request.');
    } finally {
      setRequestingPostId(null);
    }
  };

  // UC #11 step 7: the student who posted the ride accepts or declines a request;
  // the requester can cancel their own pending request.
  const handleRespondCarpoolRequest = async (
    requestId: string,
    status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED'
  ) => {
    if (!carpoolUserId) {
      alert('Please sign in with your CSULB email to respond to ride requests.');
      return;
    }
    setRespondingRequestId(requestId);
    try {
      await carpoolApi.respondToRequest(requestId, status, carpoolUserId);
      setCarpoolNotice(
        status === 'ACCEPTED'
          ? 'Ride request accepted. The rider can now see the match is confirmed.'
          : status === 'DECLINED'
            ? 'Ride request declined.'
            : 'Your ride request was cancelled.'
      );
      setSubmittedRequestsByPost({});
      await loadCarpoolPosts();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update the ride request.');
    } finally {
      setRespondingRequestId(null);
    }
  };

  const handleCheckoutItem = async (itemId: string) => {
    if (!effectiveEmail || !effectiveRole) {
      alert('Please sign in with both an email address and an assigned role to redeem rewards.');
      return;
    }
    const item = rewardsEngine.getCatalog().find((i) => i.id === itemId);
    if (!item) {
      alert('Item not found in catalog.');
      return;
    }

    // Spend points from the balance saved for this user, so it matches what they see
    // and stays the same after logging out. (The server keeps its own separate balance.)
    const localRes = rewardsEngine.purchaseItem(effectiveEmail, itemId);
    applyPointsUpdate(effectiveEmail, () => localRes.profile);
    if (!localRes.success) {
      alert(localRes.message);
      return;
    }

    // Ask the server to send the confirmation email; its balance doesn't change what's shown.
    try {
      await fetch('/api/rewards/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveEmail,
          email: effectiveEmail,
          rewardTitle: item.name,
          pointCost: item.cost,
        }),
      });
    } catch {
      // Offline: the redemption is still saved locally.
    }
    alert(localRes.message);
  };

  if (!token && !requiresMfaChoice && !requiresMFA && !requiresEmailOtpInput) {
    return (
      <div style={{
        backgroundImage: `linear-gradient(rgba(0, 43, 73, 0.65), rgba(0, 43, 73, 0.85)), url(${campusBgImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}>
        {!showForgotPassword ? (
          <>
            <LoginPortal onLoginSuccess={handleLoginResponse} />
            <button
              type="button"
              onClick={() => {
                setShowForgotPassword(true);
                setResetStatus(null);
                setResetOtpSent(false);
              }}
              style={{
                marginTop: '14px',
                background: 'rgba(0, 43, 73, 0.85)',
                color: '#FFC72C',
                border: '1px solid rgba(255, 199, 44, 0.4)',
                padding: '10px 20px',
                borderRadius: '0.75rem',
                fontWeight: '700',
                fontSize: '14px',
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(0,0,0,0.25)',
              }}
            >
              🔑 Forgot Password?
            </button>
          </>
        ) : (
          <div style={{ width: '100%', maxWidth: '420px', background: '#FFFFFF', padding: '2.5rem', borderRadius: '1.25rem', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', border: '1px solid #E5E7EB' }}>
            <h2 style={{ color: '#002B49', marginTop: 0, fontSize: '22px', fontWeight: '900' }}>Reset Your Password</h2>
            <p style={{ color: '#4B5563', fontSize: '14px', lineHeight: '1.5', marginBottom: '20px' }}>
              {!resetOtpSent
                ? 'Enter your CSULB student email to receive a 6-digit password reset code.'
                : `Enter the 6-digit code sent to ${resetEmail} and choose a new password.`}
            </p>

            {!resetOtpSent ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setResetLoading(true);
                  setResetStatus(null);
                  try {
                    const res = await fetch('/api/auth/forgot-password', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email: resetEmail }),
                    });
                    const data = await res.json();
                    if (res.ok) {
                      setResetOtpSent(true);
                      setResetStatus({ type: 'success', text: data.message });
                    } else {
                      setResetStatus({ type: 'error', text: data.error || 'Failed to send reset code.' });
                    }
                  } catch {
                    setResetStatus({ type: 'error', text: 'Network error connecting to server.' });
                  } finally {
                    setResetLoading(false);
                  }
                }}
              >
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="first.last01@student.csulb.edu"
                  required
                  style={{ width: '100%', padding: '12px 14px', fontSize: '14px', marginBottom: '16px', boxSizing: 'border-box', border: '1.5px solid #D1D5DB', borderRadius: '0.75rem', background: '#F9FAFB' }}
                />
                <button
                  type="submit"
                  disabled={resetLoading}
                  style={{ width: '100%', background: '#FFC72C', color: '#111827', padding: '13px', border: 'none', borderRadius: '0.85rem', fontWeight: '800', fontSize: '15px', cursor: 'pointer', opacity: resetLoading ? 0.6 : 1 }}
                >
                  {resetLoading ? 'Sending Code...' : 'Send Reset Code'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setResetLoading(true);
                  setResetStatus(null);
                  try {
                    const res = await fetch('/api/auth/reset-password', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email: resetEmail, otp: resetOtp, newPassword: resetNewPassword }),
                    });
                    const data = await res.json();
                    if (res.ok) {
                      setResetStatus({ type: 'success', text: data.message });
                      setTimeout(() => {
                        setShowForgotPassword(false);
                        setResetOtpSent(false);
                        setResetOtp('');
                        setResetNewPassword('');
                        setResetStatus(null);
                      }, 1500);
                    } else {
                      setResetStatus({ type: 'error', text: data.error || 'Failed to reset password.' });
                    }
                  } catch {
                    setResetStatus({ type: 'error', text: 'Network error resetting password.' });
                  } finally {
                    setResetLoading(false);
                  }
                }}
              >
                <input
                  type="text"
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-Digit Verification Code"
                  maxLength={6}
                  required
                  style={{ width: '100%', padding: '12px 14px', fontSize: '16px', letterSpacing: '3px', textAlign: 'center', marginBottom: '12px', boxSizing: 'border-box', border: '1.5px solid #D1D5DB', borderRadius: '0.75rem', background: '#F9FAFB' }}
                />
                <input
                  type="password"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="Enter New Password"
                  required
                  style={{ width: '100%', padding: '12px 14px', fontSize: '14px', marginBottom: '16px', boxSizing: 'border-box', border: '1.5px solid #D1D5DB', borderRadius: '0.75rem', background: '#F9FAFB' }}
                />
                <button
                  type="submit"
                  disabled={resetLoading}
                  style={{ width: '100%', background: '#002B49', color: '#FFC72C', padding: '13px', border: 'none', borderRadius: '0.85rem', fontWeight: '800', fontSize: '15px', cursor: 'pointer', opacity: resetLoading ? 0.6 : 1 }}
                >
                  {resetLoading ? 'Updating Password...' : 'Confirm New Password'}
                </button>
              </form>
            )}

            {resetStatus && (
              <p style={{ marginTop: '14px', fontSize: '13px', fontWeight: '700', textAlign: 'center', color: resetStatus.type === 'error' ? '#DC2626' : '#059669' }}>
                {resetStatus.type === 'error' ? '⚠️ ' : '✅ '}
                {resetStatus.text}
              </p>
            )}

            <div style={{ marginTop: '18px', paddingTop: '14px', borderTop: '1px solid #E5E7EB', textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  setShowForgotPassword(false);
                  setResetStatus(null);
                }}
                style={{ background: 'transparent', border: 'none', color: '#002B49', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}
              >
                ← Back to Login
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!token && requiresMfaChoice) {
    return (
      <div style={{
        backgroundImage: `linear-gradient(rgba(0, 43, 73, 0.65), rgba(0, 43, 73, 0.85)), url(${campusBgImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          {logoImage && (
            <div
              style={{
                width: '80px',
                height: '80px',
                borderRadius: '50%',
                backgroundImage: `url(${logoImage})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                border: '3px solid #FFC72C',
                margin: '0 auto 12px auto',
                boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
              }}
            />
          )}
          <h1 style={{ color: '#FFFFFF', fontSize: '26px', fontWeight: '900', margin: 0, textShadow: '0 2px 4px rgba(0,0,0,0.4)' }}>
            CSULB Campus Resource Finder
          </h1>
          <p style={{ color: '#FFC72C', fontSize: '15px', fontWeight: '700', margin: '6px 0 0' }}>
            Choose Verification Method
          </p>
        </div>

        <div style={{ width: '100%', maxWidth: '420px', background: '#FFFFFF', padding: '2.5rem', borderRadius: '1.25rem', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', textAlign: 'center', border: '1px solid #E5E7EB' }}>
          <p style={{ color: '#4B5563', fontSize: '15px', marginBottom: '24px', lineHeight: '1.5' }}>Select how you would like to receive your verification code.</p>

          <button
            onClick={() => {
              setRequiresMfaChoice(false);
              setRequiresEmailOtpInput(true);
            }}
            style={{ width: '100%', background: '#002B49', color: '#FFC72C', padding: '14px', border: 'none', borderRadius: '0.85rem', fontWeight: '800', fontSize: '15px', cursor: 'pointer', marginBottom: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
          >
            ✉️ Email Verification Code
          </button>

          <button
            onClick={async () => {
              try {
                const res = await fetch('/api/auth/mfa/choose-method', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ email: mfaEmail, challenge: mfaChoiceChallenge, method: 'totp' }),
                });
                const data = await res.json();
                if (res.ok && data.requiresMFA) {
                  setRequiresMfaChoice(false);
                  setRequiresMFA(true);
                  setMfaChallenge(data.challenge);
                } else {
                  alert(data.error || 'Failed to load authenticator flow.');
                }
              } catch (err) {
                alert('Network error connecting to server.');
              }
            }}
            style={{ width: '100%', background: '#F3F4F6', color: '#111827', padding: '14px', border: '1.5px solid #D1D5DB', borderRadius: '0.85rem', fontWeight: '800', fontSize: '15px', cursor: 'pointer' }}
          >
            🔐 Use Authenticator App
          </button>

          <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #E5E7EB' }}>
            <button
              onClick={() => setRequiresMfaChoice(false)}
              style={{ width: '100%', background: 'transparent', color: '#002B49', border: 'none', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}
            >
              ← Back to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (requiresEmailOtpInput) {
    return (
      <div style={{
        backgroundImage: `linear-gradient(rgba(0, 43, 73, 0.65), rgba(0, 43, 73, 0.85)), url(${campusBgImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}>
        <div style={{ width: '100%', maxWidth: '420px', position: 'relative' }}>
          <button
            onClick={() => {
              setRequiresEmailOtpInput(false);
              setRequiresMfaChoice(true);
            }}
            style={{ background: 'transparent', border: 'none', color: '#FFC72C', fontWeight: '800', cursor: 'pointer', fontSize: '14px', marginBottom: '12px' }}
          >
            ← Back to Verification Methods
          </button>

          <LoginWith2FA
            initialEmail={mfaEmail}
            autoSendOtp={Boolean(mfaEmail)}
            onLoginSuccess={(data) => {
              syncAuthenticatedUser(data, data?.user?.email || mfaEmail);
              setRequiresEmailOtpInput(false);
              setRequiresMfaChoice(false);
            }}
          />
        </div>
      </div>
    );
  }

  if (requiresMFA) {
    return (
      <div style={{ maxWidth: '420px', margin: '80px auto', padding: '2.5rem', background: '#FFFFFF', borderRadius: '1.25rem', boxShadow: '0 10px 25px rgba(0,0,0,0.06)', fontFamily: 'system-ui, sans-serif', border: '1px solid #E5E7EB' }}>
        <h2 style={{ color: '#111827', marginTop: 0, fontSize: '24px', fontWeight: '800' }}>Two-Factor Authentication</h2>
        <p style={{ color: '#4B5563', fontSize: '15px', lineHeight: '1.5', marginBottom: '20px' }}>Enter the 6-digit code from your authenticator app.</p>
        <form onSubmit={handleVerifyLoginMFA}>
          <input
            value={mfaCodeInput}
            onChange={(e) => setMfaCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            maxLength={6}
            autoFocus
            style={{ width: '100%', padding: '14px', fontSize: '20px', textAlign: 'center', letterSpacing: '4px', marginBottom: '18px', boxSizing: 'border-box', border: '1.5px solid #D1D5DB', borderRadius: '0.75rem', background: '#F9FAFB' }}
          />
          <button type="submit" style={{ width: '100%', background: '#FFC72C', color: '#111827', padding: '14px', border: 'none', borderRadius: '0.85rem', fontWeight: '800', fontSize: '16px', cursor: 'pointer', boxShadow: '0 4px 6px rgba(255,199,44,0.3)' }}>
            Verify & Sign In
          </button>
        </form>
        {mfaError && <p style={{ color: '#DC2626', fontSize: '14px', marginTop: '12px', textAlign: 'center', fontWeight: 'bold' }}>⚠️ {mfaError}</p>}
      </div>
    );
  }

  if (token && requiresMFASetup) {
    return (
      <MFASetup
        token={token}
        onSetupSuccess={(newToken) => {
          localStorage.setItem('sso_token', newToken);
          markSignedInThisSession();
          setToken(newToken);
          setRequiresMFASetup(false);
        }}
      />
    );
  }

  if (activeChatListing) {
    if (!effectiveEmail || !effectiveRole) {
      return (
        <div style={{ maxWidth: '520px', margin: '48px auto', background: '#FFFFFF', padding: '28px', borderRadius: '16px', border: '1px solid #E5E7EB', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
          <h3 style={{ margin: '0 0 10px 0', color: '#002B49' }}>Sign In Required (Email + Role)</h3>
          <p style={{ color: '#4B5563', fontSize: '14px' }}>
            Both an email address and a role are required to access Marketplace Chat.
          </p>
          <button
            onClick={() => setActiveChatListing(null)}
            style={{ background: '#002B49', color: '#FFC72C', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}
          >
            ← Back
          </button>
        </div>
      );
    }

    return (
      <SellerChatModal
        listing={activeChatListing}
        currentUserEmail={effectiveEmail}
        currentUserRole={effectiveRole}
        onBack={() => setActiveChatListing(null)}
      />
    );
  }

  return (
    <div style={{
      backgroundImage: `linear-gradient(rgba(247, 247, 245, 0.40), rgba(247, 247, 245, 0.90)), url(${campusBgImage})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      minHeight: '100vh',
      padding: '24px 20px 100px 20px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      maxWidth: '1200px',
      margin: '0 auto',
      color: '#111827',
      boxSizing: 'border-box',
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '24px',
        borderBottom: '2px solid #E5E7EB',
        paddingBottom: '18px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundImage: logoImage ? `url(${logoImage})` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              border: '2.5px solid #FFC72C',
              flexShrink: 0,
              boxShadow: '0 2px 4px rgba(0,0,0,0.06)',
            }}
          />
          <div>
            <h1 style={{ margin: 0, color: '#111827', fontSize: '24px', fontWeight: '900', letterSpacing: '-0.5px' }}>CSULB Campus Resource Finder</h1>
            <p style={{ margin: '6px 0 0', color: '#4B5563', fontSize: '15px', fontWeight: '600' }}>
              Welcome, {user?.name || user?.username || 'Student'} ({effectiveEmail || 'student@student.csulb.edu'})
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => setShowAuthModal(true)}
            style={{ padding: '10px 16px', background: '#334151', color: '#F8FAFC', border: '1px solid #475569', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: '700', fontSize: '13px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
          >
            {currentUserAccount ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                {headerAvatar ? (
                  <img
                    src={headerAvatar}
                    alt=""
                    style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #FFC72C', margin: '-6px 0' }}
                  />
                ) : (
                  <span aria-hidden="true">👤</span>
                )}
                {`${currentUserAccount.username} (${currentUserAccount.role})`}
              </span>
            ) : (
              '🔐 Account & Profile'
            )}
          </button>

          <button
            onClick={() => { setShowOcrUploader(!showOcrUploader); setShowIcsUploader(false); setShowManualForm(false); }}
            style={{ padding: '10px 16px', background: '#141414', color: '#FFC72C', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: '800', fontSize: '13px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
          >
            {showOcrUploader ? 'Close OCR' : '📷 OCR'}
          </button>

          <button
            onClick={() => { setShowIcsUploader(!showIcsUploader); setShowOcrUploader(false); setShowManualForm(false); }}
            style={{ padding: '10px 16px', background: '#141414', color: '#FFC72C', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: '800', fontSize: '13px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
          >
            {showIcsUploader ? 'Close .ics' : '📅 .ics'}
          </button>

          <button
            onClick={() => { setShowManualForm(!showManualForm); setShowOcrUploader(false); setShowIcsUploader(false); }}
            style={{ padding: '10px 16px', background: '#374151', color: '#ffffff', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: '800', fontSize: '13px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
          >
            {showManualForm ? 'Close Form' : '✏️ Add'}
          </button>

          {activeTab === 'marketplace' && (
            <button
              onClick={() => {
                if (!effectiveEmail || !effectiveRole) {
                  alert('Please sign in with both an email address and a role to create a listing.');
                  return;
                }
                setShowCreateListingForm((prev) => !prev);
              }}
              style={{ padding: '10px 16px', background: '#FFC72C', color: '#002B49', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: '900', fontSize: '13px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
            >
              {showCreateListingForm ? 'Close Listing Form' : '➕ Create Listing'}
            </button>
          )}

          <button
            onClick={handleLogout}
            style={{ padding: '10px 16px', background: '#DC2626', color: '#ffffff', border: 'none', borderRadius: '0.75rem', cursor: 'pointer', fontWeight: '800', fontSize: '13px', boxShadow: '0 2px 4px rgba(220,38,38,0.2)' }}
          >
            Sign Out
          </button>
        </div>
      </div>

      {showOcrUploader && <ScheduleUploader onUploadSuccess={handleSyncSuccess} />}
      {showIcsUploader && <ICSUploader onUploadSuccess={handleSyncSuccess} />}
      {showManualForm && <ScheduleUploadForm onUploadSuccess={handleSyncSuccess} />}

      {!isOnline && (
        <OfflineBanner onOpenEmergency={openEmergencyContacts} onOpenMap={() => setActiveTab('map')} />
      )}

      {/* Navigation Tabs Bar */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <button onClick={() => setActiveTab('dashboard')} style={{ padding: '10px 18px', background: activeTab === 'dashboard' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'dashboard' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          📊 Dashboard
        </button>
        <button onClick={() => setActiveTab('schedule')} style={{ padding: '10px 18px', background: activeTab === 'schedule' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'schedule' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          📅 Schedule
        </button>
        <button onClick={() => setActiveTab('map')} style={{ padding: '10px 18px', background: activeTab === 'map' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'map' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🗺️ Campus Map
        </button>
        <button onClick={() => setActiveTab('indoor')} style={{ padding: '10px 18px', background: activeTab === 'indoor' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'indoor' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🏢 Indoor Navigator
        </button>
        <button onClick={() => setActiveTab('directory')} style={{ padding: '10px 18px', background: activeTab === 'directory' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'directory' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🤝 Basic Needs
        </button>
        <button onClick={() => setActiveTab('resources')} style={{ padding: '10px 18px', background: activeTab === 'resources' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'resources' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🏛️ Official Resources
        </button>
        <button onClick={() => setActiveTab('marketplace')} style={{ padding: '10px 18px', background: activeTab === 'marketplace' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'marketplace' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🛍️ Marketplace
        </button>
        <button onClick={() => setActiveTab('events')} style={{ padding: '10px 18px', background: activeTab === 'events' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'events' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🎉 Events & Clubs
        </button>
        <button onClick={() => setActiveTab('campus-life')} style={{ padding: '10px 18px', background: activeTab === 'campus-life' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'campus-life' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🧭 Campus Life
        </button>
        <button onClick={() => setActiveTab('study-groups')} style={{ padding: '10px 18px', background: activeTab === 'study-groups' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'study-groups' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          📚 Study Groups
        </button>
        <button onClick={() => setActiveTab('carpool')} style={{ padding: '10px 18px', background: activeTab === 'carpool' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'carpool' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🚗 Carpool
        </button>
        <button onClick={() => setActiveTab('rewards')} style={{ padding: '10px 18px', background: activeTab === 'rewards' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'rewards' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          🏆 Rewards ({userProfile.points} PTS)
        </button>
        <button onClick={() => setActiveTab('profile')} style={{ padding: '10px 18px', background: activeTab === 'profile' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'profile' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          👤 Profile
        </button>
        <button onClick={() => setActiveTab('about')} style={{ padding: '10px 18px', background: activeTab === 'about' ? '#FFC72C' : '#FFFFFF', color: activeTab === 'about' ? '#111827' : '#4B5563', border: '1px solid #D1D5DB', borderRadius: '0.75rem', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}>
          ℹ️ About
        </button>
      </div>

      {/* Render Active Tab Content */}
      <div style={{ background: '#FFFFFF', padding: '2rem', borderRadius: '1.25rem', border: '1px solid #E5E7EB', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.02)' }}>
        {!isOnline && !(OFFLINE_READY_TABS as readonly string[]).includes(activeTab) && (
          <OfflineFeatureNotice onOpenEmergency={openEmergencyContacts} />
        )}
        {activeTab === 'dashboard' && (
          <PersonalDashboard
            onNameUpdated={(newName: string) => {
              setUser((prev: any) => (prev ? { ...prev, name: newName, username: newName } : prev));
              setCurrentUserAccount((prev) => (prev ? { ...prev, username: newName } : prev));
              // Save the new name in the database too. Logging out clears the copy in this browser,
              // and the next login reads the name from the database.
              fetch('/api/v1/profile', {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ name: newName }),
              }).catch(() => {});
            }}
          />
        )}
        {activeTab === 'schedule' && <ScheduleViewer key={scheduleRefreshKey} />}
        {activeTab === 'map' && <CampusMap />}
        {activeTab === 'indoor' && <IndoorNavigator />}
        {activeTab === 'directory' && (
          <BasicNeedsDirectory key={directoryKey} initialTab={directoryInitialTab} />
        )}
        {activeTab === 'resources' && <ExternalLinks />}
        {activeTab === 'marketplace' && (
          <>
            {showCreateListingForm && effectiveEmail && effectiveRole && (
              <CreateListingFormWithPhoto
                defaultSellerEmail={effectiveEmail}
                currentUserRole={effectiveRole}
                onBack={() => setShowCreateListingForm(false)}
                onPostSuccess={handleListingCreated}
              />
            )}
            <PostgresMarketplaceFeed
              refreshKey={marketplaceRefreshKey}
              currentUserEmail={effectiveEmail}
              currentUserRole={effectiveRole}
              currentSellerId={currentSellerId}
              onOpenChat={handleOpenChat}
            />
          </>
        )}
        {activeTab === 'events' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
            <CampusEventsAndClubsView
              currentUserEmail={effectiveEmail || 'guest@student.csulb.edu'}
              onRsvpSuccess={handleRsvpUpdated}
            />
            <FoodAndStudySpotsPanel />
          </div>
        )}
        {activeTab === 'campus-life' && (
          <CampusExperienceDashboard
            currentUserEmail={effectiveEmail || 'guest@student.csulb.edu'}
            currentPoints={userProfile.points}
            onPointsEarned={handleCommunityActionPoints}
            onOpenSchedule={() => setActiveTab('schedule')}
          />
        )}
        {activeTab === 'study-groups' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
            <StudyGroupsView
              currentUserEmail={effectiveEmail || 'student@student.csulb.edu'}
              onJoinedOrCreated={handleRsvpUpdated}
            />
            <FoodAndStudySpotsPanel />
          </div>
        )}
        {activeTab === 'carpool' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 900, color: '#111827' }}>
                  🚗 CSULB Campus Carpool Hub
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#4B5563' }}>
                  Search commuter matches, create a new ride or rider post, and view full post & request details.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowCreateCarpoolForm((prev) => !prev)}
                style={{
                  padding: '10px 16px',
                  background: '#002B49',
                  color: '#FFC72C',
                  border: 'none',
                  borderRadius: '0.75rem',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                {showCreateCarpoolForm ? '✕ Close Post Form' : '➕ Create Carpool Post'}
              </button>
            </div>

            {showCreateCarpoolForm && (
              <CarpoolPostForm
                userId={currentSellerId || effectiveEmail || 'guest'}
                defaultDisplayName={user?.name || user?.username || currentUserAccount?.username || ''}
                onSuccess={handleCarpoolPostCreated}
              />
            )}

            {carpoolNotice && (
              <div
                role="status"
                style={{ padding: '10px 14px', borderRadius: '0.75rem', background: '#EFF6FF', color: '#1E40AF', fontSize: '13px', fontWeight: 700, display: 'flex', justifyContent: 'space-between', gap: '10px' }}
              >
                <span>{carpoolNotice}</span>
                <button type="button" onClick={() => setCarpoolNotice(null)} aria-label="Dismiss" style={{ background: 'none', border: 'none', color: '#1E40AF', cursor: 'pointer', fontWeight: 800 }}>
                  ✕
                </button>
              </div>
            )}

            <CarpoolMatchSearch
              currentUserId={carpoolUserId}
              initialDestination="CSULB"
              onSelectMatch={(match) => setSelectedCarpoolMatch(match)}
              onRequestMatch={handleRequestCarpoolMatch}
              requestingPostId={requestingPostId}
            />

            {myCarpoolRequests.length > 0 && (
              <section>
                <h3 style={{ margin: '0 0 10px', fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                  📨 My Ride Requests
                </h3>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {myCarpoolRequests.map((req) => (
                    <li
                      key={req.requestId}
                      style={{ border: '1px solid #E5E7EB', borderRadius: '0.75rem', padding: '10px 14px', background: '#FFFFFF', fontSize: '13px', color: '#374151', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
                    >
                      <span>
                        {req.post
                          ? `${req.post.displayName}: ${req.post.originArea} → ${req.post.destination} (${req.post.departureDate} ${req.post.departureTime})`
                          : 'Post removed'}{' '}
                        —{' '}
                        <strong style={{ color: req.status === 'ACCEPTED' ? '#059669' : req.status === 'DECLINED' ? '#DC2626' : '#92400E' }}>
                          {req.status === 'ACCEPTED' ? '✓ Match confirmed' : req.status === 'DECLINED' ? 'Declined' : req.status === 'CANCELLED' ? 'Cancelled' : 'Waiting for reply'}
                        </strong>
                        {req.status === 'DECLINED' && ' — search above to find other matches.'}
                      </span>
                      {req.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={respondingRequestId === req.requestId}
                          onClick={() => handleRespondCarpoolRequest(req.requestId, 'CANCELLED')}
                          style={{ padding: '6px 10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', background: '#FFFFFF', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                        >
                          Cancel request
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {selectedCarpoolMatch && (
              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: '0.85rem',
                  background: '#F0F9FF',
                  border: '1px solid #BAE6FD',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '13px', color: '#002B49' }}>
                  <strong>Selected Match ({selectedCarpoolMatch.role}):</strong> {selectedCarpoolMatch.displayName} |{' '}
                  {selectedCarpoolMatch.originArea} → {selectedCarpoolMatch.destination} |{' '}
                  {selectedCarpoolMatch.departureDate} at {selectedCarpoolMatch.departureTime} | Seats:{' '}
                  {selectedCarpoolMatch.role === 'DRIVER' ? selectedCarpoolMatch.availableSeats : 'N/A (Rider)'}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCarpoolMatch(null)}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #7DD3FC',
                    color: '#0369A1',
                    borderRadius: '0.5rem',
                    padding: '6px 10px',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  Dismiss
                </button>
              </div>
            )}

            <section>
              <h3 style={{ margin: '0 0 14px', fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                📋 All Carpool Posts
              </h3>

              {loadingCarpoolPosts ? (
                <p style={{ fontSize: '14px', color: '#6B7280' }}>Loading carpool posts...</p>
              ) : carpoolError ? (
                <p role="alert" style={{ fontSize: '14px', color: '#DC2626', fontWeight: 700 }}>
                  {carpoolError}
                </p>
              ) : carpoolPosts.length === 0 ? (
                <p style={{ fontSize: '14px', color: '#6B7280' }}>
                  No carpool posts found. Click <strong>Create Carpool Post</strong> to publish one.
                </p>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                    gap: '16px',
                  }}
                >
                  {carpoolPosts.map((post) => {
                    const allRequests = [
                      ...(post.requests ?? []),
                      ...(submittedRequestsByPost[post.id] ?? []).filter(
                        (extra) => !(post.requests ?? []).some((r) => r.requestId === extra.requestId)
                      ),
                    ];
                    const isMyPost = Boolean(carpoolUserId) && post.userId === carpoolUserId;

                    return (
                      <div
                        key={post.id}
                        style={{
                          border: '1px solid #E5E7EB',
                          borderRadius: '1rem',
                          padding: '12px',
                          background: '#F9FAFB',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <CarpoolProfileCard
                          post={post}
                          onRequestMatch={isMyPost ? undefined : handleRequestCarpoolMatch}
                          isRequesting={requestingPostId === post.id}
                        />
                        {isMyPost && (
                          <span style={{ fontSize: '11px', fontWeight: 800, color: '#7C3AED', padding: '0 4px' }}>
                            Your post — respond to requests below
                          </span>
                        )}

                        <div style={{ fontSize: '12px', color: '#4B5563', padding: '0 4px' }}>
                          <div>
                            <strong>Post ID:</strong> {post.id} &bull; <strong>User:</strong> {post.userId}
                          </div>
                          <div>
                            <strong>Departure Alert:</strong> {post.savedAlert ? 'Saved' : 'Not Saved'} &bull;{' '}
                            <strong>Created:</strong> {post.createdAt}
                          </div>

                          {allRequests.length > 0 && (
                            <div style={{ marginTop: '8px' }}>
                              <strong>Match Requests ({allRequests.length}):</strong>
                              <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                                {allRequests.map((req) => (
                                  <li key={req.requestId} style={{ marginBottom: '4px' }}>
                                    {req.requesterName} &mdash; <strong>{req.status}</strong>
                                    {isMyPost && req.status === 'PENDING' && (
                                      <span style={{ display: 'inline-flex', gap: '6px', marginLeft: '8px' }}>
                                        <button
                                          type="button"
                                          disabled={respondingRequestId === req.requestId}
                                          onClick={() => handleRespondCarpoolRequest(req.requestId, 'ACCEPTED')}
                                          style={{ padding: '3px 10px', borderRadius: '0.5rem', border: 'none', background: '#10B981', color: '#FFFFFF', fontWeight: 800, fontSize: '11px', cursor: 'pointer' }}
                                        >
                                          Accept
                                        </button>
                                        <button
                                          type="button"
                                          disabled={respondingRequestId === req.requestId}
                                          onClick={() => handleRespondCarpoolRequest(req.requestId, 'DECLINED')}
                                          style={{ padding: '3px 10px', borderRadius: '0.5rem', border: 'none', background: '#EF4444', color: '#FFFFFF', fontWeight: 800, fontSize: '11px', cursor: 'pointer' }}
                                        >
                                          Decline
                                        </button>
                                      </span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
        {activeTab === 'rewards' && (
          <RewardsShopView profile={userProfile} onCheckout={handleCheckoutItem} />
        )}
        {activeTab === 'profile' && (
          <ProfilePage
            onUpdate={(updated) => {
              setUser((prev: any) => {
                const updatedUser = { ...prev, name: updated.name, username: updated.name };
                localStorage.setItem('sso_user', JSON.stringify(updatedUser));
                return updatedUser;
              });
              setCurrentUserAccount((prev) => (prev ? { ...prev, username: updated.name } : prev));
            }}
          />
        )}
        {activeTab === 'about' && <AboutPage />}
      </div>

      {showAuthModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <AuthAndProfileModal
            currentUser={currentUserAccount}
            onLoginSuccess={(account) => {
              syncAuthenticatedUser(
                {
                  account,
                  user: {
                    ...user,
                    email: account.email || user?.email || currentUserAccount?.email,
                    name: account.username,
                    username: account.username,
                    role: account.role,
                  },
                },
                user?.email || currentUserAccount?.email
              );
              setShowAuthModal(false);
            }}
            onLogout={() => {
              setCurrentUserAccount(null);
              setShowAuthModal(false);
            }}
            onBack={() => setShowAuthModal(false)}
          />
        </div>
      )}
    </div>
  );
}