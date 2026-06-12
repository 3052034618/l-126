import type {
  DataProductProfile,
  CostInput,
  MarketComparison,
  PricingResult,
  ProductProfileResult,
  CostAnalysisResult,
  MarketAnalysisResult,
  GenerateDescriptionOptions,
  PricingAssistantConfig,
  PriceRange,
  PricingFactor,
  DiscountBoundary,
  MinimumDealReminder,
  AuthorizationTypePrice,
  MissingSensitiveItem,
} from './types';

import { analyzeProductProfile } from './modules/productProfile';
import { analyzeCosts, getCostFactors, calculateMinimumPrice as calcMinPrice } from './modules/costAnalysis';
import { analyzeMarket } from './modules/marketComparison';
import {
  calculatePriceRange,
  calculatePricingFactors,
  calculateDiscountBoundaries,
  calculateMinimumDealReminder,
  calculateAuthorizationPrices,
} from './modules/priceCalculator';
import {
  generatePricingDescription,
  detectMissingSensitiveItems,
} from './modules/descriptionGenerator';

const DEFAULT_CONFIG: Required<PricingAssistantConfig> = {
  defaultCurrency: 'CNY',
  defaultProfitMargin: 0.3,
  minDiscountRate: 0.3,
  maxDiscountRate: 0,
};

const DEFAULT_PROFILE: DataProductProfile = {
  dataScale: 1000,
  updateFrequency: 'monthly',
  coverageRegion: 'local',
  usageRestriction: 'unlimited',
  qualityScore: 50,
  authorizationPeriod: 365,
};

const DEFAULT_COST: CostInput = {
  collectionCost: 0,
  processingCost: 0,
  maintenanceCost: 0,
  storageCost: 0,
  otherCosts: 0,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class DataPricingAssistant {
  private config: Required<PricingAssistantConfig>;
  private profile?: DataProductProfile;
  private costInput?: CostInput;
  private marketComparison?: MarketComparison;

  constructor(config?: PricingAssistantConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  setProfile(profile: DataProductProfile): this {
    this.profile = profile;
    return this;
  }

  setCostInput(costInput: CostInput): this {
    this.costInput = costInput;
    return this;
  }

  setMarketComparison(marketComparison: MarketComparison): this {
    this.marketComparison = marketComparison;
    return this;
  }

  private getSafeProfile(): DataProductProfile {
    return { ...DEFAULT_PROFILE, ...(this.profile || {}) };
  }

  private getSafeCost(): CostInput {
    return { ...DEFAULT_COST, ...(this.costInput || {}) };
  }

  private getSafeMarket(): MarketComparison {
    return this.marketComparison || { similarProductPrices: [] };
  }

  analyzeProfile(): ProductProfileResult {
    return analyzeProductProfile(this.getSafeProfile());
  }

  analyzeCost(): CostAnalysisResult {
    const dataScale = this.getSafeProfile().dataScale || 1;
    return analyzeCosts(this.getSafeCost(), dataScale);
  }

  analyzeMarket(): MarketAnalysisResult {
    const profileResult = this.analyzeProfile();
    return analyzeMarket(this.getSafeMarket(), profileResult.profileScore);
  }

  calculatePrice(): PriceRange {
    const profileResult = this.analyzeProfile();
    const costAnalysis = this.analyzeCost();
    const marketComparison = this.getSafeMarket();
    const marketAnalysis = analyzeMarket(marketComparison, profileResult.profileScore);
    return calculatePriceRange(profileResult, costAnalysis, marketComparison, marketAnalysis);
  }

  getPricingFactors(): PricingFactor[] {
    const profile = this.getSafeProfile();
    const profileResult = this.analyzeProfile();
    const costAnalysis = this.analyzeCost();
    const marketAnalysis = this.analyzeMarket();
    return calculatePricingFactors(profile, profileResult, costAnalysis, marketAnalysis);
  }

  getDiscountBoundaries(): DiscountBoundary[] {
    const priceRange = this.calculatePrice();
    const costAnalysis = this.analyzeCost();
    const recommended = clamp(priceRange.avg, priceRange.min, priceRange.max);
    const minimumPrice = calcMinPrice(costAnalysis);
    return calculateDiscountBoundaries(recommended, minimumPrice);
  }

  getMinimumDealReminder(): MinimumDealReminder {
    const priceRange = this.calculatePrice();
    const costAnalysis = this.analyzeCost();
    const recommended = clamp(priceRange.avg, priceRange.min, priceRange.max);
    return calculateMinimumDealReminder(costAnalysis, recommended);
  }

  getAuthorizationPrices(): AuthorizationTypePrice[] {
    const priceRange = this.calculatePrice();
    const base = clamp(priceRange.avg, priceRange.min, priceRange.max);
    const authPeriod = this.getSafeProfile().authorizationPeriod || 365;
    return calculateAuthorizationPrices(base, authPeriod);
  }

  generateDescription(options?: GenerateDescriptionOptions): string {
    const result = this.calculateAll();
    return generatePricingDescription(result, options);
  }

  getMissingSensitiveItems(): MissingSensitiveItem[] {
    const profile = this.getSafeProfile();
    const hasExplicitProfile = !!this.profile;
    const costInput = this.getSafeCost();
    const hasExplicitCost = !!this.costInput;
    const marketComparison = this.getSafeMarket();
    const hasExplicitMarket = !!this.marketComparison;

    const checkProfile = hasExplicitProfile ? profile : {
      dataScale: 0,
      updateFrequency: undefined,
      coverageRegion: undefined,
      usageRestriction: undefined,
      qualityScore: 0,
      authorizationPeriod: 0,
    } as unknown as DataProductProfile;

    const checkCost = hasExplicitCost ? costInput : {
      collectionCost: 0,
      processingCost: 0,
      maintenanceCost: 0,
    };

    const checkMarket = hasExplicitMarket ? marketComparison : { similarProductPrices: [] };

    return detectMissingSensitiveItems(
      checkProfile,
      checkCost as CostInput,
      checkMarket
    );
  }

  calculateAll(): PricingResult {
    const profile = this.getSafeProfile();
    const profileResult = this.analyzeProfile();
    const costAnalysis = this.analyzeCost();
    const marketComparison = this.getSafeMarket();
    const marketAnalysis = analyzeMarket(marketComparison, profileResult.profileScore);

    const suggestedPriceRange = calculatePriceRange(
      profileResult,
      costAnalysis,
      marketComparison,
      marketAnalysis
    );

    const pricingFactors = calculatePricingFactors(profile, profileResult, costAnalysis, marketAnalysis);

    const recommendedRaw = suggestedPriceRange.avg;
    const recommended = clamp(recommendedRaw, suggestedPriceRange.min, suggestedPriceRange.max);

    const minimumPrice = calcMinPrice(costAnalysis);
    const discountBoundaries = calculateDiscountBoundaries(recommended, minimumPrice);

    const minimumDealReminder = calculateMinimumDealReminder(costAnalysis, recommended);

    const authPeriod = profile.authorizationPeriod || 365;
    const authorizationPrices = calculateAuthorizationPrices(recommended, authPeriod);

    const missingSensitiveItems = this.getMissingSensitiveItems();

    const finalRecommended = clamp(
      suggestedPriceRange.median,
      suggestedPriceRange.min,
      suggestedPriceRange.max
    );

    const safeRange = {
      ...suggestedPriceRange,
      avg: clamp(suggestedPriceRange.avg, suggestedPriceRange.min, suggestedPriceRange.max),
    };

    const tempResult: PricingResult = {
      suggestedPriceRange: safeRange,
      recommendedPrice: finalRecommended,
      pricingFactors,
      discountBoundaries,
      minimumDealReminder,
      authorizationPrices,
      pricingDescription: '',
      missingSensitiveItems,
      productProfileScore: profileResult.profileScore,
      costAnalysis,
      marketAnalysis,
    };

    const pricingDescription = generatePricingDescription(tempResult, { format: 'text' });

    return {
      ...tempResult,
      pricingDescription,
    };
  }

  getCostBreakdown() {
    return getCostFactors(this.getSafeCost());
  }

  getValueIndicators(): string[] {
    const profileResult = this.analyzeProfile();
    return profileResult.valueIndicators;
  }
}

export default DataPricingAssistant;
