import { DataPricingAssistant } from '../src';

function example() {
  const assistant = new DataPricingAssistant();

  assistant.setProfile({
    dataScale: 5000000,
    updateFrequency: 'daily',
    coverageRegion: 'national',
    usageRestriction: 'internalUse',
    qualityScore: 82,
    authorizationPeriod: 365,
    dataCategory: '消费行为数据',
    dataFormat: '结构化数据表',
  });

  assistant.setCostInput({
    collectionCost: 800000,
    processingCost: 350000,
    maintenanceCost: 150000,
    storageCost: 50000,
    otherCosts: 30000,
    annualDepreciationRate: 0.25,
  });

  assistant.setMarketComparison({
    similarProductPrices: [
      {
        id: 'comp-001',
        name: '竞品A-全国消费数据',
        price: 280000,
        similarityScore: 85,
        dataScale: 4000000,
        qualityScore: 78,
      },
      {
        id: 'comp-002',
        name: '竞品B-用户画像数据',
        price: 320000,
        similarityScore: 72,
        dataScale: 8000000,
        qualityScore: 85,
      },
      {
        id: 'comp-003',
        name: '竞品C-基础行为数据',
        price: 180000,
        similarityScore: 60,
        dataScale: 2000000,
        qualityScore: 65,
      },
    ],
  });

  console.log('=== 数据要素定价辅助类库使用示例 ===\n');

  console.log('--- 1. 产品画像分析 ---');
  const profileResult = assistant.analyzeProfile();
  console.log(`画像评分: ${profileResult.profileScore.toFixed(1)}/100`);
  console.log(`产品等级: ${profileResult.level}`);
  console.log('价值标签:', profileResult.valueIndicators.join('、'));
  console.log('');

  console.log('--- 2. 成本分析 ---');
  const costResult = assistant.analyzeCost();
  console.log(`初始投入总成本: ¥${costResult.totalInitialCost.toLocaleString()}`);
  console.log(`年度成本: ¥${costResult.totalAnnualCost.toLocaleString()}`);
  console.log(`预计回收期: ${costResult.costRecoveryPeriod}年`);
  console.log('');

  console.log('--- 3. 市场比较 ---');
  const marketResult = assistant.analyzeMarket();
  console.log(`竞品数量: ${marketResult.competitorCount}个`);
  console.log(`市场定位: ${marketResult.marketPosition}`);
  console.log(`价格竞争力: ${marketResult.priceCompetitiveness.toFixed(1)}分`);
  console.log('');

  console.log('--- 4. 价格区间计算 ---');
  const priceRange = assistant.calculatePrice();
  console.log(`建议价格区间: ¥${priceRange.min.toLocaleString()} - ¥${priceRange.max.toLocaleString()}`);
  console.log(`推荐定价: ¥${priceRange.avg.toLocaleString()}`);
  console.log('');

  console.log('--- 5. 定价影响因素 (Top 5) ---');
  const factors = assistant.getPricingFactors();
  factors.slice(0, 5).forEach((f, i) => {
    console.log(`${i + 1}. ${f.name}: 影响度${f.impact}分 - ${f.description}`);
  });
  console.log('');

  console.log('--- 6. 折扣边界 ---');
  const discounts = assistant.getDiscountBoundaries();
  discounts.forEach((d) => {
    const levelNames: Record<string, string> = {
      standard: '标准价',
      volume: '批量优惠',
      strategic: '战略合作',
      floor: '底价',
    };
    console.log(`  ${levelNames[d.level]}: ${(d.discountRate * 100).toFixed(0)}%折扣，¥${d.finalPrice.toLocaleString()}`);
  });
  console.log('');

  console.log('--- 7. 最低成交提醒 ---');
  const reminder = assistant.getMinimumDealReminder();
  console.log(`最低成交价: ¥${reminder.minimumPrice.toLocaleString()}`);
  console.log(`风险等级: ${reminder.riskLevel}`);
  console.log(`提醒: ${reminder.warningMessage}`);
  console.log('');

  console.log('--- 8. 不同授权方式报价 ---');
  const authPrices = assistant.getAuthorizationPrices();
  authPrices.forEach((p) => {
    const typeNames: Record<string, string> = {
      monthly: '月度订阅',
      annual: '年度授权',
      oneTime: '一次性买断',
      perpetual: '永久授权',
      enterprise: '企业级授权',
    };
    console.log(`  ${typeNames[p.type]}: ¥${p.price.toLocaleString()}`);
    console.log(`    ${p.description}`);
  });
  console.log('');

  console.log('--- 9. 完整定价说明 (文本格式) ---');
  const description = assistant.generateDescription({ format: 'text', includeDetails: true });
  console.log(description);
  console.log('');

  console.log('--- 10. 敏感项缺失检测 ---');
  const missingItems = assistant.getMissingSensitiveItems();
  if (missingItems.length === 0) {
    console.log('  所有敏感项已完整填写');
  } else {
    missingItems.forEach((item) => {
      console.log(`  [${item.severity}] ${item.name}: ${item.suggestion}`);
    });
  }

  console.log('\n=== 示例运行结束 ===');
}

example();
