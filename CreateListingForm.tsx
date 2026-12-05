import React, { useEffect, useState } from 'react';
import {
  DEFAULT_SAFE_MEETUP_ZONES,
  Listing,
  SafeMeetupZone,
  normalizeListingStatus,
  persistListingStatus,
} from './marketplace/marketplaceService.js';
import { fetchSafeMeetupZones } from './services/api.js';
import { getActiveMarketplaceSession, buildMarketplaceHeaders } from './utils/marketplaceAuth.js';

interface CreateListingFormProps {
  onBack: () => void;
  onPostSuccess: (newListing: Listing) => void;
  currentUserId?: string;
  currentUserName?: string;
}

export const CreateListingForm: React.FC<CreateListingFormProps> = ({
  onBack,
  onPostSuccess,
  currentUserId = 'current_user',
  currentUserName = 'You',
}) => {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState('');
  const [category, setCategory] = useState('textbooks');
  const [safeMeetupZones, setSafeMeetupZones] = useState<SafeMeetupZone[]>(DEFAULT_SAFE_MEETUP_ZONES);
  const [safeMeetupZoneId, setSafeMeetupZoneId] = useState<string>(DEFAULT_SAFE_MEETUP_ZONES[0].id);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      .catch(() => {
        // Keep DEFAULT_SAFE_MEETUP_ZONES fallback
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !price || !condition || !safeMeetupZoneId) {
      alert('Please fill out all required fields.');
      return;
    }

    const priceNum = price.toLowerCase() === 'free' || price === '0' ? 0 : parseFloat(price);
    const validPrice = isNaN(priceNum) ? 0 : priceNum;
    if (validPrice < 0) {
      alert('Please enter a price of $0 or higher.');
      return;
    }

    const session = getActiveMarketplaceSession();
    const sellerEmail = (session?.email || currentUserId || '').trim();
    const selectedZone = safeMeetupZones.find((z) => z.id === safeMeetupZoneId);
    const defaultImage = 'https://via.placeholder.com/150';

    const payload = {
      title: title.trim(),
      price: validPrice,
      condition: condition.trim(),
      category,
      description: description.trim(),
      status: 'ACTIVE' as const,
      imageUrl: defaultImage,
      image_data: defaultImage,
      sellerId: sellerEmail || currentUserId,
      seller_email: sellerEmail,
      sellerName: currentUserName,
      safeMeetupZoneId,
      safeMeetupZone: selectedZone?.zoneName,
    };

    setIsSubmitting(true);

    try {
      const res = await fetch('/api/v1/marketplace/listings', {
        method: 'POST',
        headers: buildMarketplaceHeaders(true),
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        const rawItem = data.listing ?? data;
        const createdItem: Listing = {
          ...payload,
          ...rawItem,
          id: String(rawItem.id ?? Date.now()),
          price: Number(rawItem.price ?? validPrice),
          category: rawItem.category ?? category,
          safeMeetupZoneId: rawItem.safeMeetupZoneId ?? safeMeetupZoneId,
          safeMeetupZone: rawItem.safeMeetupZone ?? selectedZone?.zoneName,
          imageUrl: rawItem.image_data || rawItem.imageUrl || defaultImage,
          status: normalizeListingStatus(rawItem.status ?? 'ACTIVE') ?? 'ACTIVE',
        };
        persistListingStatus(createdItem.id, createdItem.status ?? 'ACTIVE');
        alert('Item successfully listed as ACTIVE! (+20 Perk Points) 🎉');
        onPostSuccess(createdItem);
      } else {
        alert(data.error || `Could not save listing to database (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Failed to connect to marketplace service:', err);
      alert('Network error saving listing to backend.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ background: '#FFFFFF', borderRadius: '1.25rem', padding: '24px', border: '1.5px solid #E5E7EB', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
      <button
        onClick={onBack}
        style={{ border: 'none', background: 'transparent', fontSize: '15px', fontWeight: 'bold', color: '#002B49', cursor: 'pointer', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}
      >
        ← Back to Marketplace
      </button>

      <h2 style={{ margin: '0 0 20px 0', color: '#002B49', fontWeight: '900', fontSize: '20px' }}>Create New Listing</h2>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#4A5568' }}>Item name*</label>
          <input
            type="text"
            placeholder="e.g. TI-84 Plus CE Calculator"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={inputStyle}
            required
          />
        </div>

        <div>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#4A5568' }}>Category*</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} style={inputStyle} required>
            <option value="textbooks">Textbooks</option>
            <option value="electronics">Electronics</option>
            <option value="furniture">Furniture</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#4A5568' }}>Safe Meetup Zone*</label>
          <select
            value={safeMeetupZoneId}
            onChange={(e) => setSafeMeetupZoneId(e.target.value)}
            style={inputStyle}
            required
          >
            {safeMeetupZones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.zoneName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#4A5568' }}>Photos*</label>
          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            {[1, 2, 3].map((idx) => (
              <div key={idx} style={{ width: '80px', height: '80px', border: '1px dashed #CBD5E0', borderRadius: '12px', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', color: '#A0AEC0', cursor: 'pointer' }}>
                +
              </div>
            ))}
          </div>
        </div>

        <div>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#4A5568' }}>Price*</label>
          <input
            type="text"
            placeholder="e.g. 20 or FREE"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            style={inputStyle}
            required
          />
        </div>

        <div>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#4A5568' }}>Condition*</label>
          <input
            type="text"
            placeholder="e.g. Used - Good, Like New"
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            style={inputStyle}
            required
          />
        </div>

        <div>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#4A5568' }}>Description (optional)</label>
          <textarea
            rows={4}
            placeholder="Add any specific pickup details or additional information..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{ ...inputStyle, resize: 'none' }}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          style={{
            background: '#FFC72C',
            color: '#002B49',
            border: 'none',
            borderRadius: '12px',
            padding: '14px',
            fontWeight: '900',
            fontSize: '16px',
            cursor: isSubmitting ? 'not-allowed' : 'pointer',
            marginTop: '10px',
            opacity: isSubmitting ? 0.7 : 1,
          }}
        >
          {isSubmitting ? 'Posting...' : 'Post Item (+20 PTS)'}
        </button>
      </form>
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '12px',
  borderRadius: '10px',
  border: '1px solid #E2E8F0',
  background: '#FFF',
  fontSize: '14px',
  marginTop: '4px',
  boxSizing: 'border-box',
};