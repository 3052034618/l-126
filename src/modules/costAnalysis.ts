import type { CostInput, CostAnalysisResult } from '../types';

const DEFAULT_ANNUAL_DEPRECIATION_RATE = 0.2;
const DEFAULT_PROFIT_MARGIN = 0.3;
const DEFAULT_RECOVERY_PERIOD_YEARS = 3;

function safe(v: number, fallback: number = 0): number {
  return isFinite(v) && !isNaN(v) ? v : fallback;
}

export function analyzeCosts(costInput: CostInput, dataScale: number = 1): CostAnalysisResult {
  const collection = safe(costInput.collectionCost || 0);
  const processing = safe(costInput.processingCost || 0);
  const maintenance = safe(costInput.maintenanceCost || 0);
  const storageCost = safe(costInput.storageCost || 0);
  const otherCosts = safe(costInput.otherCosts || 0);
  const annualDepreciationRate = safe(costInput.annualDepreciationRate || DEFAULT_ANNUAL_DEPRECIATION_RATE, DEFAULT_ANNUAL_DEPRECIATION_RATE);

  const totalInitialCost = collection + processing + storageCost + otherCosts;

  const totalAnnualCost = maintenance + totalInitialCost * annualDepreciationRate;

  const safeDataScale = safe(dataScale, 1);
  const unitCost = safeDataScale > 0 ? totalAnnualCost / safeDataScale : totalAnnualCost;

  const costRecoveryPeriod = calculateCostRecoveryPeriod(
    totalInitialCost,
    totalAnnualCost,
    DEFAULT_PROFIT_MARGIN
  );

  const costBreakdown = {
    collection,
    processing,
    maintenance,
    storage: storageCost,
    other: otherCosts,
  };

  return {
    totalInitialCost: safe(totalInitialCost, 0),
    totalAnnualCost: safe(totalAnnualCost, 0),
    unitCost: safe(unitCost, 0),
    costRecoveryPeriod: Math.max(1, safe(costRecoveryPeriod, DEFAULT_RECOVERY_PERIOD_YEARS)),
    profitMargin: safe(DEFAULT_PROFIT_MARGIN, 0.3),
    costBreakdown,
  };
}

function calculateCostRecoveryPeriod(
  initialCost: number,
  annualCost: number,
  profitMargin: number
): number {
  if (!isFinite(initialCost) || !isFinite(annualCost)) return DEFAULT_RECOVERY_PERIOD_YEARS;
  if (initialCost <= 0 && annualCost <= 0) return DEFAULT_RECOVERY_PERIOD_YEARS;
  if (annualCost <= 0) return DEFAULT_RECOVERY_PERIOD_YEARS;

  const margin = safe(profitMargin, DEFAULT_PROFIT_MARGIN);
  const annualRevenueNeeded = annualCost / Math.max(0.01, 1 - margin);
  const annualProfit = annualRevenueNeeded - annualCost;

  if (annualProfit <= 0) return DEFAULT_RECOVERY_PERIOD_YEARS;
  const result = Math.ceil(initialCost / annualProfit);
  return Math.max(1, Math.min(result, 20));
}

export function calculateCostBasedPrice(
  costAnalysis: CostAnalysisResult,
  profitMargin?: number
): number {
  const annualCost = safe(costAnalysis?.totalAnnualCost || 0, 0);
  if (annualCost <= 0) return 0;
  const margin = safe(profitMargin ?? costAnalysis?.profitMargin ?? DEFAULT_PROFIT_MARGIN, DEFAULT_PROFIT_MARGIN);
  const denominator = Math.max(0.01, 1 - margin);
  return safe(annualCost / denominator, 0);
}

export function calculateMinimumPrice(costAnalysis: CostAnalysisResult): number {
  const baseCost = safe(costAnalysis?.totalAnnualCost || 0, 0);
  if (baseCost <= 0) return 0;
  const variableCostRatio = 0.1;
  return safe(baseCost * (1 + variableCostRatio), 0);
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
