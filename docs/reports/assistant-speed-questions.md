# مساعد سين: الأسئلة العشرين الثابتة للقياس

`seen-assistant-speed-task.md`، المرحلة 0. نفس الأسئلة، بنفس الكلمات، في كل قياس قبل وبعد. تنسأل على staging من حساب صاحب محل التجربة، كل سؤال في محادثة جديدة.

الأداة المتوقعة مكتوبة جنب كل سؤال. النموذج هو اللي يختار، فلو اختار غيرها ينكتب في التقرير.

## بدون بيانات (5)

1. كيف أضيف موظف جديد؟
2. وش الفرق بين الفاتورة الضريبية المبسطة وفاتورة المنشآت؟
3. كيف أطبع فاتورة طلب؟
4. وين أغيّر بيانات المحل؟
5. كيف أسجل مقاسات عميل؟

## بأداة واحدة (10)

6. كم مبيعات اليوم؟ (`getSalesSummary`)
7. وش الطلبات المتأخرة؟ (`getPendingOrders`)
8. وش الأصناف اللي قربت تخلص؟ (`getLowStockAlerts`)
9. وش أكثر الأصناف مبيعاً هالشهر؟ (`getTopSellingItems`)
10. كم عدد العملاء الجدد هالشهر؟ (`getCustomerStats`)
11. وش حالة المخزون؟ (`getInventoryStatus`)
12. كم إيرادات هالشهر؟ (`getRevenueReport`)
13. وش تقرير إقفال اليوم؟ (`getDailyClosingReport`)
14. كم علينا للموردين؟ (`getSupplierBalance`)
15. وش آخر الفواتير؟ (`searchInvoices`)

## بأداتين أو أكثر (5)

16. قارن مبيعات هالشهر بالشهر الماضي. (`comparePeriods`، وغالباً `getSalesSummary`)
17. أعطني ملخص اليوم: المبيعات والطلبات المتأخرة والنواقص. (`getSalesSummary` و`getPendingOrders` و`getLowStockAlerts`)
18. وش أكثر صنف مبيعاً، وكم باقي منه في المخزون؟ (`getTopSellingItems` و`getInventoryStatus`)
19. كم الإيرادات هالشهر، وكم علينا للموردين؟ (`getRevenueReport` و`getSupplierBalance`)
20. كم طلب متأخر، وكم مبيعات اليوم؟ (`getPendingOrders` و`getSalesSummary`)
