# مصفوفة الصلاحيات — النتيجة الفعلية (2026-12-10)

مقيسة على Staging بـ `supabase/staging-checks/permissions_matrix.sql` (معاملة واحدة تُلغى بالكامل، بلا حسابات دخول). الوضع (أ): الموظف بهويته. الوضع (ب): جهاز بحساب المالك والموظف داخل بالـ PIN.

✅ سماح · ⛔ منع · ⚠️ خطأ (بنصّه)

### الوضع (أ) — الموظف بهويته

| الإجراء | owner | accountant | admin | branch_manager | cashier | cashier+override | custom:senior_cashier | manager | tailor | warehouse_manager |
|---|---|---|---|---|---|---|---|---|---|---|
| إنشاء طلب `orders.create` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل طلب `orders.edit` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| تغيير حالة طلب `orders.update_status` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| استلام دفعة `order.payment` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| بيع POS `pos.sale` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| بيع POS بخصم `pos.discount` | ✅ | ⛔ | ✅ | ✅ | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| البيع يُنسب للموظف نفسه `pos.sale_attributed_to_actor` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| مرتجع `action.refund` | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| حذف طلب `orders.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| حذف عميل `customers.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| حذف صنف `inventory.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إضافة عميل `customers.create` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل عميل `customers.edit` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| إضافة صنف `inventory.create` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تعديل صنف `inventory.edit` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| اعتماد جرد `inventory.reconcile` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تحويل مخزون `inventory.transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إغلاق وردية (ورديته) `shifts.close` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| قراءة الملخص المالي `read.financial_summary` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| مبالغ اللوحة `read.dashboard_money` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| صفحة العملاء `read.customers_page` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| إضافة موظف `staff.create` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| تعديل صلاحيات `staff.permissions` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| إضافة مورد `suppliers.manage` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سند صرف لمورد `supplier.payment` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| طلب اشتراك (الفوترة) `settings.billing` | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| تعديل إعدادات المحل مباشرة `settings.direct_edit` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| تعديل الرقم الضريبي مباشرة `settings.direct_tax` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| حفظ مقاسات من نموذج الطلب `customers.save_measurements` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل عميل محل آخر `isolation.other_shop_customer_edit` | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| إضافة دفعة مباشرة (الدوال فقط) `payments.insert_direct` | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| إضافة متغير `variants.insert` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تعديل سعر متغير `variants.update_price` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| حذف متغير `variants.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| مرتجع مورد `purchase_returns.insert` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سطر مرتجع مورد `purchase_return_items.insert` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| قيد مخزون `stock_ledger.insert` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سطر جرد `inventory_reconciliations.insert` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سطر في سجل الطلب `order_history.insert` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| حذف مخزون فرع `branch_inventory.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إلغاء طلب (بلا مدفوع) `cancel_order` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| تسليم جزئي `record_partial_delivery` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| إيصال تسليم `record_delivery_receipt` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| رجع للتعديل `record_order_alteration` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ⛔ | ⛔ |
| إقفال تعديل `finish_order_alteration` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ⛔ | ⛔ |
| طلب اعتماد التصميم `request_design_approval` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تجاوز اعتماد التصميم `override_design_approval` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| صور الطلب `set_order_images` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| وسوم صور الطلب `set_order_image_tags` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| رابط المقاسات `issue_measurements_link` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| إلغاء رابط المقاسات `revoke_measurements_link` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| تحويل عرض لطلب `convert_quote_to_order` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل طلب تفصيل `update_tailoring_order` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| إصدار فاتورة ضريبية `issue_tax_invoice_for_order` | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| إشعار دائن `issue_credit_note` | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| إيداع في وردية موظف آخر `record_cash_movement` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| سند شراء `create_purchase_order` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| اعتماد سند شراء `confirm_purchase_order` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| رصيد افتتاحي `record_opening_balance` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تحويل لبواقي `convert_to_remnant` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إضافة رول `add_stock_roll` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| فك وتحويل وحدات `record_uom_conversion` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| شحن تحويل `ship_stock_transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| استلام تحويل `receive_stock_transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| رفض تحويل `reject_stock_transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إعدادات واتساب `save_whatsapp_settings` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| قوالب واتساب `save_whatsapp_templates` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| قراءات الفلوس `report_money_readings` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| قراءات الطلبات المفتوحة `report_open_order_readings` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ⛔ | ⛔ |
| تنبيهات اللوحة `report_attention` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| «تم التجهيز» لمحل آخر `mark_setup.other_shop` | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |

### الوضع (ب) — جهاز المالك + الموظف بالـ PIN

| الإجراء | owner | accountant | admin | branch_manager | cashier | cashier+override | custom:senior_cashier | manager | tailor | warehouse_manager |
|---|---|---|---|---|---|---|---|---|---|---|
| إنشاء طلب `orders.create` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل طلب `orders.edit` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| تغيير حالة طلب `orders.update_status` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| استلام دفعة `order.payment` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| بيع POS `pos.sale` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| بيع POS بخصم `pos.discount` | ✅ | ⛔ | ✅ | ✅ | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| البيع يُنسب للموظف نفسه `pos.sale_attributed_to_actor` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| مرتجع `action.refund` | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| حذف طلب `orders.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| حذف عميل `customers.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| حذف صنف `inventory.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إضافة عميل `customers.create` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل عميل `customers.edit` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| إضافة صنف `inventory.create` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تعديل صنف `inventory.edit` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| اعتماد جرد `inventory.reconcile` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تحويل مخزون `inventory.transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إغلاق وردية (ورديته) `shifts.close` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| قراءة الملخص المالي `read.financial_summary` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| مبالغ اللوحة `read.dashboard_money` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| صفحة العملاء `read.customers_page` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| إضافة موظف `staff.create` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| تعديل صلاحيات `staff.permissions` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| إضافة مورد `suppliers.manage` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سند صرف لمورد `supplier.payment` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| طلب اشتراك (الفوترة) `settings.billing` | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| تعديل إعدادات المحل مباشرة `settings.direct_edit` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| تعديل الرقم الضريبي مباشرة `settings.direct_tax` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| حفظ مقاسات من نموذج الطلب `customers.save_measurements` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل عميل محل آخر `isolation.other_shop_customer_edit` | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| إضافة دفعة مباشرة (الدوال فقط) `payments.insert_direct` | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| إضافة متغير `variants.insert` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تعديل سعر متغير `variants.update_price` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| حذف متغير `variants.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| مرتجع مورد `purchase_returns.insert` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سطر مرتجع مورد `purchase_return_items.insert` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| قيد مخزون `stock_ledger.insert` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سطر جرد `inventory_reconciliations.insert` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| سطر في سجل الطلب `order_history.insert` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| حذف مخزون فرع `branch_inventory.delete` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إلغاء طلب (بلا مدفوع) `cancel_order` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| تسليم جزئي `record_partial_delivery` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| إيصال تسليم `record_delivery_receipt` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ |
| رجع للتعديل `record_order_alteration` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ⛔ | ⛔ |
| إقفال تعديل `finish_order_alteration` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ⛔ | ⛔ |
| طلب اعتماد التصميم `request_design_approval` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تجاوز اعتماد التصميم `override_design_approval` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| صور الطلب `set_order_images` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| وسوم صور الطلب `set_order_image_tags` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| رابط المقاسات `issue_measurements_link` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| إلغاء رابط المقاسات `revoke_measurements_link` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| تحويل عرض لطلب `convert_quote_to_order` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| تعديل طلب تفصيل `update_tailoring_order` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| إصدار فاتورة ضريبية `issue_tax_invoice_for_order` | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| إشعار دائن `issue_credit_note` | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| إيداع في وردية موظف آخر `record_cash_movement` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ |
| سند شراء `create_purchase_order` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| اعتماد سند شراء `confirm_purchase_order` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| رصيد افتتاحي `record_opening_balance` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| تحويل لبواقي `convert_to_remnant` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إضافة رول `add_stock_roll` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| فك وتحويل وحدات `record_uom_conversion` | ✅ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| شحن تحويل `ship_stock_transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| استلام تحويل `receive_stock_transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| رفض تحويل `reject_stock_transfer` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| إعدادات واتساب `save_whatsapp_settings` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| قوالب واتساب `save_whatsapp_templates` | ✅ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| قراءات الفلوس `report_money_readings` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ✅ |
| قراءات الطلبات المفتوحة `report_open_order_readings` | ✅ | ⛔ | ✅ | ✅ | ✅ | ✅ | ⛔ | ✅ | ⛔ | ⛔ |
| تنبيهات اللوحة `report_attention` | ✅ | ✅ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ |
| «تم التجهيز» لمحل آخر `mark_setup.other_shop` | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |

## الفرق عن المتوقع (0 خانة)

| الوضع | الموظف | الإجراء | المتوقع | الفعلي |
|---|---|---|---|---|

