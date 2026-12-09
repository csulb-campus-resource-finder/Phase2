import React, { useState, useEffect, useCallback } from 'react';
import {
  Listing,
  ListingStatus,
  applyPersistedStatuses,
  normalizeListingStatus,
  persistListingStatus,
} from './marketplace/marketplaceService.js';
import { CreateListingForm } from './CreateListingForm.js';
import { SellerChatModal } from './SellerChatModal.js';
import { StudyGroupsView } from './StudyGroupsViews.js';
import { getActiveMarketplaceSession, buildMarketplaceHeaders } from './utils/marketplaceAuth.js';

interface HubListing extends Listing {
  sellerEmail?: string;
  description?: string;
}

interface HubEvent {
  id: string;
  eventName: string;
  eventDate: string;
  location: string;
  orgName: string;
  attendees?: string[];
}

interface HubClub {
  id: string;
  orgName: string;
  category: string;
  meeting: string;
  discordLink: string;
  isMember?: boolean;
}

const HUB_LISTINGS_STORAGE_KEY = 'csulb_community_hub_listings_v1';

const INITIAL_LISTINGS: HubListing[] = [
  { id: '1', title: 'TI-84 Plus CE Calc', price: 40, condition: 'Used', category: 'electronics', safeMeetupZoneId: 'zone-up-lobby', status: 'ACTIVE', imageUrl: 'https://via.placeholder.com/120', sellerId: 'seller1', sellerName: 'Alex' },
  { id: '2', title: '882-E Scantrons', price: 0, condition: 'New', category: 'other', safeMeetupZoneId: 'zone-usu-desk', status: 'ACTIVE', imageUrl: 'https://via.placeholder.com/120', sellerId: 'seller2', sellerName: 'Taylor' },
  { id: '3', title: 'Principles of Internal Medicine', price: 20, condition: 'Used - Good', category: 'textbooks', safeMeetupZoneId: 'zone-library-plaza', status: 'PENDING', imageUrl: 'https://via.placeholder.com/120', sellerId: 'seller3', sellerName: 'Jordan' },
  { id: '4', title: 'iPad Air w/ pencil', price: 400, condition: 'Like New', category: 'electronics', safeMeetupZoneId: 'zone-up-lobby', status: 'ACTIVE', imageUrl: 'https://via.placeholder.com/120', sellerId: 'seller4', sellerName: 'Random User' },
  { id: '5', title: 'Cap and Gown', price: 0, condition: 'Used once', category: 'other', safeMeetupZoneId: 'zone-usu-desk', status: 'SOLD', imageUrl: 'https://via.placeholder.com/120', sellerId: 'seller5', sellerName: 'Morgan' },
  { id: '6', title: 'Flat Screen Tv', price: 80, condition: 'Good', category: 'furniture', safeMeetupZoneId: 'zone-library-plaza', status: 'ACTIVE', imageUrl: 'https://via.placeholder.com/120', sellerId: 'seller6', sellerName: 'Chris' },
];

const DEFAULT_EVENTS: HubEvent[] = [
  { id: 'ev1', eventName: 'Week of Welcome', eventDate: 'Sept 2, 2026', location: "Speaker's Lawn", orgName: 'ASI', attendees: [] },
  { id: 'ev2', eventName: 'Campus Movie Night', eventDate: 'Oct 15, 2026', location: 'USU West Lawn', orgName: 'Beach Events', attendees: [] },
];

const DEFAULT_CLUBS: HubClub[] = [
  { id: 'club-acm', orgName: 'ACM CSULB', category: 'Technology', meeting: 'Wednesdays 5:00 PM (ECS 302)', discordLink: 'https://discord.com/invite/zYRBYU2nqD', isMember: false },
  { id: 'club-ieee', orgName: 'IEEE CSULB', category: 'Engineering', meeting: 'Thursdays 6:00 PM (VEC 112)', discordLink: 'https://discord.com/invite/EWVPk4H', isMember: false },
];

function loadInitialHubListings(): HubListing[] {
  try {
    const raw = localStorage.getItem(HUB_LISTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HubListing[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return applyPersistedStatuses(parsed);
      }
    }
  } catch {}
  return applyPersistedStatuses(INITIAL_LISTINGS);
}

function mapApiListingToHub(row: any): HubListing {
  const id = String(row.id);
  const status = normalizeListingStatus(row.status ?? 'ACTIVE');
  const sellerEmail = row.seller_email || row.sellerEmail;
  return {
    id,
    title: row.title ?? 'Untitled Listing',
    price: Number(row.price ?? 0),
    condition: row.condition ?? 'Used - Good',
    category: row.category ?? 'other',
    description: row.description ?? '',
    safeMeetupZoneId: row.safeMeetupZoneId ?? 'zone-usu-desk',
    status,
    imageUrl: row.image_data || row.imageUrl || 'https://via.placeholder.com/120',
    sellerId: sellerEmail || row.sellerId || 'csulb-seller',
    sellerEmail,
    sellerName:
      row.sellerName || (sellerEmail ? String(sellerEmail).split('@')[0] : 'Seller'),
  };
}

const STATUS_BADGE_STYLES: Record<ListingStatus, React.CSSProperties> = {
  ACTIVE: { background: '#DCFCE7', color: '#166534' },
  PENDING: { background: '#FEF3C7', color: '#92400E' },
  SOLD: { background: '#FEE2E2', color: '#991B1B' },
};

export const CommunityHub: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'marketplace' | 'events' | 'clubs' | 'study-groups'>('marketplace');
  const [marketplaceView, setMarketplaceView] = useState<'browse' | 'create' | 'chat'>('browse');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ListingStatus>('ALL');
  const [listings, setListings] = useState<HubListing[]>(() => loadInitialHubListings());
  const [events, setEvents] = useState<HubEvent[]>(DEFAULT_EVENTS);
  const [clubs, setClubs] = useState<HubClub[]>(DEFAULT_CLUBS);
  const [activeListing, setActiveListing] = useState<HubListing | null>(null);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<ListingStatus>('ACTIVE');

  // Gamification & Rewards State (aligned with Prisma User defaults: points = 340, badges = ["New Student", "Campus Helper"])
  const [userPoints, setUserPoints] = useState<number>(340);
  const [badges, setBadges] = useState<string[]>(['New Student', 'Campus Helper']);
  const [currentUserEmail, setCurrentUserEmail] = useState<string>(() => {
    const session = getActiveMarketplaceSession();
    return (session?.email || 'nadhirah.michael-ho01@student.csulb.edu').trim();
  });

  const saveHubListings = useCallback((nextRows: HubListing[]) => {
    const merged = applyPersistedStatuses(nextRows);
    setListings(merged);
    try {
      localStorage.setItem(HUB_LISTINGS_STORAGE_KEY, JSON.stringify(merged));
    } catch {}
  }, []);

  const fetchMarketplaceListings = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/marketplace/listings');
      if (!res.ok) return;
      const data = await res.json();
      const rows = Array.isArray(data) ? data : Array.isArray(data.listings) ? data.listings : [];
      if (rows.length > 0) {
        saveHubListings(rows.map(mapApiListingToHub));
      }
    } catch (err) {
      console.error('Failed to fetch marketplace listings:', err);
    }
  }, [saveHubListings]);

  const fetchCampusEvents = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/events');
      if (!res.ok) return;
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        setEvents(
          rows.map((ev: any) => ({
            id: String(ev.id),
            eventName: ev.eventName || ev.title || 'Campus Event',
            eventDate: ev.date || (ev.eventDate ? new Date(ev.eventDate).toLocaleString('en-US') : 'TBD'),
            location: ev.location || 'CSULB Campus',
            orgName: ev.organization || ev.orgName || 'CSULB Student Org',
            attendees: Array.isArray(ev.attendees) ? ev.attendees : [],
          }))
        );
      }
    } catch (err) {
      console.error('Failed to fetch campus events:', err);
    }
  }, []);

  const fetchClubs = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/clubs');
      if (!res.ok) return;
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const me = currentUserEmail.trim().toLowerCase();
        setClubs(
          rows.map((c: any) => ({
            id: String(c.id),
            orgName: c.orgName || c.name || 'Student Club',
            category: c.category || 'General',
            meeting: c.meetingTime || 'Weekly Campus Meetup',
            discordLink: c.discordLink || c.discordUrl || 'https://discord.gg/csulb',
            isMember: Array.isArray(c.members)
              ? c.members.some((m: any) => String(m.userId || '').toLowerCase() === me)
              : false,
          }))
        );
      }
    } catch (err) {
      console.error('Failed to fetch clubs:', err);
    }
  }, [currentUserEmail]);

  useEffect(() => {
    void fetchMarketplaceListings();
    void fetchCampusEvents();
    void fetchClubs();
  }, [fetchMarketplaceListings, fetchCampusEvents, fetchClubs]);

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

  const fetchRewards = async (email: string) => {
    try {
      const res = await fetch(`/api/rewards/${encodeURIComponent(email)}`);
      if (res.ok) {
        const data = await res.json();
        setUserPoints(typeof data.points === 'number' ? data.points : 340);
        if (Array.isArray(data.badges)) setBadges(data.badges);
      }
    } catch (err) {
      console.error('Failed to fetch rewards profile:', err);
    }
  };

  useEffect(() => {
    fetchRewards(currentUserEmail);
  }, [currentUserEmail]);

  const handlePostSuccess = (newListing: Listing) => {
    const status = normalizeListingStatus(newListing.status ?? 'ACTIVE');
    persistListingStatus(newListing.id, status);
    const ownedListing: HubListing = {
      ...newListing,
      status,
      sellerId: newListing.sellerId || currentUserEmail,
      sellerEmail: currentUserEmail,
    };
    saveHubListings([ownedListing, ...listings]);
    setMarketplaceView('browse');
    setUserPoints((prev) => prev + 20);
    void fetchMarketplaceListings();
  };

  const handleOpenChat = (listing: HubListing) => {
    setActiveListing(listing);
    setMarketplaceView('chat');
  };

  const isSellerOfListing = (item: HubListing) => {
    const me = currentUserEmail.trim().toLowerCase();
    const sellerId = String(item.sellerId || '').trim().toLowerCase();
    const sellerEmail = String(item.sellerEmail || '').trim().toLowerCase();
    return Boolean(me) && (sellerId === me || sellerEmail === me);
  };

  const startEditListing = (e: React.MouseEvent, item: HubListing) => {
    e.stopPropagation();
    setEditingListingId(item.id);
    setEditTitle(item.title);
    setEditPrice(String(item.price));
    setEditDescription(item.description || '');
    setEditStatus(normalizeListingStatus(item.status));
  };

  const handleStatusChange = async (e: React.ChangeEvent<HTMLSelectElement>, listingId: string) => {
    e.stopPropagation();
    const nextStatus = normalizeListingStatus(e.target.value);
    persistListingStatus(listingId, nextStatus);
    saveHubListings(
      listings.map((row) => (row.id === listingId ? { ...row, status: nextStatus } : row))
    );

    try {
      const res = await fetch(`/api/v1/marketplace/listings/${listingId}`, {
        method: 'PUT',
        headers: buildMarketplaceHeaders(true),
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        const data = await res.json();
        const confirmedStatus = normalizeListingStatus(data.listing?.status ?? nextStatus);
        persistListingStatus(listingId, confirmedStatus);
        saveHubListings(
          listings.map((row) =>
            row.id === listingId ? { ...row, status: confirmedStatus } : row
          )
        );
      }
    } catch {}
  };

  const handleSaveEditListing = async (e: React.MouseEvent, listingId: string) => {
    e.stopPropagation();
    const numericPrice = Number(editPrice);
    if (!editTitle.trim() || Number.isNaN(numericPrice) || numericPrice < 0) {
      alert('Please enter a valid title and a price of $0 or higher.');
      return;
    }

    const normalizedNextStatus = normalizeListingStatus(editStatus);
    persistListingStatus(listingId, normalizedNextStatus);

    try {
      const res = await fetch(`/api/v1/marketplace/listings/${listingId}`, {
        method: 'PUT',
        headers: buildMarketplaceHeaders(true),
        body: JSON.stringify({
          title: editTitle.trim(),
          price: numericPrice,
          description: editDescription,
          status: normalizedNextStatus,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const confirmedStatus = normalizeListingStatus(data.listing?.status ?? normalizedNextStatus);
        persistListingStatus(listingId, confirmedStatus);
        saveHubListings(
          listings.map((row) =>
            row.id === listingId
              ? {
                  ...row,
                  title: data.listing?.title ?? editTitle.trim(),
                  price: data.listing?.price ?? numericPrice,
                  description: data.listing?.description ?? editDescription,
                  status: confirmedStatus,
                }
              : row
          )
        );
        setEditingListingId(null);
        return;
      }
    } catch {}

    saveHubListings(
      listings.map((row) =>
        row.id === listingId
          ? {
              ...row,
              title: editTitle.trim(),
              price: numericPrice,
              description: editDescription,
              status: normalizedNextStatus,
            }
          : row
      )
    );
    setEditingListingId(null);
  };

  const handleDeleteListing = async (e: React.MouseEvent, listingId: string) => {
    e.stopPropagation();
    if (!window.confirm('Delete this listing?')) return;

    try {
      await fetch(`/api/v1/marketplace/listings/${listingId}`, {
        method: 'DELETE',
        headers: buildMarketplaceHeaders(false),
      });
    } catch {}

    saveHubListings(listings.filter((row) => row.id !== listingId));
  };

  const handleRsvp = async (eventId: string, eventName: string, eventDate: string) => {
    const userEmail = prompt(`Enter your email address to receive the RSVP confirmation for "${eventName}":`, currentUserEmail);

    if (!userEmail || !userEmail.includes('@')) {
      alert('Please enter a valid email address to complete your RSVP.');
      return;
    }

    setCurrentUserEmail(userEmail);

    try {
      const res = await fetch(`/api/events/${eventId}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId,
          userId: userEmail,
          email: userEmail,
          status: 'Attending',
          eventName,
          eventDate,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        alert(`Success! RSVP confirmed for ${eventName}. A confirmation email has been sent to ${userEmail} (+${data.pointsAwarded || 10} Perk Points)! 🎉`);
        fetchRewards(userEmail);
        void fetchCampusEvents();
      } else {
        alert(data.error || 'You have already RSVPed for this event with this email.');
      }
    } catch (err) {
      console.error('RSVP Network Error:', err);
      alert('Failed to connect to the campus event server.');
    }
  };

  const handleExitEvent = async (eventId: string, eventName: string) => {
    try {
      const res = await fetch(`/api/v1/events/${encodeURIComponent(eventId)}/exit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: currentUserEmail,
          userId: currentUserEmail,
        }),
      });

      if (res.ok) {
        alert(`You have exited "${eventName}".`);
        void fetchCampusEvents();
        return;
      }
    } catch (err) {
      console.error('Exit Event Error:', err);
    }

    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              attendees: (ev.attendees || []).filter(
                (a) => a.toLowerCase() !== currentUserEmail.toLowerCase()
              ),
            }
          : ev
      )
    );
    alert(`Exited "${eventName}".`);
  };

  const handleDeleteEvent = async (eventId: string, eventName: string) => {
    if (!window.confirm(`Delete campus event "${eventName}"?`)) return;

    try {
      const res = await fetch(`/api/v1/events/${encodeURIComponent(eventId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
        return;
      }
    } catch (err) {
      console.error('Delete Event Error:', err);
    }

    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
  };

  const handleExitClub = async (clubId: string, clubName: string) => {
    try {
      const res = await fetch(`/api/v1/clubs/${encodeURIComponent(clubId)}/exit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: currentUserEmail,
          userId: currentUserEmail,
        }),
      });

      if (res.ok) {
        alert(`You have exited "${clubName}".`);
        void fetchClubs();
        return;
      }
    } catch (err) {
      console.error('Exit Club Error:', err);
    }

    setClubs((prev) =>
      prev.map((c) => (c.id === clubId ? { ...c, isMember: false } : c))
    );
    alert(`Exited "${clubName}".`);
  };

  const handleDeleteClub = async (clubId: string, clubName: string) => {
    if (!window.confirm(`Delete club "${clubName}"?`)) return;

    try {
      const res = await fetch(`/api/v1/clubs/${encodeURIComponent(clubId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setClubs((prev) => prev.filter((c) => c.id !== clubId));
        return;
      }
    } catch (err) {
      console.error('Delete Club Error:', err);
    }

    setClubs((prev) => prev.filter((c) => c.id !== clubId));
  };

  const filteredListings =
    statusFilter === 'ALL'
      ? listings
      : listings.filter((item) => normalizeListingStatus(item.status) === statusFilter);

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', background: '#F4F5F7', minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {/* Top Header */}
      <div style={{ background: '#FFC72C', padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid #E5E7EB' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#002B49', border: '2px solid #FFF' }} />
          <span style={{ fontWeight: '900', color: '#002B49', fontSize: '18px' }}>Campus Resource Finder</span>
        </div>
        {activeTab === 'marketplace' && marketplaceView === 'browse' && (
          <button
            onClick={() => setMarketplaceView('create')}
            style={{ padding: '10px 20px', borderRadius: '2rem', background: '#000', color: '#FFF', border: 'none', fontWeight: 'bold', fontSize: '14px', cursor: 'pointer' }}
          >
            + Create New Listing
          </button>
        )}
      </div>

      {/* Rewards Bar */}
      <div style={{ background: '#FAF9F5', padding: '12px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: '13px', fontWeight: '800', color: '#D97706' }}>Rewards Balance: {userPoints} PTS</div>
        <div style={{ display: 'flex', gap: '6px' }}>
          {badges.map((b, i) => (
            <span key={i} style={{ background: '#002B49', color: '#FFC72C', borderRadius: '1rem', padding: '4px 10px', fontSize: '11px', fontWeight: '800' }}>
              {b}
            </span>
          ))}
        </div>
      </div>

      {/* Tabs Switcher */}
      <div style={{ display: 'flex', gap: '10px', padding: '16px 24px', background: '#FFF', borderBottom: '1px solid #E5E7EB', flexWrap: 'wrap' }}>
        {[
          { id: 'marketplace', label: '🛍️ Marketplace' },
          { id: 'events', label: '🎉 Events' },
          { id: 'clubs', label: '🤝 Clubs' },
          { id: 'study-groups', label: '📚 Study Groups' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as 'marketplace' | 'events' | 'clubs' | 'study-groups');
              if (tab.id === 'marketplace') {
                setMarketplaceView('browse');
                void fetchMarketplaceListings();
                setListings((prev) => applyPersistedStatuses(prev));
              } else if (tab.id === 'events') {
                void fetchCampusEvents();
              } else if (tab.id === 'clubs') {
                void fetchClubs();
              }
            }}
            style={{
              padding: '10px 20px',
              borderRadius: '2rem',
              border: activeTab === tab.id ? 'none' : '1.5px solid #E5E7EB',
              background: activeTab === tab.id ? '#002B49' : '#FFFFFF',
              color: activeTab === tab.id ? '#FFC72C' : '#374151',
              fontWeight: '900',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Body Routing */}
      <div style={{ flex: 1, padding: '24px' }}>
        {activeTab === 'marketplace' && (
          <>
            {marketplaceView === 'create' && (
              <div style={{ maxWidth: '600px', margin: '0 auto' }}>
                <CreateListingForm
                  currentUserId={currentUserEmail}
                  currentUserName={currentUserEmail.split('@')[0]}
                  onBack={() => setMarketplaceView('browse')}
                  onPostSuccess={handlePostSuccess}
                />
              </div>
            )}

            {marketplaceView === 'chat' && activeListing && (
              <div style={{ maxWidth: '600px', margin: '0 auto' }}>
                <SellerChatModal
                  listing={activeListing}
                  currentUserEmail={currentUserEmail}
                  onBack={() => setMarketplaceView('browse')}
                />
              </div>
            )}

            {marketplaceView === 'browse' && (
              <>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap' }}>
                  {(['ALL', 'ACTIVE', 'PENDING', 'SOLD'] as const).map((statusOption) => (
                    <button
                      key={statusOption}
                      type="button"
                      onClick={() => setStatusFilter(statusOption)}
                      style={{
                        padding: '7px 14px',
                        borderRadius: '999px',
                        border: statusFilter === statusOption ? 'none' : '1px solid #D1D5DB',
                        background: statusFilter === statusOption ? '#002B49' : '#FFFFFF',
                        color: statusFilter === statusOption ? '#FFC72C' : '#374151',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {statusOption === 'ALL' ? 'All' : statusOption.charAt(0) + statusOption.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px' }}>
                  {filteredListings.map((item) => {
                    const isOwner = isSellerOfListing(item);
                    const isEditing = editingListingId === item.id;
                    const itemStatus = normalizeListingStatus(item.status);

                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (!isEditing) handleOpenChat(item);
                        }}
                        style={{ background: '#FFF', borderRadius: '16px', padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', cursor: isEditing ? 'default' : 'pointer', boxShadow: '0 4px 12px rgba(0,0,0,0.05)', border: '1px solid #E5E7EB' }}
                      >
                        <div>
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            style={{ width: '100%', height: '160px', objectFit: 'cover', borderRadius: '12px', marginBottom: '12px' }}
                          />
                          {isEditing ? (
                            <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px' }}>
                              <input
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                placeholder="Title"
                                style={{ padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '14px' }}
                              />
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={editPrice}
                                onChange={(e) => setEditPrice(e.target.value)}
                                placeholder="Price"
                                style={{ padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '14px' }}
                              />
                              <select
                                value={editStatus}
                                onChange={(e) => setEditStatus(normalizeListingStatus(e.target.value))}
                                style={{ padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px', fontWeight: 700 }}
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
                                style={{ padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
                              />
                            </div>
                          ) : (
                            <>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '8px' }}>
                                <div style={{ fontSize: '15px', color: '#2D3748', fontWeight: '700', minHeight: '44px' }}>
                                  {item.title}
                                </div>
                                <span
                                  style={{
                                    ...STATUS_BADGE_STYLES[itemStatus],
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
                              <div style={{ fontWeight: '900', fontSize: '16px', color: '#000' }}>
                                {item.price === 0 ? 'FREE' : `$${item.price}`}
                              </div>
                            </>
                          )}
                        </div>

                        {isOwner && (
                          <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
                            {!isEditing && (
                              <select
                                value={itemStatus}
                                onChange={(e) => handleStatusChange(e, item.id)}
                                aria-label="Listing availability status"
                                style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '12px', fontWeight: 800, background: '#F9FAFB', color: '#111827' }}
                              >
                                <option value="ACTIVE">Active</option>
                                <option value="PENDING">Pending</option>
                                <option value="SOLD">Sold</option>
                              </select>
                            )}
                            <div style={{ display: 'flex', gap: '8px' }}>
                              {isEditing ? (
                                <>
                                  <button
                                    onClick={(e) => handleSaveEditListing(e, item.id)}
                                    style={{ flex: 1, background: '#059669', color: '#FFF', border: 'none', borderRadius: '8px', padding: '8px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}
                                  >
                                    Save
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingListingId(null);
                                    }}
                                    style={{ flex: 1, background: '#E5E7EB', color: '#374151', border: 'none', borderRadius: '8px', padding: '8px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={(e) => startEditListing(e, item)}
                                    style={{ flex: 1, background: '#FFC72C', color: '#002B49', border: 'none', borderRadius: '8px', padding: '8px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={(e) => handleDeleteListing(e, item.id)}
                                    style={{ flex: 1, background: '#DC2626', color: '#FFF', border: 'none', borderRadius: '8px', padding: '8px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        {activeTab === 'events' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '800px', margin: '0 auto' }}>
            {events.map((ev) => (
              <div
                key={ev.id}
                style={{
                  background: '#FFFFFF',
                  borderRadius: '1.25rem',
                  padding: '20px',
                  border: '1.5px solid #E5E7EB',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: '900', color: '#002B49' }}>{ev.eventName}</h3>
                  <p style={{ margin: 0, fontSize: '14px', color: '#4B5563' }}>
                    {ev.eventDate} at {ev.location} • Hosted by {ev.orgName}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => handleRsvp(ev.id, ev.eventName, ev.eventDate)}
                    style={{ background: '#002B49', color: '#FFC72C', border: 'none', borderRadius: '0.75rem', padding: '10px 16px', fontWeight: '900', cursor: 'pointer', fontSize: '13px' }}
                  >
                    RSVP Now
                  </button>
                  <button
                    onClick={() => handleExitEvent(ev.id, ev.eventName)}
                    style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #F59E0B', borderRadius: '0.75rem', padding: '10px 16px', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
                  >
                    Exit
                  </button>
                  <button
                    onClick={() => handleDeleteEvent(ev.id, ev.eventName)}
                    style={{ background: '#DC2626', color: '#FFFFFF', border: 'none', borderRadius: '0.75rem', padding: '10px 16px', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'clubs' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '20px' }}>
            {clubs.map((club) => (
              <div
                key={club.id}
                style={{
                  background: '#FFFFFF',
                  borderRadius: '1.25rem',
                  padding: '24px',
                  border: '1.5px solid #E5E7EB',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '16px',
                }}
              >
                <div>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '900', color: '#002B49' }}>{club.orgName}</h3>
                  <p style={{ margin: '0 0 8px 0', fontSize: '12px', fontWeight: '800', color: '#6B7280' }}>{club.category}</p>
                  <p style={{ margin: 0, fontSize: '14px', color: '#4B5563' }}>🕒 {club.meeting}</p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <a
                    href={club.discordLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-block', background: '#5865F2', color: '#FFFFFF', padding: '10px 14px', borderRadius: '0.75rem', fontSize: '13px', fontWeight: '800', textDecoration: 'none' }}
                  >
                    Join Discord Server ↗
                  </a>
                  <button
                    onClick={() => handleExitClub(club.id, club.orgName)}
                    style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #F59E0B', borderRadius: '0.75rem', padding: '10px 14px', fontSize: '13px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    Exit
                  </button>
                  <button
                    onClick={() => handleDeleteClub(club.id, club.orgName)}
                    style={{ background: '#DC2626', color: '#FFFFFF', border: 'none', borderRadius: '0.75rem', padding: '10px 14px', fontSize: '13px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'study-groups' && (
          <StudyGroupsView
            currentUserEmail={currentUserEmail}
            onJoinedOrCreated={() => void fetchRewards(currentUserEmail)}
          />
        )}
      </div>
    </div>
  );
};