import { useState, useEffect, useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from "recharts";
import { History, Warehouse, Tag, TrendingUp, Clock } from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { useTranslation } from "react-i18next";
import { localeOf, useDirection } from "../../lib/direction";
import { cn } from "../../lib/utils";
import { ResponsiveTable } from "../ui/ResponsiveTable";
import { isLengthItem } from "../../utils/itemUnits";

const InventoryReports = ({ tenantId, items, branches, branchStock }: any) => {
  const { t } = useTranslation();
  const { isRtl } = useDirection();
  const [ledgerData, setLedgerData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [daysRange, setDaysRange] = useState<7 | 30>(30);

  useEffect(() => {
    if (!tenantId) return;

    const fetchLedger = async () => {
      setLoading(true);
      try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const { data, error } = await supabase
          .from("stock_ledger")
          .select("*")
          .eq("tenant_id", tenantId)
          .gte("created_at", thirtyDaysAgo.toISOString())
          .order("created_at", { ascending: true });

        if (!error && data) {
          setLedgerData(data);
        }
      } catch (err) {
        console.error("Error fetching stock ledger in InventoryReports:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchLedger();
  }, [tenantId]);

  // Generate dynamic 7 or 30 days stock movement trend data
  const trendData = useMemo(() => {
    const dates: string[] = [];
    const map = new Map<string, number>();

    // Generate last N days
    for (let i = daysRange - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      dates.push(dateStr);
      map.set(dateStr, 0);
    }

    // Accumulate ledger changes per date
    ledgerData.forEach((entry) => {
      const dateStr = entry.created_at ? entry.created_at.split("T")[0] : "";
      if (map.has(dateStr)) {
        map.set(dateStr, map.get(dateStr)! + (entry.change || 0));
      }
    });

    // Format for Recharts
    return dates.map((date) => ({
      date: new Date(date).toLocaleDateString(localeOf(), {
        day: "numeric",
        month: "short",
      }),
      change: map.get(date) || 0,
    }));
  }, [ledgerData, daysRange, isRtl]);

  const filteredLedgerData = useMemo(() => {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() - daysRange);
    return ledgerData.filter((entry) => new Date(entry.created_at) >= limitDate);
  }, [ledgerData, daysRange]);

  const categoryData = [
    {
      name: t("inventory.category_fabric"),
      value: items.filter((i: any) => isLengthItem(i)).length,
    },
    {
      name: t("inventory.category_thread"),
      value: items.filter((i: any) => i.category === "thread").length,
    },
    {
      name: t("inventory.category_button"),
      value: items.filter((i: any) => i.category === "button").length,
    },
    {
      name: t("inventory.category_lining"),
      value: items.filter((i: any) => i.category === "lining").length,
    },
    {
      name: t("inventory.category_ready_made"),
      value: items.filter((i: any) => i.category === "ready_made").length,
    },
  ];

  const stockByBranch = branches.map((b: any) => ({
    name: b.name,
    stock: Object.values(branchStock)
      .flat()
      .filter((s: any) => s.branchId === b.id)
      .reduce((sum: number, s: any) => sum + s.quantity, 0),
  }));

  const COLORS = ["var(--brand)", "var(--success)", "var(--warning)", "var(--danger)", "#8B5CF6"];

  return (
    <div className="space-y-8">
      {/* Stock Movement Trend */}
      <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
        <div className="flex flex-col main-640:flex-row main-640:items-center justify-between gap-4 mb-8">
          <h3 className="text-xl font-black text-content flex items-center gap-3">
            <TrendingUp className="text-brand" />
            {t("inventory.stock_movement_trend")}
          </h3>
          
          <div className="flex items-center gap-2 bg-surface-muted p-1 rounded-2xl border border-border self-start main-640:self-auto">
            <button
              onClick={() => setDaysRange(7)}
              className={cn(
                "px-4 py-1.5 rounded-xl text-sm font-black transition-all",
                daysRange === 7
                  ? "bg-brand text-white shadow-sm"
                  : "text-content-muted hover:text-content"
              )}
            >
              {t("common.7_days", "7 أيام")}
            </button>
            <button
              onClick={() => setDaysRange(30)}
              className={cn(
                "px-4 py-1.5 rounded-xl text-sm font-black transition-all",
                daysRange === 30
                  ? "bg-brand text-white shadow-sm"
                  : "text-content-muted hover:text-content"
              )}
            >
              {t("common.30_days", "30 يوم")}
            </button>
          </div>
        </div>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--border)"
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 14, fontWeight: 700 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 14, fontWeight: 700 }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "1rem",
                  border: "none",
                  boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                }}
              />
              <Line
                type="monotone"
                dataKey="change"
                stroke="var(--brand)"
                strokeWidth={4}
                dot={{ r: 6, fill: "var(--brand)" }}
                activeDot={{ r: 8 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 main-900:grid-cols-2 gap-8">
        {/* Stock by Category */}
        <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
          <h3 className="text-xl font-black text-content mb-8 flex items-center gap-3">
            <Tag className="text-brand" />
            {t("inventory.stock_by_category")}
          </h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {categoryData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={COLORS[index % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            {categoryData.map((entry, index) => (
              <div key={entry.name} className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                />
                <span className="text-sm font-bold text-content-muted">
                  {entry.name}: {entry.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Stock by Branch */}
        <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
          <h3 className="text-xl font-black text-content mb-8 flex items-center gap-3">
            <Warehouse className="text-brand" />
            {t("inventory.stock_by_location")}
          </h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockByBranch}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 14, fontWeight: 700 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 14, fontWeight: 700 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "1rem",
                    border: "none",
                    boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
                  }}
                  cursor={{ fill: "rgba(15, 110, 150, 0.05)" }}
                />
                <Bar
                  dataKey="stock"
                  fill="var(--brand)"
                  radius={[8, 8, 0, 0]}
                  barSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Audit Trail */}
      <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <h3 className="text-xl font-black text-content flex items-center gap-3">
            <History className="text-brand" />
            {t("inventory.audit_trail")}
          </h3>
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Clock className="animate-spin text-brand shrink-0" size={24} />
          </div>
        ) : filteredLedgerData.length === 0 ? (
          <div className="space-y-4">
            <p className="text-content-muted font-medium text-center py-12 bg-surface-muted rounded-3xl border-2 border-dashed border-border">
              {t("inventory.no_audit_trail_yet", "لا توجد حركات مخزون مسجلة بعد")}
            </p>
          </div>
        ) : (
          <div className="rounded-3xl border border-border overflow-hidden">
            <ResponsiveTable
              breakpoint="sm"
              cards={[...filteredLedgerData].reverse().slice(0, 30).map((ledger: any) => {
                const item = items.find((i: any) => i.id === ledger.item_id);
                const branch = branches.find((b: any) => b.id === ledger.branch_id);
                return (
                  <div key={ledger.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-content">{item?.name || ledger.item_name || t("common.unknown")}</div>
                        <div className="text-sm text-content-muted font-medium mt-0.5">{branch?.name || t("common.unknown")}</div>
                      </div>
                      <span className={`shrink-0 px-3 py-1 rounded-lg text-sm font-black ${ledger.change > 0 ? 'bg-success/10 text-success' : ledger.change < 0 ? 'bg-danger/10 text-danger' : 'bg-content-muted/10 text-content-muted'}`}>
                        {ledger.change > 0 ? '+' : ''}{ledger.change}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-sm text-content-muted font-medium">
                      <span>
                        {ledger.type === "addition"
                          ? t("inventory.addition", "إضافة")
                          : ledger.type === "adjustment"
                          ? t("inventory.adjustment", "تسوية")
                          : ledger.type}
                        {" • "}
                        {ledger.staff_name || "—"}
                      </span>
                      <span>
                        {new Date(ledger.created_at).toLocaleString(localeOf(), {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit"
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
              table={
                <table className="w-full text-right min-w-max">
                  <thead className="bg-surface-muted text-content-muted text-sm border-b border-border">
                    <tr>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("common.date")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("inventory.item_name")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("inventory.branch")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("reconciliation.difference")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("inventory.type")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("reconciliation.reconciled_by")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {[...filteredLedgerData].reverse().slice(0, 30).map((ledger: any) => {
                      const item = items.find((i: any) => i.id === ledger.item_id);
                      const branch = branches.find((b: any) => b.id === ledger.branch_id);
                      return (
                        <tr key={ledger.id} className="hover:bg-surface-muted transition-colors group">
                          <td className="px-6 py-4 text-sm text-content-muted font-medium">
                            {new Date(ledger.created_at).toLocaleString(localeOf(), {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit"
                            })}
                          </td>
                          <td className="px-6 py-4 font-bold text-content">{item?.name || ledger.item_name || t("common.unknown")}</td>
                          <td className="px-6 py-4 text-sm font-bold text-content-muted">{branch?.name || t("common.unknown")}</td>
                          <td className="px-6 py-4">
                            <span className={`px-3 py-1 rounded-lg text-sm font-black ${ledger.change > 0 ? 'bg-success/10 text-success' : ledger.change < 0 ? 'bg-danger/10 text-danger' : 'bg-content-muted/10 text-content-muted'}`}>
                              {ledger.change > 0 ? '+' : ''}{ledger.change}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-content-muted font-medium">
                            {ledger.type === "addition"
                              ? t("inventory.addition", "إضافة")
                              : ledger.type === "adjustment"
                              ? t("inventory.adjustment", "تسوية")
                              : ledger.type}
                          </td>
                          <td className="px-6 py-4 text-sm text-content-muted font-medium">{ledger.staff_name || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              }
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default InventoryReports;
