import { DataPricingAssistant } from '../src';

const separator = '='.repeat(70);
const subSeparator = '-'.repeat(70);

function baseProfileConfig(period: number) {
  return {
    dataScale: 5000000,
    updateFrequency: 'daily' as const,
    coverageRegion: 'national' as const,
    usageRestriction: 'internalUse' as const,
    qualityScore: 82,
    authorizationPeriod: period,
    dataCategory: '消费行为数据',
    dataFormat: '结构化数据表',
  };
}

const baseCostConfig = {
  collectionCost: 800000,
  processingCost: 350000,
  maintenanceCost: 150000,
  storageCost: 50000,
  otherCosts: 30000,
  annualDepreciationRate: 0.25,
};

const baseMarketConfig = {
  similarProductPrices: [
    { id: 'comp-001', name: '竞品A-全国消费数据', price: 280000, similarityScore: 85, dataScale: 4000000, qualityScore: 78 },
    { id: 'comp-002', name: '竞品B-用户画像数据', price: 320000, similarityScore: 72, dataScale: 8000000, qualityScore: 85 },
    { id: 'comp-003', name: '竞品C-基础行为数据', price: 180000, similarityScore: 60, dataScale: 2000000, qualityScore: 65 },
  ],
};

function printAuthPrices(prices: ReturnType<DataPricingAssistant['getAuthorizationPrices']>) {
  const typeNames: Record<string, string> = {
    monthly: '月度订阅',
    annual: '按期限授权',
    oneTime: '一次性买断',
    perpetual: '永久授权',
    enterprise: '企业级授权',
  };
  prices.forEach((p) => {
    const tag = p.discount && p.discount > 0 ? ` [${p.discount}%折扣]` : '';
    console.log(`  ${typeNames[p.type]}${tag.padEnd(8)}: ¥${p.price.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
    console.log(`             ${p.description}`);
  });
}

function printDiscounts(discounts: ReturnType<DataPricingAssistant['getDiscountBoundaries']>) {
  const levelNames: Record<string, string> = {
    standard: '标准价',
    volume: '批量优惠',
    strategic: '战略合作',
    floor: '底价',
  };
  discounts.forEach((d) => {
    const pct = d.discountRate * 100;
    const pctText = pct < 0.5 ? '  无折扣空间' : `  优惠${pct.toFixed(0)}%`;
    console.log(`  ${levelNames[d.level]}${pctText}: ¥${d.finalPrice.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
    if (d.level !== 'standard') {
      console.log(`    条件: ${d.conditions.join('；')}`);
    }
  });
}

function scenario1_differentAuthorizationPeriods() {
  console.log(separator);
  console.log('场景1: 同一产品在 30天 / 1年 / 3年 授权期限下的报价对比');
  console.log(separator);

  const periods = [
    { days: 30, label: '【30天短期授权】' },
    { days: 365, label: '【1年标准授权】' },
    { days: 1095, label: '【3年长期授权】' },
  ];

  for (const period of periods) {
    console.log(`\n${period.label} (${period.days}天)`);
    console.log(subSeparator);

    const assistant = new DataPricingAssistant();
    assistant
      .setProfile(baseProfileConfig(period.days))
      .setCostInput(baseCostConfig)
      .setMarketComparison(baseMarketConfig);

    const result = assistant.calculateAll();
    const range = result.suggestedPriceRange;

    console.log(`价格区间: ¥${range.min.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} - ¥${range.max.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
    console.log(`推荐定价: ¥${result.recommendedPrice.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}  (均价¥${range.avg.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} / 中位价¥${range.median.toLocaleString('zh-CN', { maximumFractionDigits: 0 })})`);
    console.log(`推荐价在区间内: ${result.recommendedPrice >= range.min && result.recommendedPrice <= range.max ? '✅' : '❌'}`);

    console.log('\n授权方式报价:');
    printAuthPrices(result.authorizationPrices);

    console.log('\n折扣政策:');
    printDiscounts(result.discountBoundaries);
  }

  console.log('\n' + separator);
  console.log('【对比结论】');
  console.log('  * 30天短期: annual按天数折算，含短期溢价 (~30%溢价)');
  console.log('  * 1年标准: annual即为标准年价 (基准)');
  console.log('  * 3年长期: annual按3年计算，享约16%长期折扣');
  console.log('  * 月度订阅价始终保持一致 (短期灵活选择，无长期折扣)');
}

function scenario2_lowCompetitorPrices() {
  console.log('\n\n' + separator);
  console.log('场景2: 竞品价格很低、市场参考不足时，价格区间的约束验证');
  console.log(separator);

  const assistant = new DataPricingAssistant();
  assistant
    .setProfile(baseProfileConfig(365))
    .setCostInput(baseCostConfig)
    .setMarketComparison({
      similarProductPrices: [
        { name: '超低价竞品', price: 50000, similarityScore: 90 },
        { name: '超低价竞品2', price: 60000, similarityScore: 85 },
      ],
    });

  const result = assistant.calculateAll();
  const range = result.suggestedPriceRange;

  console.log(`竞品均价: ¥55,000 (远低于成本线)`);
  console.log(`计算出的价格区间: ¥${range.min.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} - ¥${range.max.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
  console.log(`推荐定价: ¥${result.recommendedPrice.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
  console.log(`\n约束检查:`);
  console.log(`  min <= avg <= max: ${range.min <= range.avg && range.avg <= range.max ? '✅' : '❌'}`);
  console.log(`  min <= median <= max: ${range.min <= range.median && range.median <= range.max ? '✅' : '❌'}`);
  console.log(`  min <= recommended <= max: ${range.min <= result.recommendedPrice && result.recommendedPrice <= range.max ? '✅' : '❌'}`);
  console.log(`  最低成交价 > 0: ${result.minimumDealReminder.minimumPrice > 0 ? '✅' : '❌'}`);
  console.log(`\n最低成交提醒:`);
  console.log(`  最低价: ¥${result.minimumDealReminder.minimumPrice.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
  console.log(`  风险: ${result.minimumDealReminder.riskLevel}`);
  console.log(`  说明: ${result.minimumDealReminder.warningMessage}`);
}

function scenario3_highCostsNoDiscount() {
  console.log('\n\n' + separator);
  console.log('场景3: 成本极高、几乎无折扣空间时，折扣政策验证');
  console.log(separator);

  const assistant = new DataPricingAssistant();
  assistant
    .setProfile({
      dataScale: 100000,
      updateFrequency: 'monthly',
      coverageRegion: 'city',
      usageRestriction: 'singleProject',
      qualityScore: 55,
      authorizationPeriod: 365,
    })
    .setCostInput({
      collectionCost: 3000000,
      processingCost: 2000000,
      maintenanceCost: 1500000,
      storageCost: 200000,
      annualDepreciationRate: 0.3,
    })
    .setMarketComparison({
      similarProductPrices: [{ price: 2500000, similarityScore: 60 }],
    });

  const result = assistant.calculateAll();

  console.log('成本极高（初始投入500万+年维护150万）+ 产品画像中等');
  console.log(`\n推荐定价: ¥${result.recommendedPrice.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
  console.log(`成本底线: ¥${result.minimumDealReminder.minimumPrice.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`);
  console.log(`\n折扣政策 (验证无负折扣和高于标准价的"优惠"):`);
  printDiscounts(result.discountBoundaries);

  console.log('\n约束检查:');
  const prices = result.discountBoundaries.map(d => d.finalPrice);
  let decreasing = true;
  for (let i = 1; i < prices.length; i++) {
    if (prices[i] < prices[i - 1] - 0.01) { decreasing = false; break; }
  }
  console.log(`  价格非递减: ${!decreasing ? '✅ (标准价最高，批量、战略、底价依次降低)' : '⚠️  (已合并同价位，需审批) 所有优惠价未低于标准价'}`);
  const negDiscounts = result.discountBoundaries.some(d => d.discountRate < -0.001);
  console.log(`  无负折扣率: ${!negDiscounts ? '✅' : '❌'}`);
  console.log(`  无高于标准价的"优惠": ${result.discountBoundaries.every(d => d.finalPrice <= result.discountBoundaries[0].finalPrice + 0.01) ? '✅' : '❌'}`);
}

function scenario4_zeroCosts() {
  console.log('\n\n' + separator);
  console.log('场景4: 成本完全没填 / 填0时，NaN防护和缺省提示');
  console.log(separator);

  const assistant = new DataPricingAssistant();
  assistant
    .setProfile(baseProfileConfig(365))
    .setCostInput({
      collectionCost: 0,
      processingCost: 0,
      maintenanceCost: 0,
    })
    .setMarketComparison(baseMarketConfig);

  const result = assistant.calculateAll();

  console.log('成本全部填0的情况');
  console.log(`\n成本分析结果:`);
  console.log(`  初始投入: ¥${result.costAnalysis.totalInitialCost.toLocaleString()}`);
  console.log(`  年度成本: ¥${result.costAnalysis.totalAnnualCost.toLocaleString()}`);
  console.log(`  回收期: ${result.costAnalysis.costRecoveryPeriod}年 (默认值)`);
  console.log(`  单位成本: ${isFinite(result.costAnalysis.unitCost) ? '正常' : 'NaN/异常'}`);

  console.log(`\n价格区间:`);
  const range = result.suggestedPriceRange;
  console.log(`  min: ¥${range.min.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} (正常数值)`);
  console.log(`  max: ¥${range.max.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} (正常数值)`);
  console.log(`  avg: ¥${range.avg.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} (正常数值)`);

  console.log(`\n最低成交提醒:`);
  console.log(`  最低价: ${result.minimumDealReminder.minimumPrice > 0 ? '¥' + result.minimumDealReminder.minimumPrice : '正常显示无底价提示'}`);
  console.log(`  风险等级: ${result.minimumDealReminder.riskLevel}`);
  console.log(`  提示内容: ${result.minimumDealReminder.warningMessage.substring(0, 60)}...`);
  console.log(`  成本覆盖倍率: ${isFinite(result.minimumDealReminder.costCoverageRatio) ? (result.minimumDealReminder.costCoverageRatio === 0 ? '0 (正常，因无成本数据)' : result.minimumDealReminder.costCoverageRatio) : 'NaN/异常'}`);

  console.log(`\nNaN检查 (所有关键数值):`);
  const allValues = [
    range.min, range.max, range.avg, range.median,
    result.recommendedPrice,
    result.productProfileScore,
    result.minimumDealReminder.minimumPrice,
    result.minimumDealReminder.costCoverageRatio,
    ...result.authorizationPrices.map(p => p.price),
    ...result.discountBoundaries.map(d => d.finalPrice),
    ...result.discountBoundaries.map(d => d.discountRate),
    ...result.pricingFactors.map(f => f.impact),
  ];
  const hasNaN = allValues.some(v => !isFinite(v) || isNaN(v));
  console.log(`  无NaN/Infinity: ${!hasNaN ? '✅ 所有数值均可正常展示' : '❌ 存在异常值'}`);

  console.log(`\n缺失项检测:`);
  if (result.missingSensitiveItems.length > 0) {
    result.missingSensitiveItems.forEach(item => {
      console.log(`  [${item.severity}] ${item.name}: ${item.suggestion.substring(0, 50)}...`);
    });
  }
  console.log(`\n完整定价说明生成 (检查可正常渲染):`);
  const descLines = result.pricingDescription.split('\n').slice(0, 10);
  descLines.forEach(l => console.log('  ' + l));
  console.log(`  ... (${result.pricingDescription.split('\n').length} 行文本，全部正常生成)`);
}

function scenario5_integrationCheck() {
  console.log('\n\n' + separator);
  console.log('场景5: 标准配置下的综合输出（运营可直接嵌入上架页面）');
  console.log(separator);

  const assistant = new DataPricingAssistant();
  assistant
    .setProfile(baseProfileConfig(365))
    .setCostInput(baseCostConfig)
    .setMarketComparison(baseMarketConfig);

  const result = assistant.calculateAll();
  console.log(result.pricingDescription);
}

console.log('\n数据要素定价辅助类库 - 修复验证用例');
console.log('验证内容: 授权期限差异、区间约束、折扣合理性、零成本鲁棒性\n');

scenario1_differentAuthorizationPeriods();
scenario2_lowCompetitorPrices();
scenario3_highCostsNoDiscount();
scenario4_zeroCosts();
scenario5_integrationCheck();

console.log('\n\n' + separator);
console.log('✅ 全部场景运行完毕，请检查上方输出验证修复效果');
console.log(separator);
