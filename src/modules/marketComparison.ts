import type {
  MarketComparison,
  SimilarProduct,
  PriceRange,
  MarketAnalysisResult,
} from '../types';

export function analyzeMarket(
  marketComparison: MarketComparison,
  currentProductScore: number
): MarketAnalysisResult {
  const similarProducts = marketComparison.similarProductPrices || [];
  const competitorCount = similarProducts.length;

  const topComparables = getTopComparables(similarProducts, 5);
  const avgSimilarityScore = calculateAvgSimilarity(similarProducts);

  let marketAvgPrice = marketComparison.marketAvgPrice;
  let marketMedianPrice = marketComparison.marketMedianPrice;

  if (!marketAvgPrice && similarProducts.length > 0) {
    marketAvgPrice = calculateWeightedAvgPrice(similarProducts);
  }
  if (!marketMedianPrice && similarProducts.length > 0) {
    marketMedianPrice = calculateMedianPrice(similarProducts);
  }

  const marketPosition = determineMarketPosition(
    currentProductScore,
    similarProducts
  );

  const priceCompetitiveness = calculatePriceCompetitiveness(
    currentProductScore,
    similarProducts
  );

  return {
    competitorCount,
    marketPosition,
    priceCompetitiveness,
    avgSimilarityScore,
    topComparables,
  };
}

export function calculateMarketPriceRange(
  marketComparison: MarketComparison
): PriceRange {
  const similarProducts = marketComparison.similarProductPrices || [];

  if (similarProducts.length === 0) {
    return {
      min: 0,
      max: 0,
      avg: 0,
      median: 0,
    };
  }

  const prices = similarProducts.map((p) => p.price).sort((a, b) => a - b);
  const avg = calculateWeightedAvgPrice(similarProducts);
  const median = calculateMedianPrice(similarProducts);

  const min = prices[0];
  const max = prices[prices.length - 1];

  return { min, max, avg, median };
}

function getTopComparables(
  products: SimilarProduct[],
  count: number
): SimilarProduct[] {
  return [...products]
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, count);
}

function calculateAvgSimilarity(products: SimilarProduct[]): number {
  if (products.length === 0) return 0;
  const sum = products.reduce((acc, p) => acc + p.similarityScore, 0);
  return sum / products.length;
}

function calculateWeightedAvgPrice(products: SimilarProduct[]): number {
  if (products.length === 0) return 0;

  let totalWeight = 0;
  let weightedSum = 0;

  for (const product of products) {
    const weight = product.similarityScore / 100;
    weightedSum += product.price * weight;
    totalWeight += weight;
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

function calculateMedianPrice(products: SimilarProduct[]): number {
  if (products.length === 0) return 0;

  const sortedPrices = [...products]
    .sort((a, b) => a.price - b.price)
    .map((p) => p.price);

  const mid = Math.floor(sortedPrices.length / 2);

  if (sortedPrices.length % 2 === 0) {
    return (sortedPrices[mid - 1] + sortedPrices[mid]) / 2;
  }

  return sortedPrices[mid];
}

function determineMarketPosition(
  productScore: number,
  competitors: SimilarProduct[]
): MarketAnalysisResult['marketPosition'] {
  if (competitors.length === 0) return 'midRange';

  const avgSimilarity = calculateAvgSimilarity(competitors);
  const scoreDiff = productScore - avgSimilarity;

  if (scoreDiff > 20) return 'premium';
  if (scoreDiff > 5) return 'midRange';
  if (scoreDiff > -10) return 'midRange';
  return 'budget';
}

function calculatePriceCompetitiveness(
  productScore: number,
  competitors: SimilarProduct[]
): number {
  if (competitors.length === 0) return 50;

  const avgPrice = calculateWeightedAvgPrice(competitors);
  const avgQuality = calculateAvgSimilarity(competitors);

  if (avgPrice === 0 || avgQuality === 0) return 50;

  const qualityRatio = productScore / avgQuality;

  const competitiveness = 50 + (qualityRatio - 1) * 50;

  return Math.max(0, Math.min(100, competitiveness));
}

export function calculateMarketAdjustmentFactor(
  marketAnalysis: MarketAnalysisResult
): number {
  const { marketPosition, priceCompetitiveness } = marketAnalysis;

  let positionFactor = 1;

  switch (marketPosition) {
    case 'premium':
      positionFactor = 1.2;
      break;
    case 'midRange':
      positionFactor = 1.0;
      break;
    case 'budget':
      positionFactor = 0.85;
      break;
  }

  const competitivenessFactor = 0.8 + (priceCompetitiveness / 100) * 0.4;

  return positionFactor * 0.6 + competitivenessFactor * 0.4;
}
