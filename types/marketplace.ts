export type ListingStatus = 'ACTIVE' | 'PENDING' | 'SOLD';
export type ListingType = 'FOR_SALE' | 'FREE';

export interface MarketplaceListing {
  id: string | number;
  sellerId?: string;
  seller_email?: string;
  sellerName?: string;
  title: string;
  description: string;
  price: number;
  type?: ListingType;
  category?: string;
  status?: ListingStatus;
  imageUrl?: string | null;
  image_data?: string | null;
  safeMeetupZoneId?: string | null;
  createdAt?: string | Date;
  created_at?: string | Date;
  updatedAt?: string | Date;
}

export interface MarketplaceChat {
  id: string | number;
  listingId?: string | number;
  listing_id?: string | number;
  buyerId?: string;
  buyer_email?: string;
  sellerId?: string;
  seller_email?: string;
  createdAt?: string | Date;
  created_at?: string | Date;
}

export interface MarketplaceMessage {
  id: string | number;
  chatId?: string | number;
  chat_id?: string | number;
  listingId?: string | number;
  senderId?: string;
  sender_email?: string;
  receiverId?: string;
  receiver_email?: string;
  content?: string;
  message_text?: string;
  text?: string;
  createdAt?: string | Date;
  sent_at?: string | Date;
}

export interface MarketplaceChatMessage extends MarketplaceMessage {
  role?: string;
  room?: string;
}

export interface CreateMarketplaceListingDTO {
  title: string;
  description?: string;
  price: number;
  type?: ListingType;
  category?: string;
  imageUrl?: string | null;
  image_data?: string | null;
  safeMeetupZoneId?: string | null;
  sellerId?: string;
  seller_email?: string;
}