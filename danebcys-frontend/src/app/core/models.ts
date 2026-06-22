export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  premiumLevel?: string | null;
  phone?: string | null;
  country?: string | null;
}

export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface PowChallenge {
  challenge: string;
  difficulty: number;
  signature: string;
  expiresAt: string;
}

export interface CatalogCategoryNode {
  id: string;
  name: string;
  children?: Array<{
    id: string;
    name: string;
    parentId?: string | null;
  }>;
}

export interface ProductCard {
  productId: string;
  title: string;
  description: string;
  price: number;
  basePrice?: number;
  stock: number;
  city: string;
  country: string;
  categoryId: string;
  categoryName: string;
  images: string[];
  viewsCount: number;
  reviewsCount?: number;
  isFlashSale?: boolean;
  flashSaleDiscountPercent?: number | null;
  flashSalePrice?: number | null;
  flashSaleStartedAt?: string | null;
  quantitySold?: number;
  sellerId?: string;
  sellerName?: string;
  tags?: string[];
}

export interface ProductSuggestion {
  title: string;
  productId: string;
  category?: string;
  price?: number;
}

export interface SearchResponse {
  results: ProductCard[];
}
