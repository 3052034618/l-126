import type {
  PricingResult,
  GenerateDescriptionOptions,
  DataProductProfile,
  CostInput,
  MarketComparison,
  MissingSensitiveItem,
} from '../types';

export function generatePricingDescription(
  result: PricingResult,
  options: GenerateDescriptionOptions = {}
): string {
  const { format = 'text', includeDetails = true } = options;

  switch (format) {
    case 'html':
      return generateHtmlDescription(result, includeDetails);
    case 'markdown':
      return generateMarkdownDescription(result, includeDetails);
    case 'text':
    default:
      return generateTextDescription(result, includeDetails);
  }
}

function generateTextDescription(result: PricingResult, includeDetails: boolean): string {
  const lines: string[] = [];

  lines.push('=== 数据产品定价参考 ===');
  lines.push('');
  lines.push(`建议价格区间: ${formatMoney(result.suggestedPriceRange.min)} - ${formatMoney(result.suggestedPriceRange.max)}`);
  lines.push(`推荐定价: ${formatMoney(result.recommendedPrice)}`);
  lines.push(`  (区间均价: ${formatMoney(result.suggestedPriceRange.avg)}，中位价: ${formatMoney(result.suggestedPriceRange.median)})`);
  lines.push('');

  const safeScore = isFinite(result.productProfileScore) ? result.productProfileScore : 0;
  lines.push('--- 产品价值评估 ---');
  lines.push(`产品画像评分: ${safeScore.toFixed(1)}/100`);
  lines.push('');

  if (includeDetails) {
    lines.push('--- 定价影响因素 ---');
    result.pricingFactors.slice(0, 5).forEach((factor, index) => {
      const safeImpact = isFinite(factor.impact) ? factor.impact : 0;
      lines.push(`${index + 1}. ${factor.name}: 影响度${safeImpact}分 - ${factor.description}`);
    });
    lines.push('');

    lines.push('--- 授权方式报价 ---');
    result.authorizationPrices.forEach((auth) => {
      const typeName = getAuthTypeName(auth.type);
      const priceText = formatMoney(auth.price);
      const discountTag = auth.discount && auth.discount > 0 ? `（含${auth.discount}%长期折扣）` : '';
      lines.push(`  ${typeName}: ${priceText}${discountTag} - ${auth.description}`);
    });
    lines.push('');

    lines.push('--- 折扣政策 ---');
    result.discountBoundaries.forEach((boundary) => {
      const levelName = getDiscountLevelName(boundary.level);
      const finalText = formatMoney(boundary.finalPrice);
      if (boundary.level === 'standard') {
        lines.push(`  ${levelName}: ${finalText}（标准定价，无特殊优惠）`);
      } else {
        const pct = Math.max(0, boundary.discountRate || 0) * 100;
        if (pct < 0.5) {
          lines.push(`  ${levelName}: ${finalText}（${boundary.conditions[0]}，需审批）`);
        } else {
          lines.push(`  ${levelName}: 享${pct.toFixed(0)}%优惠，最终价${finalText}`);
        }
        if (boundary.conditions.length > 1) {
          lines.push(`    适用条件: ${boundary.conditions.join('；')}`);
        }
      }
    });
    lines.push('');

    lines.push('--- 最低成交提醒 ---');
    const minDealPrice = result.minimumDealReminder.minimumPrice;
    lines.push(`最低价格: ${minDealPrice > 0 ? formatMoney(minDealPrice) : '暂无（成本信息缺失，需人工核定）'}`);
    lines.push(`风险等级: ${getRiskLevelText(result.minimumDealReminder.riskLevel)}`);
    lines.push(`提醒: ${result.minimumDealReminder.warningMessage}`);
    const ratio = result.minimumDealReminder.costCoverageRatio;
    if (isFinite(ratio) && ratio > 0) {
      lines.push(`成本覆盖倍率: ${ratio.toFixed(2)}x`);
    }
  }

  if (result.missingSensitiveItems.length > 0) {
    lines.push('');
    lines.push('--- 待完善信息 ---');
    result.missingSensitiveItems.forEach((item) => {
      lines.push(`  [${getSeverityText(item.severity)}] ${item.name}: ${item.suggestion}`);
    });
  }

  return lines.join('\n');
}

function generateMarkdownDescription(result: PricingResult, includeDetails: boolean): string {
  const lines: string[] = [];

  lines.push('# 数据产品定价参考');
  lines.push('');
  lines.push('## 价格建议');
  lines.push('');
  lines.push(`- **建议价格区间**: ${formatMoney(result.suggestedPriceRange.min)} - ${formatMoney(result.suggestedPriceRange.max)}`);
  lines.push(`- **推荐定价**: ${formatMoney(result.recommendedPrice)}`);
  lines.push('');

  lines.push('## 产品价值评估');
  lines.push('');
  lines.push(`- **产品画像评分**: ${result.productProfileScore.toFixed(1)}/100`);
  lines.push('');

  if (includeDetails) {
    lines.push('## 主要定价影响因素');
    lines.push('');
    lines.push('| 排名 | 因素 | 影响度 | 说明 |');
    lines.push('| ---- | ---- | ------ | ---- |');
    result.pricingFactors.slice(0, 5).forEach((factor, index) => {
      lines.push(`| ${index + 1} | ${factor.name} | ${factor.impact}分 | ${factor.description} |`);
    });
    lines.push('');

    lines.push('## 授权方式报价');
    lines.push('');
    lines.push('| 授权方式 | 价格 | 说明 |');
    lines.push('| -------- | ---- | ---- |');
    result.authorizationPrices.forEach((auth) => {
      lines.push(`| ${getAuthTypeName(auth.type)} | ${formatMoney(auth.price)} | ${auth.description} |`);
    });
    lines.push('');

    lines.push('## 折扣政策');
    lines.push('');
    lines.push('| 折扣等级 | 折扣率 | 最终价格 | 适用条件 |');
    lines.push('| -------- | ------ | -------- | -------- |');
    result.discountBoundaries.forEach((boundary) => {
      lines.push(`| ${getDiscountLevelName(boundary.level)} | ${(boundary.discountRate * 100).toFixed(0)}% | ${formatMoney(boundary.finalPrice)} | ${boundary.conditions.join('、')} |`);
    });
    lines.push('');

    lines.push('## 最低成交提醒');
    lines.push('');
    lines.push(`- **最低价格**: ${formatMoney(result.minimumDealReminder.minimumPrice)}`);
    lines.push(`- **风险等级**: ${getRiskLevelText(result.minimumDealReminder.riskLevel)}`);
    lines.push(`- **提醒**: ${result.minimumDealReminder.warningMessage}`);
    lines.push('');
  }

  if (result.missingSensitiveItems.length > 0) {
    lines.push('## 待完善信息');
    lines.push('');
    lines.push('| 严重程度 | 项目 | 建议 |');
    lines.push('| -------- | ---- | ---- |');
    result.missingSensitiveItems.forEach((item) => {
      lines.push(`| ${getSeverityText(item.severity)} | ${item.name} | ${item.suggestion} |`);
    });
    lines.push('');
  }

  return lines.join('\n');
}

function generateHtmlDescription(result: PricingResult, includeDetails: boolean): string {
  const parts: string[] = [];

  parts.push('<div class="pricing-description">');
  parts.push('<h2>数据产品定价参考</h2>');

  parts.push('<div class="price-summary">');
  parts.push(`<p><strong>建议价格区间:</strong> ${formatMoney(result.suggestedPriceRange.min)} - ${formatMoney(result.suggestedPriceRange.max)}</p>`);
  parts.push(`<p><strong>推荐定价:</strong> <span class="recommended-price">${formatMoney(result.recommendedPrice)}</span></p>`);
  parts.push('</div>');

  parts.push('<div class="profile-score">');
  parts.push(`<p><strong>产品画像评分:</strong> ${result.productProfileScore.toFixed(1)}/100</p>`);
  parts.push('</div>');

  if (includeDetails) {
    parts.push('<h3>主要定价影响因素</h3>');
    parts.push('<table class="factors-table">');
    parts.push('<thead><tr><th>排名</th><th>因素</th><th>影响度</th><th>说明</th></tr></thead>');
    parts.push('<tbody>');
    result.pricingFactors.slice(0, 5).forEach((factor, index) => {
      parts.push(`<tr><td>${index + 1}</td><td>${factor.name}</td><td>${factor.impact}分</td><td>${factor.description}</td></tr>`);
    });
    parts.push('</tbody></table>');

    parts.push('<h3>授权方式报价</h3>');
    parts.push('<table class="auth-table">');
    parts.push('<thead><tr><th>授权方式</th><th>价格</th><th>说明</th></tr></thead>');
    parts.push('<tbody>');
    result.authorizationPrices.forEach((auth) => {
      parts.push(`<tr><td>${getAuthTypeName(auth.type)}</td><td>${formatMoney(auth.price)}</td><td>${auth.description}</td></tr>`);
    });
    parts.push('</tbody></table>');

    parts.push('<h3>折扣政策</h3>');
    parts.push('<table class="discount-table">');
    parts.push('<thead><tr><th>折扣等级</th><th>折扣率</th><th>最终价格</th><th>适用条件</th></tr></thead>');
    parts.push('<tbody>');
    result.discountBoundaries.forEach((boundary) => {
      parts.push(`<tr><td>${getDiscountLevelName(boundary.level)}</td><td>${(boundary.discountRate * 100).toFixed(0)}%</td><td>${formatMoney(boundary.finalPrice)}</td><td>${boundary.conditions.join('、')}</td></tr>`);
    });
    parts.push('</tbody></table>');

    parts.push('<h3>最低成交提醒</h3>');
    parts.push(`<p><strong>最低价格:</strong> ${formatMoney(result.minimumDealReminder.minimumPrice)}</p>`);
    parts.push(`<p><strong>风险等级:</strong> <span class="risk-${result.minimumDealReminder.riskLevel}">${getRiskLevelText(result.minimumDealReminder.riskLevel)}</span></p>`);
    parts.push(`<p><strong>提醒:</strong> ${result.minimumDealReminder.warningMessage}</p>`);
  }

  if (result.missingSensitiveItems.length > 0) {
    parts.push('<h3 class="missing-title">待完善信息</h3>');
    parts.push('<ul class="missing-items">');
    result.missingSensitiveItems.forEach((item) => {
      parts.push(`<li class="severity-${item.severity}"><strong>${item.name}:</strong> ${item.suggestion}</li>`);
    });
    parts.push('</ul>');
  }

  parts.push('</div>');

  return parts.join('\n');
}

export function detectMissingSensitiveItems(
  profile: DataProductProfile,
  costInput: CostInput,
  marketComparison: MarketComparison
): MissingSensitiveItem[] {
  const missingItems: MissingSensitiveItem[] = [];

  if (!profile.dataScale || profile.dataScale <= 0) {
    missingItems.push({
      key: 'dataScale',
      name: '数据规模',
      severity: 'high',
      suggestion: '请填写数据规模（数据条目数或文件大小），以便更准确评估产品价值。',
    });
  }

  if (!profile.updateFrequency) {
    missingItems.push({
      key: 'updateFrequency',
      name: '更新频率',
      severity: 'high',
      suggestion: '请选择数据更新频率，时效性是影响数据价值的重要因素。',
    });
  }

  if (!profile.coverageRegion) {
    missingItems.push({
      key: 'coverageRegion',
      name: '覆盖区域',
      severity: 'medium',
      suggestion: '请选择数据覆盖区域范围，区域越广通常价值越高。',
    });
  }

  if (!profile.usageRestriction) {
    missingItems.push({
      key: 'usageRestriction',
      name: '使用限制',
      severity: 'medium',
      suggestion: '请选择数据使用限制，宽松的使用权限会提升产品商业价值。',
    });
  }

  if (!profile.qualityScore || profile.qualityScore <= 0) {
    missingItems.push({
      key: 'qualityScore',
      name: '质量评分',
      severity: 'high',
      suggestion: '请提供数据质量评分（0-100分），质量是定价的核心依据之一。',
    });
  }

  if (!profile.authorizationPeriod || profile.authorizationPeriod <= 0) {
    missingItems.push({
      key: 'authorizationPeriod',
      name: '授权期限',
      severity: 'high',
      suggestion: '请填写授权期限（天数），授权期越长单位时间价格越低。',
    });
  }

  if (!costInput.collectionCost && !costInput.processingCost) {
    missingItems.push({
      key: 'collectionCost',
      name: '采集和加工成本',
      severity: 'high',
      suggestion: '请填写数据采集和加工整理成本，这是成本定价法的基础。',
    });
  }

  if (!costInput.maintenanceCost) {
    missingItems.push({
      key: 'maintenanceCost',
      name: '维护成本',
      severity: 'medium',
      suggestion: '建议填写年度维护成本，包括更新、存储、运维等费用。',
    });
  }

  if (!marketComparison.similarProductPrices || marketComparison.similarProductPrices.length === 0) {
    missingItems.push({
      key: 'similarProducts',
      name: '同类产品参考',
      severity: 'medium',
      suggestion: '建议提供同类产品价格信息，便于进行市场比较定价。',
    });
  }

  return missingItems.sort((a, b) => {
    const severityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
    return severityOrder[a.severity] - severityOrder[b.severity];
  });
}

function formatMoney(value: number): string {
  const safe = isFinite(value) && !isNaN(value) ? Math.max(0, value) : 0;
  return `¥${safe.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getAuthTypeName(type: string): string {
  const names: Record<string, string> = {
    monthly: '月度订阅',
    annual: '年度授权',
    oneTime: '一次性买断',
    perpetual: '永久授权',
    enterprise: '企业级授权',
  };
  return names[type] || type;
}

function getDiscountLevelName(level: string): string {
  const names: Record<string, string> = {
    standard: '标准价',
    volume: '批量优惠',
    strategic: '战略合作',
    floor: '底价',
  };
  return names[level] || level;
}

function getRiskLevelText(level: string): string {
  const texts: Record<string, string> = {
    low: '低风险',
    medium: '中等风险',
    high: '高风险',
  };
  return texts[level] || level;
}

function getSeverityText(severity: string): string {
  const texts: Record<string, string> = {
    high: '重要',
    medium: '建议',
    low: '可选',
  };
  return texts[severity] || severity;
}
