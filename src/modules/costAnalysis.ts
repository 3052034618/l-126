import type { CostInput, CostAnalysisResult } from '../types';

const DEFAULT_ANNUAL_DEPRECIATION_RATE = 0.2;
const DEFAULT_PROFIT_MARGIN = 0.3;
const DEFAULT_RECOVERY_PERIOD_YEARS = 3;

export function analyzeCosts(costInput: CostInput, dataScale: number = 1): CostAnalysisResult {
  const storageCost = costInput.storageCost || 0;
  const otherCosts = costInput.otherCosts || 0;
  const annualDepreciationRate = costInput.annualDepreciationRate || DEFAULT_ANNUAL_DEPRECIATION_RATE;

  const totalInitialCost =
    costInput.collectionCost +
    costInput.processingCost +
    storageCost +
    otherCosts;

  const totalAnnualCost = costInput.maintenanceCost +
    totalInitialCost * annualDepreciationRate;

  const unitCost = dataScale > 0 ? totalAnnualCost / dataScale : totalAnnualCost;

  const costRecoveryPeriod = calculateCostRecoveryPeriod(
    totalInitialCost,
    totalAnnualCost,
    DEFAULT_PROFIT_MARGIN
  );

  const costBreakdown = {
    collection: costInput.collectionCost,
    processing: costInput.processingCost,
    maintenance: costInput.maintenanceCost,
    storage: storageCost,
    other: otherCosts,
  };

  return {
    totalInitialCost,
    totalAnnualCost,
    unitCost,
    costRecoveryPeriod,
    profitMargin: DEFAULT_PROFIT_MARGIN,
    costBreakdown,
  };
}

function calculateCostRecoveryPeriod(
  initialCost: number,
  annualCost: number,
  profitMargin: number
): number {
  if (annualCost <= 0) return DEFAULT_RECOVERY_PERIOD_YEARS;

  const annualRevenueNeeded = annualCost / (1 - profitMargin);
  const annualProfit = annualRevenueNeeded - annualCost;

  if (annualProfit <= 0) return DEFAULT_RECOVERY_PERIOD_YEARS;

  return Math.ceil(initialCost / annualProfit);
}

export function calculateCostBasedPrice(
  costAnalysis: CostAnalysisResult,
  profitMargin?: number
): number {
  const margin = profitMargin ?? costAnalysis.profitMargin;
  return costAnalysis.totalAnnualCost / (1 - margin);
}

export function calculateMinimumPrice(costAnalysis: CostAnalysisResult): number {
  const baseCost = costAnalysis.totalAnnualCost;
  const variableCostRatio = 0.1;
  return baseCost * (1 + variableCostRatio);
}

export function getCostFactors(costInput: CostInput): { name: string; value: number; percentage: number }[] {
  const storageCost = costInput.storageCost || 0;
  const otherCosts = costInput.otherCosts || 0;
  const total =
    costInput.collectionCost +
    costInput.processingCost +
    costInput.maintenanceCost +
    storageCost +
    otherCosts;

  if (total <= 0) return [];

  return [
    { name: '采集成本', value: costInput.collectionCost, percentage: costInput.collectionCost / total },
    { name: '加工整理成本', value: costInput.processingCost, percentage: costInput.processingCost / total },
    { name: '维护成本', value: costInput.maintenanceCost, percentage: costInput.maintenanceCost / total },
    { name: '存储成本', value: storageCost, percentage: storageCost / total },
    { name: '其他成本', value: otherCosts, percentage: otherCosts / total },
  ].sort((a, b) => b.percentage - a.percentage);
}
