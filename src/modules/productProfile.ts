import type { DataProductProfile, ProductProfileResult } from '../types';

const UPDATE_FREQUENCY_SCORES: Record<DataProductProfile['updateFrequency'], number> = {
  realTime: 100,
  daily: 85,
  weekly: 70,
  monthly: 55,
  quarterly: 40,
  yearly: 25,
  oneTime: 10,
};

const COVERAGE_REGION_SCORES: Record<DataProductProfile['coverageRegion'], number> = {
  global: 100,
  regional: 85,
  national: 70,
  provincial: 55,
  city: 40,
  local: 25,
};

const USAGE_RESTRICTION_SCORES: Record<DataProductProfile['usageRestriction'], number> = {
  unlimited: 100,
  internalUse: 75,
  nonCommercial: 60,
  researchOnly: 45,
  singleProject: 30,
};

const DIMENSION_WEIGHTS = {
  dataScale: 0.25,
  updateFrequency: 0.2,
  coverageRegion: 0.2,
  usageRestriction: 0.15,
  qualityScore: 0.2,
};

export function analyzeProductProfile(profile: DataProductProfile): ProductProfileResult {
  const dataScaleScore = calculateDataScaleScore(profile.dataScale);
  const updateFrequencyScore = UPDATE_FREQUENCY_SCORES[profile.updateFrequency];
  const coverageRegionScore = COVERAGE_REGION_SCORES[profile.coverageRegion];
  const usageRestrictionScore = USAGE_RESTRICTION_SCORES[profile.usageRestriction];
  const qualityScore = Math.max(0, Math.min(100, profile.qualityScore));

  const dimensionScores = {
    dataScale: dataScaleScore,
    updateFrequency: updateFrequencyScore,
    coverageRegion: coverageRegionScore,
    usageRestriction: usageRestrictionScore,
    qualityScore,
  };

  const profileScore = calculateWeightedScore(dimensionScores, DIMENSION_WEIGHTS);
  const level = determineProfileLevel(profileScore);
  const valueIndicators = generateValueIndicators(dimensionScores, profile);

  return {
    profileScore,
    level,
    dimensionScores,
    valueIndicators,
  };
}

function calculateDataScaleScore(dataScale: number): number {
  if (dataScale <= 0) return 0;

  const logValue = Math.log10(dataScale);

  if (logValue >= 9) return 100;
  if (logValue >= 8) return 90 + (logValue - 8) * 10;
  if (logValue >= 7) return 80 + (logValue - 7) * 10;
  if (logValue >= 6) return 65 + (logValue - 6) * 15;
  if (logValue >= 5) return 50 + (logValue - 5) * 15;
  if (logValue >= 4) return 35 + (logValue - 4) * 15;
  if (logValue >= 3) return 20 + (logValue - 3) * 15;
  if (logValue >= 2) return 10 + (logValue - 2) * 10;
  return logValue * 10;
}

function calculateWeightedScore(
  scores: Record<string, number>,
  weights: Record<string, number>
): number {
  let totalWeight = 0;
  let weightedSum = 0;

  for (const key of Object.keys(weights)) {
    weightedSum += (scores[key] || 0) * weights[key];
    totalWeight += weights[key];
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

function determineProfileLevel(score: number): ProductProfileResult['level'] {
  if (score >= 85) return 'luxury';
  if (score >= 65) return 'premium';
  if (score >= 40) return 'standard';
  return 'basic';
}

function generateValueIndicators(
  scores: ProductProfileResult['dimensionScores'],
  profile: DataProductProfile
): string[] {
  const indicators: string[] = [];

  if (scores.dataScale >= 80) {
    indicators.push('超大规模数据，数据量丰富');
  } else if (scores.dataScale >= 60) {
    indicators.push('大规模数据，覆盖全面');
  }

  if (scores.updateFrequency >= 80) {
    indicators.push('高更新频率，数据时效性强');
  }

  if (scores.coverageRegion >= 80) {
    indicators.push('广覆盖范围，数据维度丰富');
  }

  if (scores.usageRestriction >= 80) {
    indicators.push('使用限制宽松，商业价值高');
  }

  if (scores.qualityScore >= 85) {
    indicators.push('数据质量优秀，可信度高');
  } else if (scores.qualityScore >= 70) {
    indicators.push('数据质量良好，经过规范处理');
  }

  if (indicators.length === 0) {
    indicators.push('基础数据产品，满足通用需求');
  }

  if (profile.authorizationPeriod >= 365) {
    indicators.push('长期授权，性价比高');
  }

  return indicators;
}

export function calculateProfilePriceMultiplier(profileScore: number): number {
  const baseMultiplier = 1;

  if (profileScore >= 90) return baseMultiplier + 1.5;
  if (profileScore >= 80) return baseMultiplier + 1.0;
  if (profileScore >= 70) return baseMultiplier + 0.6;
  if (profileScore >= 60) return baseMultiplier + 0.3;
  if (profileScore >= 50) return baseMultiplier + 0.1;
  if (profileScore >= 40) return baseMultiplier;
  if (profileScore >= 30) return baseMultiplier - 0.1;
  return baseMultiplier - 0.2;
}
