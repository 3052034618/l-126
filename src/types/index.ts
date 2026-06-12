export interface DataProductProfile {
  dataScale: number;
  updateFrequency: 'realTime' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'oneTime';
  coverageRegion: 'local' | 'city' | 'provincial' | 'national' | 'regional' | 'global';
  usageRestriction: 'unlimited' | 'internalUse' | 'nonCommercial' | 'researchOnly' | 'singleProject';
  qualityScore: number;
  authorizationPeriod: number;
  dataCategory?: string;
  dataFormat?: string;
}

export interface CostInput {
  collectionCost: number;
  processingCost: number;
  maintenanceCost: number;
  storageCost?: number;
  otherCosts?: number;
  annualDepreciationRate?: number;
}

export interface MarketComparison {
  similarProductPrices: SimilarProduct[];
  marketAvgPrice?: number;
  marketMedianPrice?: number;
  marketPriceRange?: PriceRange;
}

export interface SimilarProduct {
  id?: string;
  name?: string;
  price: number;
  similarityScore: number;
  dataScale?: number;
  qualityScore?: number;
}

export interface PriceRange {
  min: number;
  max: number;
  avg: number;
  median: number;
}

export interface AuthorizationTypePrice {
  type: 'oneTime' | 'annual' | 'monthly' | 'perpetual' | 'enterprise';
  price: number;
  discount?: number;
  description: string;
}

export interface PricingFactor {
  name: string;
  key: string;
  impact: number;
  weight: number;
  description: string;
  direction: 'positive' | 'negative';
}

export interface MissingSensitiveItem {
  key: string;
  name: string;
  severity: 'high' | 'medium' | 'low';
  suggestion: string;
}

export interface PricingResult {
  suggestedPriceRange: PriceRange;
  recommendedPrice: number;
  pricingFactors: PricingFactor[];
  discountBoundaries: DiscountBoundary[];
  minimumDealReminder: MinimumDealReminder;
  authorizationPrices: AuthorizationTypePrice[];
  pricingDescription: string;
  missingSensitiveItems: MissingSensitiveItem[];
  productProfileScore: number;
  costAnalysis: CostAnalysisResult;
  marketAnalysis: MarketAnalysisResult;
}

export interface DiscountBoundary {
  level: 'standard' | 'volume' | 'strategic' | 'floor';
  discountRate: number;
  finalPrice: number;
  conditions: string[];
}

export interface MinimumDealReminder {
  minimumPrice: number;
  costCoverageRatio: number;
  riskLevel: 'low' | 'medium' | 'high';
  warningMessage: string;
}

export interface CostAnalysisResult {
  totalInitialCost: number;
  totalAnnualCost: number;
  unitCost: number;
  costRecoveryPeriod: number;
  profitMargin: number;
  costBreakdown: {
    collection: number;
    processing: number;
    maintenance: number;
    storage: number;
    other: number;
  };
}

export interface MarketAnalysisResult {
  competitorCount: number;
  marketPosition: 'premium' | 'midRange' | 'budget';
  priceCompetitiveness: number;
  avgSimilarityScore: number;
  topComparables: SimilarProduct[];
}

export interface ProductProfileResult {
  profileScore: number;
  level: 'basic' | 'standard' | 'premium' | 'luxury';
  dimensionScores: {
    dataScale: number;
    updateFrequency: number;
    coverageRegion: number;
    usageRestriction: number;
    qualityScore: number;
  };
  valueIndicators: string[];
}

export interface GenerateDescriptionOptions {
  format?: 'html' | 'markdown' | 'text';
  includeDetails?: boolean;
  language?: 'zh-CN' | 'en-US';
}

export interface PricingAssistantConfig {
  defaultCurrency?: string;
  defaultProfitMargin?: number;
  minDiscountRate?: number;
  maxDiscountRate?: number;
}
