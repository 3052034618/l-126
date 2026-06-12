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
const STANDARD_YEAR_DAYS = 365;

function safeNumber(value: number, fallback: number = 0): number {
  return isFinite(value) && !isNaN(value) ? value : fallback;
}

export function calculatePriceRange(
  profileResult: ProductProfileResult,
  costAnalysis: CostAnalysisResult,
  marketComparison: MarketComparison,
  marketAnalysis: MarketAnalysisResult
): PriceRange {
  const costBasedPrice = safeNumber(calculateCostBasedPrice(costAnalysis), 0);
  const profileMultiplier = calculateProfilePriceMultiplier(profileResult.profileScore);
  const marketRange = calculateMarketPriceRange(marketComparison);
  const marketAdjustment = calculateMarketAdjustmentFactor(marketAnalysis);

  const hasCostData = costAnalysis.totalInitialCost > 0 || costAnalysis.totalAnnualCost > 0;
  const hasMarketData = marketRange.avg > 0;

  let actualCostWeight = COST_WEIGHT;
  let actualMarketWeight = MARKET_WEIGHT;
  let actualProfileWeight = PROFILE_WEIGHT;

  if (!hasCostData) {
    actualCostWeight = 0;
    const total = MARKET_WEIGHT + PROFILE_WEIGHT;
    actualMarketWeight = MARKET_WEIGHT / total;
    actualProfileWeight = PROFILE_WEIGHT / total;
  }
  if (!hasMarketData) {
    actualMarketWeight = 0;
    const total = COST_WEIGHT + PROFILE_WEIGHT;
    actualCostWeight = hasCostData ? COST_WEIGHT / total : 0;
    actualProfileWeight = PROFILE_WEIGHT / total;
  }
  if (!hasCostData && !hasMarketData) {
    actualCostWeight = 0;
    actualMarketWeight = 0;
    actualProfileWeight = 1;
  }

  const profileAdjustedPrice = costBasedPrice * profileMultiplier;

  const profileOnlyBase = 10000 * profileMultiplier;
  const effectiveCostBased = hasCostData ? costBasedPrice : profileOnlyBase;

  let marketReferencePrice = marketRange.avg > 0 ? marketRange.avg : effectiveCostBased;
  marketReferencePrice *= marketAdjustment;

  const effectiveProfileAdjusted = hasCostData ? profileAdjustedPrice : profileOnlyBase;

  const basePrice =
    effectiveCostBased * actualCostWeight +
    marketReferencePrice * actualMarketWeight +
    effectiveProfileAdjusted * actualProfileWeight;

  const rawMin = basePrice * (1 - PRICE_RANGE_TOLERANCE);
  const rawMax = basePrice * (1 + PRICE_RANGE_TOLERANCE);

  const costFloor = calculateMinimumPrice(costAnalysis);
  let finalMin: number;
  let finalMax: number;

  if (costFloor > rawMax) {
    finalMin = costFloor;
    finalMax = costFloor * (1 + PRICE_RANGE_TOLERANCE);
  } else if (costFloor > rawMin) {
    const shift = costFloor - rawMin;
    finalMin = costFloor;
    finalMax = rawMax + shift;
  } else {
    finalMin = rawMin;
    finalMax = rawMax;
  }

  finalMin = Math.max(finalMin, 0.01);
  finalMax = Math.max(finalMax, finalMin * 1.05);

  const clampedAvg = Math.max(finalMin, Math.min(finalMax, basePrice));
  const medianPrice = (finalMin + finalMax) / 2;
  const avg = clampedAvg;

  return {
    min: Math.round(finalMin * 100) / 100,
    max: Math.round(finalMax * 100) / 100,
    avg: Math.round(avg * 100) / 100,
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
  const safeRecommended = Math.max(recommendedPrice, minimumPrice, 0.01);

  boundaries.push({
    level: 'standard',
    discountRate: 0,
    finalPrice: Math.round(safeRecommended * 100) / 100,
    conditions: ['标准定价', '无特殊优惠'],
  });

  const volumeRate = 0.1;
  let volumeFinal = safeRecommended * (1 - volumeRate);
  let volumeActualRate = volumeRate;
  let volumeConditions = ['采购量达到10万元以上', '签订年度框架协议', '预付款比例不低于50%'];

  if (volumeFinal < minimumPrice && minimumPrice > 0) {
    volumeFinal = minimumPrice;
    volumeActualRate = (safeRecommended - volumeFinal) / safeRecommended;
    if (volumeActualRate <= 0.005) {
      volumeActualRate = 0;
      volumeConditions = ['当前利润空间有限', '批量优惠需单独审批', '建议与商务总监确认'];
    } else {
      volumeConditions = ['受成本底线限制，已按最低可享折扣计算', '采购量达到10万元以上', '需商务经理审批'];
    }
  }
  boundaries.push({
    level: 'volume',
    discountRate: Math.round(Math.max(0, volumeActualRate) * 100) / 100,
    finalPrice: Math.round(volumeFinal * 100) / 100,
    conditions: volumeConditions,
  });

  const strategicRate = 0.2;
  let strategicFinal = safeRecommended * (1 - strategicRate);
  let strategicActualRate = strategicRate;
  let strategicConditions = ['战略合作伙伴', '采购量达到50万元以上', '可提供案例宣传', '长期合作意向'];

  if (strategicFinal < minimumPrice && minimumPrice > 0) {
    strategicFinal = minimumPrice;
    strategicActualRate = (safeRecommended - strategicFinal) / safeRecommended;
    if (strategicActualRate <= volumeActualRate + 0.005) {
      strategicActualRate = Math.max(0, volumeActualRate);
      strategicFinal = volumeFinal;
      strategicConditions = ['当前利润空间有限，无法提供额外战略折扣', '战略合作需总经理特批', '建议采用其他商务合作形式'];
    } else {
      strategicConditions = ['受成本底线限制，已按最低可享折扣计算', '战略合作伙伴', '需总经理审批'];
    }
  }
  boundaries.push({
    level: 'strategic',
    discountRate: Math.round(Math.max(0, strategicActualRate) * 100) / 100,
    finalPrice: Math.round(strategicFinal * 100) / 100,
    conditions: strategicConditions,
  });

  const floorRate = 0.3;
  let floorFinal = Math.max(minimumPrice, safeRecommended * (1 - floorRate));
  let floorActualRate = (safeRecommended - floorFinal) / safeRecommended;
  let floorConditions: string[];

  if (minimumPrice > 0 && floorFinal >= safeRecommended - safeRecommended * 0.005) {
    floorFinal = safeRecommended;
    floorActualRate = 0;
    floorConditions = ['无折扣空间，严禁打折', '成本底线已高于底价政策', '任何优惠需董事长审批', '建议不进行打折谈判'];
  } else if (minimumPrice > 0 && floorActualRate <= 0.01) {
    floorActualRate = 0;
    floorFinal = Math.max(minimumPrice, safeRecommended);
    floorConditions = ['折扣空间极小', '所有低于标准价的报价均需总经理审批', '仅限挽救高价值客户的特殊情况'];
  } else {
    floorConditions = ['最低成交价格', '需总经理审批', '仅限特殊项目', '不影响其他客户定价'];
  }

  boundaries.push({
    level: 'floor',
    discountRate: Math.round(Math.max(0, floorActualRate) * 100) / 100,
    finalPrice: Math.round(floorFinal * 100) / 100,
    conditions: floorConditions,
  });

  for (let i = 1; i < boundaries.length; i++) {
    if (boundaries[i].finalPrice > boundaries[i - 1].finalPrice + 0.01) {
      boundaries[i].finalPrice = boundaries[i - 1].finalPrice;
      boundaries[i].discountRate = boundaries[i - 1].discountRate;
      if (i >= 2 && boundaries[i].conditions.length > 0) {
        const hasTag = boundaries[i].conditions.some(c =>
          c.includes('需') || c.includes('无法') || c.includes('审批') || c.includes('限制')
        );
        if (!hasTag) {
          boundaries[i].conditions.unshift('受成本底线限制，无法提供额外折扣，需上级审批');
        }
      }
    }
  }

  return boundaries;
}

export function calculateMinimumDealReminder(
  costAnalysis: CostAnalysisResult,
  recommendedPrice: number
): MinimumDealReminder {
  const hasCostData = costAnalysis.totalInitialCost > 0 || costAnalysis.totalAnnualCost > 0;
  const rawMinimum = hasCostData ? calculateMinimumPrice(costAnalysis) : 0;
  const minimumPrice = safeNumber(rawMinimum, 0);
  const safeRecommended = Math.max(recommendedPrice, 0.01);

  const safeAnnualCost = costAnalysis.totalAnnualCost > 0 ? costAnalysis.totalAnnualCost : 1;
  const rawRatio = minimumPrice > 0 ? minimumPrice / safeAnnualCost : 0;
  const costCoverageRatio = safeNumber(rawRatio, 0);

  let riskLevel: 'low' | 'medium' | 'high';
  let warningMessage: string;

  if (!hasCostData) {
    riskLevel = 'high';
    warningMessage = '成本信息缺失，请补充采集、加工、维护等成本数据后，再确定合理的最低成交价格。当前最低成交价仅供参考，建议由运营团队根据画像和市场情况人工核定。';
  } else if (safeRecommended < minimumPrice) {
    riskLevel = 'high';
    warningMessage = '当前建议价格低于成本底线！按此报价将导致亏损，强烈建议上调价格或重新评估成本结构。任何低于成本线的报价需最高层审批。';
  } else if (safeRecommended < minimumPrice * 1.15) {
    riskLevel = 'high';
    warningMessage = '当前建议价格接近成本线，利润率极低，几乎没有打折空间。建议谨慎报价，任何优惠均需商务总监审批。';
  } else if (safeRecommended < minimumPrice * 1.5) {
    riskLevel = 'medium';
    warningMessage = '当前建议价格利润率适中，可根据市场情况适当调整，但批量或战略合作折扣需审核成本覆盖情况。';
  } else {
    riskLevel = 'low';
    warningMessage = '当前建议价格利润空间充足，具备较强的议价能力，可按照折扣政策灵活谈判。';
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
  const safeBase = Math.max(basePrice, 0.01);
  const periodDays = Math.max(1, authorizationPeriod || STANDARD_YEAR_DAYS);
  const periodYears = periodDays / STANDARD_YEAR_DAYS;

  let shortTermPremium = 1;
  let longTermDiscount = 1;

  if (periodDays <= 30) {
    shortTermPremium = 1.3 + (30 - periodDays) / 30 * 0.3;
  } else if (periodDays <= 90) {
    shortTermPremium = 1.15 + (90 - periodDays) / 60 * 0.15;
  } else if (periodDays <= 180) {
    shortTermPremium = 1.05 + (180 - periodDays) / 90 * 0.1;
  }

  if (periodYears > 1) {
    const extraYears = Math.min(periodYears - 1, 5);
    const cumulativeDiscount = extraYears * 0.08;
    longTermDiscount = Math.max(0.7, 1 - cumulativeDiscount);
  }

  const periodAdjustedBase = safeBase * periodYears * (periodYears <= 1 ? shortTermPremium : longTermDiscount);

  const prices: AuthorizationTypePrice[] = [];

  const monthlyPremium = periodDays <= 365 ? 1.25 : 1.15;
  prices.push({
    type: 'monthly',
    price: Math.round(safeBase / 12 * monthlyPremium * 100) / 100,
    description: `按月订阅，灵活使用，适合${periodDays <= 30 ? '超短期测试' : '短期项目'}。月度价无长期折扣。`,
  });

  let annualDesc: string;
  let annualDiscount = 0;

  if (periodDays < STANDARD_YEAR_DAYS) {
    annualDesc = `${periodDays}天短期授权，含${periodDays}天内数据更新服务，适合限时项目。短期授权含时间溢价。`;
  } else if (periodDays === STANDARD_YEAR_DAYS) {
    annualDesc = '标准1年授权，含全年数据更新服务，推荐大多数客户选择。';
  } else {
    const years = (periodDays / STANDARD_YEAR_DAYS).toFixed(1).replace('.0', '');
    const discountPercent = Math.round((1 - longTermDiscount) * 100);
    annualDiscount = discountPercent;
    annualDesc = `${years}年长期授权，享${discountPercent}%长期折扣，含${periodDays}天内完整更新服务，适合长期稳定使用。`;
  }

  prices.push({
    type: 'annual',
    price: Math.round(periodAdjustedBase * 100) / 100,
    discount: annualDiscount,
    description: annualDesc,
  });

  const oneTimeMultiplier = 1.8 + Math.min(periodYears, 3) * 0.5;
  const oneTimeDesc = periodDays <= STANDARD_YEAR_DAYS
    ? '一次性买断，永久使用当前数据版本，不含后续数据更新。适合静态分析、历史研究等无需更新的场景。'
    : '一次性买断，永久使用授权期满时的累计数据版本，不含后续增量更新。适合已完成数据采集需求的场景。';
  prices.push({
    type: 'oneTime',
    price: Math.round(periodAdjustedBase * oneTimeMultiplier * 100) / 100,
    discount: 0,
    description: oneTimeDesc,
  });

  const perpetualYears = 5;
  const perpetualDesc = periodDays <= STANDARD_YEAR_DAYS
    ? `永久授权，终身含${perpetualYears}+年持续更新维护。适合需要长期稳定获取最新数据的企业客户，性价比最优。`
    : `永久授权，长期含持续更新维护服务。按长期授权基准计算，一次付费终身可用，适合战略级长期合作伙伴。`;
  const perpetualBase = safeBase * perpetualYears * longTermDiscount;
  prices.push({
    type: 'perpetual',
    price: Math.round(perpetualBase * 1.2 * 100) / 100,
    discount: 0,
    description: perpetualDesc,
  });

  const enterpriseBase = perpetualBase * 1.6;
  const enterpriseDesc = '企业级授权，全功能解锁，含定制化技术支持、专属客户经理、数据格式定制、SLA保障等服务。适合头部企业及政府机构。';
  prices.push({
    type: 'enterprise',
    price: Math.round(enterpriseBase * 100) / 100,
    discount: 0,
    description: enterpriseDesc,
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
