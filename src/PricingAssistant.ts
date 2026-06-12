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
import { analyzeCosts, getCostFactors } from './modules/costAnalysis';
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

  analyzeProfile(): ProductProfileResult {
    if (!this.profile) {
      throw new Error('请先设置产品画像数据');
    }
    return analyzeProductProfile(this.profile);
  }

  analyzeCost(): CostAnalysisResult {
    if (!this.costInput) {
      throw new Error('请先设置成本数据');
    }
    const dataScale = this.profile?.dataScale || 1;
    return analyzeCosts(this.costInput, dataScale);
  }

  analyzeMarket(): MarketAnalysisResult {
    if (!this.marketComparison) {
      throw new Error('请先设置市场比较数据');
    }
    const profileResult = this.analyzeProfile();
    return analyzeMarket(this.marketComparison, profileResult.profileScore);
  }

  calculatePrice(): PriceRange {
    const profileResult = this.analyzeProfile();
    const costAnalysis = this.analyzeCost();
    const marketComparison = this.marketComparison || { similarProductPrices: [] };
    const marketAnalysis = this.marketComparison
      ? analyzeMarket(marketComparison, profileResult.profileScore)
      : {
          competitorCount: 0,
          marketPosition: 'midRange' as const,
          priceCompetitiveness: 50,
          avgSimilarityScore: 0,
          topComparables: [],
        };

    return calculatePriceRange(profileResult, costAnalysis, marketComparison, marketAnalysis);
  }

  getPricingFactors(): PricingFactor[] {
    if (!this.profile) {
      throw new Error('请先设置产品画像数据');
    }
    const profileResult = this.analyzeProfile();
    const costAnalysis = this.analyzeCost();
    const marketAnalysis = this.analyzeMarket();

    return calculatePricingFactors(this.profile, profileResult, costAnalysis, marketAnalysis);
  }

  getDiscountBoundaries(): DiscountBoundary[] {
    const priceRange = this.calculatePrice();
    const costAnalysis = this.analyzeCost();
    const minimumPrice = costAnalysis.totalAnnualCost * 1.1;

    return calculateDiscountBoundaries(priceRange.avg, minimumPrice);
  }

  getMinimumDealReminder(): MinimumDealReminder {
    const priceRange = this.calculatePrice();
    const costAnalysis = this.analyzeCost();

    return calculateMinimumDealReminder(costAnalysis, priceRange.avg);
  }

  getAuthorizationPrices(): AuthorizationTypePrice[] {
    const priceRange = this.calculatePrice();
    const authPeriod = this.profile?.authorizationPeriod || 365;

    return calculateAuthorizationPrices(priceRange.avg, authPeriod);
  }

  generateDescription(options?: GenerateDescriptionOptions): string {
    const result = this.calculateAll();
    return generatePricingDescription(result, options);
  }

  getMissingSensitiveItems(): MissingSensitiveItem[] {
    const profile = this.profile || {
      dataScale: 0,
      updateFrequency: 'oneTime' as const,
      coverageRegion: 'local' as const,
      usageRestriction: 'unlimited' as const,
      qualityScore: 0,
      authorizationPeriod: 0,
    };
    const costInput = this.costInput || {
      collectionCost: 0,
      processingCost: 0,
      maintenanceCost: 0,
    };
    const marketComparison = this.marketComparison || { similarProductPrices: [] };

    return detectMissingSensitiveItems(profile, costInput, marketComparison);
  }

  calculateAll(): PricingResult {
    const profileResult = this.analyzeProfile();
    const costAnalysis = this.analyzeCost();

    const marketComparison = this.marketComparison || { similarProductPrices: [] };
    const marketAnalysis = this.marketComparison
      ? analyzeMarket(marketComparison, profileResult.profileScore)
      : {
          competitorCount: 0,
          marketPosition: 'midRange' as const,
          priceCompetitiveness: 50,
          avgSimilarityScore: 0,
          topComparables: [],
        };

    const suggestedPriceRange = calculatePriceRange(
      profileResult,
      costAnalysis,
      marketComparison,
      marketAnalysis
    );

    const pricingFactors = this.profile
      ? calculatePricingFactors(this.profile, profileResult, costAnalysis, marketAnalysis)
      : [];

    const minimumPrice = costAnalysis.totalAnnualCost * 1.1;
    const discountBoundaries = calculateDiscountBoundaries(suggestedPriceRange.avg, minimumPrice);

    const minimumDealReminder = calculateMinimumDealReminder(costAnalysis, suggestedPriceRange.avg);

    const authPeriod = this.profile?.authorizationPeriod || 365;
    const authorizationPrices = calculateAuthorizationPrices(suggestedPriceRange.avg, authPeriod);

    const missingSensitiveItems = this.getMissingSensitiveItems();

    const tempResult = {
      suggestedPriceRange,
      recommendedPrice: suggestedPriceRange.median,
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
    if (!this.costInput) {
      throw new Error('请先设置成本数据');
    }
    return getCostFactors(this.costInput);
  }

  getValueIndicators(): string[] {
    const profileResult = this.analyzeProfile();
    return profileResult.valueIndicators;
  }
}

export default DataPricingAssistant;
