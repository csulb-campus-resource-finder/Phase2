import { Router, Request, Response } from 'express';
import { prisma } from '../utils/db';

const router = Router();

// Mounted at app.use('/api/v1', marketplaceRouter) -> POST /api/v1/marketplace/listings
router.post('/marketplace/listings', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      sellerId,
      seller_email,
      title,
      description = '',
      price = 0,
      category = 'other',
      imageUrl,
      safeMeetupZoneId,
    } = req.body;

    const resolvedSellerId = String(sellerId || seller_email || '').trim();
    const numericPrice = Number(price);

    if (!resolvedSellerId || !title || Number.isNaN(numericPrice) || numericPrice < 0) {
      res.status(400).json({
        success: false,
        error: 'Valid sellerId/seller_email, title, and non-negative price are required.',
      });
      return;
    }

    const createdItem = await prisma.marketplaceItem.create({
      data: {
        sellerId: resolvedSellerId,
        title: String(title).trim(),
        description: String(description),
        price: numericPrice,
        category: String(category),
        imageUrl: imageUrl ? String(imageUrl) : '',
        safeMeetupZoneId: safeMeetupZoneId ? String(safeMeetupZoneId) : '',
      },
    });

    res.status(201).json({
      success: true,
      id: createdItem.id,
      data: createdItem,
      listing: createdItem,
    });
  } catch (error) {
    console.error('Error creating MarketplaceItem:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message || 'Failed to create marketplace listing.',
    });
  }
});

export default router;