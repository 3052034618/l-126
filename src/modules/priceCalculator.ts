import type {
  PriceRange,
  PricingFactor,
  DiscountBoundary,
  MinimumDealReminder,
  AuthorizationTypePrice,
  DataProductProfile,
  CostAnalysisResult,
  MarketAnalysisResult,
  ProductProfileResult,
  MarketComparison,
} from '../types';

import { calculateProfilePriceMultiplier } from './productProfile';
import { calculateCostBasedPrice, calculateMinimumPrice } from './costAnalysis';
import { calculateMarketPriceRange, calculateMarketAdjustmentFactor } from './marketComparison';

const COST_WEIGHT = 0.4;
const MARKET_WEIGHT = 0.35;
const PROFILE_WEIGHT = 0.25;

const PRICE_RANGE_TOLERANCE = 0.15;

export function calculatePriceRange(
  profileResult: ProductProfileResult,
  costAnalysis: CostAnalysisResult,
  marketComparison: MarketComparison,
  marketAnalysis: MarketAnalysisResult
): PriceRange {
  const costBasedPrice = calculateCostBasedPrice(costAnalysis);
  const profileMultiplier = calculateProfilePriceMultiplier(profileResult.profileScore);
  const marketRange = calculateMarketPriceRange(marketComparison);
  const marketAdjustment = calculateMarketAdjustmentFactor(marketAnalysis);

  const profileAdjustedPrice = costBasedPrice * profileMultiplier;

  let marketReferencePrice = marketRange.avg > 0 ? marketRange.avg : costBasedPrice;
  marketReferencePrice *= marketAdjustment;

  const basePrice =
    costBasedPrice * COST_WEIGHT +
    marketReferencePrice * MARKET_WEIGHT +
    profileAdjustedPrice * PROFILE_WEIGHT;

  const minPrice = basePrice * (1 - PRICE_RANGE_TOLERANCE);
  const maxPrice = basePrice * (1 + PRICE_RANGE_TOLERANCE);

  const finalMin = Math.max(minPrice, calculateMinimumPrice(costAnalysis));
  const finalMax = Math.max(maxPrice, finalMin * 1.1);

  const medianPrice = (finalMin + finalMax) / 2;

  return {
    min: Math.round(finalMin * 100) / 100,
    max: Math.round(finalMax * 100) / 100,
    avg: Math.round(basePrice * 100) / 100,
    median: Math.round(medianPrice * 100) / 100,
  };
}

export function calculatePricingFactors(
  profile: DataProductProfile,
  profileResult: ProductProfileResult,
  costAnalysis: CostAnalysisResult,
  marketAnalysis: MarketAnalysisResult
): PricingFactor[] {
  const factors: PricingFactor[] = [];

  factors.push({
    name: '数据规模',
    key: 'dataScale',
    impact: profileResult.dimensionScores.dataScale,
    weight: 0.2,
    description: profile.dataScale >= 1000000
      ? '数据规模大，单位数据成本低，价值密度高'
      : '数据规模有限，采集成本占比较高',
    direction: 'positive',
  });

  factors.push({
    name: '更新频率',
    key: 'updateFrequency',
    impact: profileResult.dimensionScores.updateFrequency,
    weight: 0.15,
    description: getUpdateFrequencyDescription(profile.updateFrequency),
    direction: 'positive',
  });

  factors.push({
    name: '覆盖区域',
    key: 'coverageRegion',
    impact: profileResult.dimensionScores.coverageRegion,
    weight: 0.15,
    description: getCoverageRegionDescription(profile.coverageRegion),
    direction: 'positive',
  });

  factors.push({
    name: '使用限制',
    key: 'usageRestriction',
    impact: profileResult.dimensionScores.usageRestriction,
    weight: 0.1,
    description: getUsageRestrictionDescription(profile.usageRestriction),
    direction: 'positive',
  });

  factors.push({
    name: '数据质量',
    key: 'qualityScore',
    impact: profileResult.dimensionScores.qualityScore,
    weight: 0.15,
    description: profile.qualityScore >= 80
      ? '数据质量优秀，可信度高，溢价空间大'
      : '数据质量一般，需在价格上体现',
    direction: 'positive',
  });

  factors.push({
    name: '成本投入',
    key: 'costInvestment',
    impact: Math.min(100, costAnalysis.totalInitialCost / 10000),
    weight: 0.15,
    description: `初始投入 ${formatCurrency(costAnalysis.totalInitialCost)}，年维护成本 ${formatCurrency(costAnalysis.totalAnnualCost)}`,
    direction: 'positive',
  });

  factors.push({
    name: '市场竞争',
    key: 'marketCompetition',
    impact: marketAnalysis.priceCompetitiveness,
    weight: 0.1,
    description: marketAnalysis.competitorCount > 0
      ? `市场上有 ${marketAnalysis.competitorCount} 个同类产品，定位为${getMarketPositionText(marketAnalysis.marketPosition)}`
      : '暂无同类竞品，定价具有较大自由度',
    direction: 'positive',
  });

  return factors
    .sort((a, b) => b.impact * b.weight - a.impact * a.weight)
    .map((f) => ({
      ...f,
      impact: Math.round(f.impact * 10) / 10,
    }));
}

export function calculateDiscountBoundaries(
  recommendedPrice: number,
  minimumPrice: number
): DiscountBoundary[] {
  const boundaries: DiscountBoundary[] = [];

  boundaries.push({
    level: 'standard',
    discountRate: 0,
    finalPrice: recommendedPrice,
    conditions: ['标准定价', '无特殊优惠'],
  });

  const volumeDiscount = 0.1;
  boundaries.push({
    level: 'volume',
    discountRate: volumeDiscount,
    finalPrice: Math.round(recommendedPrice * (1 - volumeDiscount) * 100) / 100,
    conditions: ['采购量达到10万元以上', '签订年度框架协议', '预付款比例不低于50%'],
  });

  const strategicDiscount = 0.2;
  boundaries.push({
    level: 'strategic',
    discountRate: strategicDiscount,
    finalPrice: Math.round(recommendedPrice * (1 - strategicDiscount) * 100) / 100,
    conditions: ['战略合作伙伴', '采购量达到50万元以上', '可提供案例宣传', '长期合作意向'],
  });

  const floorPrice = Math.max(minimumPrice, recommendedPrice * 0.7);
  const floorDiscount = 1 - floorPrice / recommendedPrice;
  boundaries.push({
    level: 'floor',
    discountRate: Math.round(floorDiscount * 100) / 100,
    finalPrice: Math.round(floorPrice * 100) / 100,
    conditions: ['最低成交价格', '需总经理审批', '仅限特殊项目', '不影响其他客户定价'],
  });

  return boundaries;
}

export function calculateMinimumDealReminder(
  costAnalysis: CostAnalysisResult,
  recommendedPrice: number
): MinimumDealReminder {
  const minimumPrice = calculateMinimumPrice(costAnalysis);
  const costCoverageRatio = minimumPrice / costAnalysis.totalAnnualCost;

  let riskLevel: 'low' | 'medium' | 'high' = 'low';
  let warningMessage = '';

  if (recommendedPrice < minimumPrice * 1.2) {
    riskLevel = 'high';
    warningMessage = '当前建议价格接近成本线，利润率较低，建议谨慎报价。';
  } else if (recommendedPrice < minimumPrice * 1.5) {
    riskLevel = 'medium';
    warningMessage = '当前建议价格利润率适中，可根据市场情况适当调整。';
  } else {
    riskLevel = 'low';
    warningMessage = '当前建议价格利润空间充足，具备较强的议价能力。';
  }

  return {
    minimumPrice: Math.round(minimumPrice * 100) / 100,
    costCoverageRatio: Math.round(costCoverageRatio * 100) / 100,
    riskLevel,
    warningMessage,
  };
}

export function calculateAuthorizationPrices(
  basePrice: number,
  authorizationPeriod: number
): AuthorizationTypePrice[] {
  const prices: AuthorizationTypePrice[] = [];

  prices.push({
    type: 'monthly',
    price: Math.round(basePrice * 0.12 * 100) / 100,
    description: '按月订阅，灵活使用，适合短期项目',
  });

  const annualPrice = Math.round(basePrice * 100) / 100;
  prices.push({
    type: 'annual',
    price: annualPrice,
    discount: 0,
    description: '年度授权，标准选择，推荐大多数客户',
  });

  const oneTimePrice = Math.round(basePrice * 2.5 * 100) / 100;
  prices.push({
    type: 'oneTime',
    price: oneTimePrice,
    discount: 0,
    description: '一次性买断，永久授权版本（不含更新）',
  });

  const perpetualPrice = Math.round(basePrice * 5 * 100) / 100;
  prices.push({
    type: 'perpetual',
    price: perpetualPrice,
    discount: 0,
    description: '永久授权，含终身更新维护，适合长期使用',
  });

  const enterprisePrice = Math.round(basePrice * 8 * 100) / 100;
  prices.push({
    type: 'enterprise',
    price: enterprisePrice,
    discount: 0,
    description: '企业级授权，全功能解锁，定制化服务支持',
  });

  return prices.map((p) => ({
    ...p,
    price: Math.round(p.price * 100) / 100,
  }));
}

function getUpdateFrequencyDescription(freq: DataProductProfile['updateFrequency']): string {
  const descriptions: Record<string, string> = {
    realTime: '实时更新，数据时效性最强，适用于实时决策场景',
    daily: '每日更新，数据时效性高，满足日常运营需求',
    weekly: '每周更新，时效性较好，适合周度分析',
    monthly: '每月更新，时效性一般，适合月度报表',
    quarterly: '每季度更新，时效性一般，适合趋势分析',
    yearly: '每年更新，时效性较低，适合年度对比',
    oneTime: '一次性数据，无更新，适合静态分析',
  };
  return descriptions[freq] || '更新频率适中';
}

function getCoverageRegionDescription(region: DataProductProfile['coverageRegion']): string {
  const descriptions: Record<string, string> = {
    global: '全球覆盖，数据范围最广，价值最高',
    regional: '跨区域覆盖，数据范围广，适用范围大',
    national: '全国覆盖，数据范围广泛，适用性强',
    provincial: '省级覆盖，数据范围适中',
    city: '城市级覆盖，数据范围有限',
    local: '本地覆盖，数据范围较小，针对性强',
  };
  return descriptions[region] || '覆盖范围适中';
}

function getUsageRestrictionDescription(restriction: DataProductProfile['usageRestriction']): string {
  const descriptions: Record<string, string> = {
    unlimited: '无使用限制，商业价值最大化',
    internalUse: '仅限内部使用，不可对外商业化',
    nonCommercial: '非商业使用，限制商业用途',
    researchOnly: '仅限研究用途，学术价值高',
    singleProject: '仅限单项目使用，应用范围受限',
  };
  return descriptions[restriction] || '使用限制适中';
}

function getMarketPositionText(position: MarketAnalysisResult['marketPosition']): string {
  const texts: Record<string, string> = {
    premium: '高端市场定位',
    midRange: '中端市场定位',
    budget: '大众市场定位',
  };
  return texts[position] || '中端市场定位';
}

function formatCurrency(value: number): string {
  if (value >= 10000000) {
    return `${(value / 10000000).toFixed(2)}千万元`;
  }
  if (value >= 10000) {
    return `${(value / 10000).toFixed(2)}万元`;
  }
  return `${value.toFixed(2)}元`;
}
