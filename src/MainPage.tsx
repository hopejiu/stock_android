import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  makeStyles,
  tokens,
  Title1,
  Text,
  Button,
  Input,
  Tag,
  ProgressBar,
  Card,
  Spinner,
  Tooltip,
  Toaster,
  Toast,
  ToastTitle,
  useToastController,
} from "@fluentui/react-components";
import {
  ArrowSync20Regular,
  Add20Regular,
  Calendar20Regular,
  DismissCircle20Regular,
  Search20Regular,
} from "@fluentui/react-icons";
import type { Stock, StockDivide, DividendDisplay } from "./types";
import * as db from "./api/tauri";
import { fetchDividends } from "./api/eastmoney";
import { StockPanel } from "./StockPanel";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    overflow: "hidden",
    background: tokens.colorNeutralBackground2,
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 16px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    background: tokens.colorNeutralBackground1,
  },
  headerActions: {
    display: "flex",
    gap: "8px",
    alignItems: "center",
  },
  scrollArea: {
    flex: 1,
    overflowY: "auto",
    padding: "12px 12px 96px", // 底部留白给固定操作栏
    WebkitOverflowScrolling: "touch",
  },
  filterCard: {
    padding: "16px",
    marginBottom: "20px",
  },
  statsCard: {
    width: "100%",
    padding: "16px",
  },
  statsHeader: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginBottom: "12px",
  },
  statsRowInner: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "10px 0",
    ":not(:last-child)": {
      borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    },
  },
  dividendCard: {
    marginBottom: "8px",
    padding: "14px 16px",
  },
  upcomingCard: {
    marginBottom: "8px",
    padding: "14px 16px",
    borderLeft: `4px solid ${tokens.colorPaletteDarkOrangeBorderActive}`,
  },
  dividendBody: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
  },
  dividendInfo: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    minWidth: 0,
  },
  dividendAmount: {
    textAlign: "right",
    flexShrink: 0,
  },
  dateFilterRow: {
    marginTop: "8px",
  },
  statsYearValue: {
    color: tokens.colorBrandForeground1,
    fontSize: "16px",
    fontWeight: "bold",
  },
  dividendAmountValue: {
    fontSize: "18px",
    color: tokens.colorBrandForeground1,
    fontWeight: "bold",
  },
  dividendShares: {
    color: tokens.colorNeutralForeground4,
    display: "block",
    fontSize: "12px",
  },
  emptyIcon: {
    fontSize: "48px",
  },
  loadingOverlay: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    padding: "40px",
  },
  emptyState: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    padding: "60px 20px",
    color: tokens.colorNeutralForeground3,
  },
  clearBtn: {
    color: tokens.colorPaletteRedForeground1,
  },
  // 底部固定操作栏（安卓触摸友好）
  bottomBar: {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    display: "flex",
    gap: "8px",
    padding: "10px 12px",
    paddingBottom: "calc(10px + env(safe-area-inset-bottom))",
    background: tokens.colorNeutralBackground1,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
    zIndex: 20,
  },
  bottomBtn: {
    flex: 1,
    minHeight: "48px",
  },
});

export function MainPage() {
  const styles = useStyles();
  const toasterId = "main-toaster";
  const { dispatchToast } = useToastController(toasterId);

  const notify = useCallback(
    (title: string, intent: "success" | "error" | "info" = "info") => {
      dispatchToast(
        <Toast>
          <ToastTitle>{title}</ToastTitle>
        </Toast>,
        { intent, timeout: 2000 }
      );
    },
    [dispatchToast]
  );

  // Data
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [dividends, setDividends] = useState<StockDivide[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });

  // Panel
  const [panelOpen, setPanelOpen] = useState(false);

  // Filters
  const [selectedStockIds, setSelectedStockIds] = useState<number[]>([]);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [activePreset, setActivePreset] = useState<'1year' | '3year' | null>(null);
  const [filterOpen, setFilterOpen] = useState(true);
  const [statsOpen, setStatsOpen] = useState(true);

  const renderRef = useRef(0);
  console.warn('[MainPage] render', ++renderRef.current, { activePreset, filterOpen });

  // ── Load data ──

  const loadData = useCallback(async () => {
    try {
      const [st, dv] = await Promise.all([db.getStocks(), db.getDividends()]);
      setStocks(st);
      setDividends(dv);
    } catch (e) {
      console.error("load data error", e);
    }
  }, []);

  const loadFilter = useCallback(async () => {
    try {
      const settings = await db.getFilterSettings();
      if (settings) {
        setSelectedStockIds(settings.selected_stock_ids);
        setStartDate(settings.start_date ?? "");
        setEndDate(settings.end_date ?? "");
      } else {
        // Default: last year
        const d = new Date();
        d.setFullYear(d.getFullYear() - 1);
        setStartDate(d.toISOString().slice(0, 10));
        setEndDate(new Date().toISOString().slice(0, 10));
      }
    } catch {
      // ignore
    }
  }, []);

  // Initial load
  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([loadData(), loadFilter()]);
      setLoading(false);
    })();
  }, []);

  // ── Refresh dividends from API ──

  const refreshData = useCallback(async (force = false) => {
    if (stocks.length === 0) {
      dispatchToast(
        <Toast>
          <ToastTitle>暂无股票，请先添加</ToastTitle>
        </Toast>,
        { intent: "info", toastId: "no-stocks" }
      );
      return;
    }

    setRefreshing(true);
    setProgress({ current: 0, total: stocks.length });

    const before = Date.now() - 12 * 60 * 60 * 1000; // 12h ago

    for (let i = 0; i < stocks.length; i++) {
      const st = stocks[i];
      const lastQueryTime = new Date(st.last_query.replace(" ", "T")).getTime();
      const isStale = force || isNaN(lastQueryTime) || lastQueryTime < before;

      if (isStale) {
        try {
          const items = await fetchDividends(st.code);
          const newLastQuery = new Date().toISOString().replace("T", " ").slice(0, 19);
          if (st.id != null) {
            await db.replaceDividends(
              st.id,
              items.map((item) => ({
                stock_id: st.id!,
                notice_date: item.noticeDate,
                pay_date: item.payDate,
                pay_amount: item.payAmount,
              })),
              newLastQuery
            );
          }
        } catch (e) {
          console.error(`fetch dividends failed for ${st.code}`, e);
        }
      }

      setProgress({ current: i + 1, total: stocks.length });
    }

    await loadData();
    setRefreshing(false);
  }, [stocks, dispatchToast]);

  // ── Compute joined dividends ──

  const stockMap = useMemo(() => {
    const map = new Map<number, Stock>();
    for (const s of stocks) {
      if (s.id != null) map.set(s.id, s);
    }
    return map;
  }, [stocks]);

  // ── Split dividends into upcoming (no known pay date) and paid ──

  const isUpcoming = (d: { pay_date: string }) =>
    d.pay_date === "" || d.pay_date === "1900-01-01";

  const baseDividends = useMemo((): DividendDisplay[] => {
    return dividends
      .map((d) => {
        const stock = stockMap.get(d.stock_id);
        return {
          id: d.id,
          stock_id: d.stock_id,
          stock_name: stock?.name ?? "未知",
          stock_code: stock?.code ?? "",
          stock_cnt: stock?.cnt ?? 0,
          notice_date: d.notice_date,
          pay_date: d.pay_date,
          pay_amount: d.pay_amount,
          total_amount: (stock?.cnt ?? 1) * d.pay_amount,
        };
      })
      .filter((d) => stockMap.has(d.stock_id)); // Remove orphans
  }, [dividends, stockMap]);

  const upcomingDividends = useMemo(
    () =>
      baseDividends
        .filter((d) => isUpcoming(d))
        .sort((a, b) => b.notice_date.localeCompare(a.notice_date)),
    [baseDividends],
  );

  const paidDividends = useMemo(
    () =>
      baseDividends
        .filter((d) => !isUpcoming(d))
        .sort((a, b) => b.pay_date.localeCompare(a.pay_date)),
    [baseDividends],
  );

  const filteredDividends = useMemo((): DividendDisplay[] => {
    let list = paidDividends;
    if (selectedStockIds.length > 0) {
      list = list.filter((d) => selectedStockIds.includes(d.stock_id));
    }
    if (startDate) {
      list = list.filter((d) => d.pay_date >= startDate);
    }
    if (endDate) {
      list = list.filter((d) => d.pay_date <= endDate);
    }
    return list;
  }, [paidDividends, selectedStockIds, startDate, endDate]);

  // ── Yearly stats (from paid dividends only, not filtered) ──

  const yearlyStats = useMemo(() => {
    const years: Record<number, number> = {};
    const now = new Date().getFullYear();
    for (let y = now; y >= now - 2; y--) years[y] = 0;
    for (const d of paidDividends) {
      const year = parseInt(d.pay_date.slice(0, 4), 10);
      if (year in years) {
        years[year] += d.total_amount;
      }
    }
    return Object.entries(years)
      .map(([y, v]) => ({ year: parseInt(y), amount: v }))
      .sort((a, b) => b.year - a.year);
  }, [paidDividends]);

  // ── Filter persistence ──

  const persistFilter = useCallback(
    async (stockIds: number[], sDate: string, eDate: string) => {
      try {
        await db.saveFilterSettings({
          selected_stock_ids: stockIds,
          start_date: sDate || null,
          end_date: eDate || null,
        });
      } catch {
        // ignore
      }
    },
    []
  );

  const handleStockFilterChange = useCallback(
    (ids: number[]) => {
      setSelectedStockIds(ids);
      persistFilter(ids, startDate, endDate);
    },
    [startDate, endDate]
  );

  const handleStartDateChange = useCallback(
    (d: string) => {
      setStartDate(d);
      setActivePreset(null);
      persistFilter(selectedStockIds, d, endDate);
    },
    [selectedStockIds, endDate]
  );

  const handleEndDateChange = useCallback(
    (d: string) => {
      setEndDate(d);
      setActivePreset(null);
      persistFilter(selectedStockIds, startDate, d);
    },
    [selectedStockIds, startDate]
  );

  const clearFilters = useCallback(() => {
    setSelectedStockIds([]);
    setStartDate("");
    setEndDate("");
    setActivePreset(null);
    persistFilter([], "", "");
  }, []);

  const setPresetDate = useCallback(
    (years: number) => {
      const end = new Date();
      const start = new Date();
      start.setFullYear(start.getFullYear() - years);
      const s = start.toISOString().slice(0, 10);
      const e = end.toISOString().slice(0, 10);
      console.log('[setPresetDate] years:', years, 'dates:', s, '~', e, 'setting activePreset:', years === 1 ? '1year' : '3year');
      setStartDate(s);
      setEndDate(e);
      setActivePreset(years === 1 ? '1year' : '3year');
      persistFilter(selectedStockIds, s, e);
    },
    [selectedStockIds]
  );

  // ── Render ──

  return (
    <div className={styles.root}>
      <Toaster toasterId={toasterId} position="top-end" />

      {/* Header */}
      <div className={styles.header}>
        <Title1>红利追踪</Title1>
        <div className={styles.headerActions} />
      </div>

      {/* Scroll content */}
      <div className={styles.scrollArea}>
        {/* Loading */}
        {loading && (
          <div className={styles.loadingOverlay}>
            <Spinner />
            <Text>加载中...</Text>
          </div>
        )}

        {/* Refresh progress */}
        {refreshing && (
          <div className={styles.loadingOverlay}>
            <ProgressBar
              value={progress.current}
              max={progress.total}
              thickness="large"
            />
            <Text size={200}>
              正在更新分红数据... {progress.current}/{progress.total}
            </Text>
          </div>
        )}

        {!loading && (
          <>
            {/* Yearly stats — collapsible */}
            <div style={{ marginBottom: 20 }}>
              <div
                style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}
                onClick={() => setStatsOpen(o => !o)}
              >
                <Calendar20Regular style={{ color: tokens.colorBrandForeground1 }} />
                <Text weight="semibold" size={300}>近三年收益统计</Text>
                <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>{statsOpen ? '▲' : '▼'}</Text>
              </div>

              {statsOpen && (
                <Card className={styles.statsCard}>
                  {yearlyStats.map(({ year, amount }) => (
                    <div key={year} className={styles.statsRowInner}>
                      <Text>{year}年</Text>
                      <Text className={styles.statsYearValue}>
                        ¥{amount.toFixed(2)}
                      </Text>
                    </div>
                  ))}
                  {yearlyStats.every((s) => s.amount === 0) && (
                    <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                      暂无分红数据，点击"刷新"获取
                    </Text>
                  )}
                </Card>
              )}
            </div>

            {/* Filters — custom collapsible */}
            <div style={{ borderBottom: `1px solid ${tokens.colorNeutralStroke2}`, paddingBottom: 12, marginBottom: 20 }}>
              <div
                style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', alignItems: 'center', gap: 8 }}
                onClick={() => { console.warn('[filterToggle] clicked, was:', filterOpen); setFilterOpen(o => !o); }}
              >
                <Text weight="semibold">筛选条件</Text>
                <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>{filterOpen ? '▲' : '▼'}</Text>
              </div>

              {filterOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 12 }}>
                  {/* Stock filter */}
                  <div>
                    <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                      股票筛选
                    </Text>
                    <div style={{ marginTop: 8 }}>
                      {stocks.length === 0 ? (
                        <Text size={200} style={{ color: tokens.colorNeutralForeground4 }}>
                          暂无股票
                        </Text>
                      ) : (
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                          {stocks.map((s) => {
                            const selected = selectedStockIds.includes(s.id!);
                            return (
                              <Tag
                                key={s.id}
                                appearance={selected ? "brand" : "outline"}
                                size="small"
                                style={{ cursor: "pointer", transition: "all 0.15s" }}
                                onClick={() => {
                                  const next = selected
                                    ? selectedStockIds.filter((x) => x !== s.id)
                                    : [...selectedStockIds, s.id!];
                                  handleStockFilterChange(next);
                                }}
                              >
                                {s.name}
                              </Tag>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Date filter */}
                  <div>
                    <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                      日期范围
                    </Text>
                    <div style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap", marginTop: 8 }}>
                      <Button
                        size="small"
                        appearance="outline"
                        style={activePreset === '1year' ? { background: tokens.colorBrandBackground, color: '#fff' } : {}}
                        onClick={() => { console.warn('[btn] 近一年 clicked'); setPresetDate(1); }}
                      >
                        近一年
                      </Button>
                      <Button
                        size="small"
                        appearance="outline"
                        style={activePreset === '3year' ? { background: tokens.colorBrandBackground, color: '#fff' } : {}}
                        onClick={() => { console.warn('[btn] 近三年 clicked'); setPresetDate(3); }}
                      >
                        近三年
                      </Button>
                      <Input
                        type="date"
                        size="small"
                        value={startDate}
                        onChange={(_e, d) => handleStartDateChange(d.value)}
                        placeholder="起始日期"
                        contentBefore={<Calendar20Regular />}
                      />
                      <Text style={{ color: tokens.colorNeutralForeground3 }}>—</Text>
                      <Input
                        type="date"
                        size="small"
                        value={endDate}
                        onChange={(_e, d) => handleEndDateChange(d.value)}
                        placeholder="结束日期"
                        contentBefore={<Calendar20Regular />}
                      />
                      {(selectedStockIds.length > 0 || startDate || endDate) && (
                        <Button
                          size="small"
                          appearance="subtle"
                          className={styles.clearBtn}
                          icon={<DismissCircle20Regular />}
                          onClick={clearFilters}
                        >
                          清除筛选
                        </Button>
                      )}
                    </div>
                    {/* Active date range hint */}
                    {(startDate || endDate) && (
                      <div style={{ marginTop: 8 }}>
                        <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                          当前筛选：{startDate || '最早'} ~ {endDate || '最晚'}
                        </Text>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ── Upcoming dividends ── */}
            {upcomingDividends.length > 0 && (
              <div style={{ marginBottom: "20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <Text weight="semibold" size={300}>
                    即将分红
                  </Text>
                  <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                    （已预告，待发放）
                  </Text>
                </div>
                {upcomingDividends
                  .filter((d) => selectedStockIds.length === 0 || selectedStockIds.includes(d.stock_id))
                  .map((d) => (
                    <Card key={`upcoming-${d.stock_id}-${d.notice_date}`} className={styles.upcomingCard}>
                      <div className={styles.dividendBody}>
                        <div className={styles.dividendInfo}>
                          <Text weight="semibold">{d.stock_name}</Text>
                          <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                            公告日: {d.notice_date} · 待发放
                          </Text>
                        </div>
                        <div className={styles.dividendAmount}>
                          <Text className={styles.dividendAmountValue}>
                            ¥{d.total_amount.toFixed(2)}
                          </Text>
                          {d.stock_cnt > 1 && (
                            <Text className={styles.dividendShares}>
                              ×{d.stock_cnt}股
                            </Text>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
              </div>
            )}

            {/* ── Upcoming / Paid divider ── */}
            {upcomingDividends.length > 0 && filteredDividends.length > 0 && (
              <div style={{ margin: "20px 0", borderTop: `2px solid ${tokens.colorNeutralStroke3}` }} />
            )}

            {/* ── Paid dividends ── */}
            {filteredDividends.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <Text weight="semibold" size={300}>
                  已发放分红
                </Text>
                <Text size={200} style={{ color: tokens.colorNeutralForeground3, marginLeft: 8 }}>
                  （{filteredDividends.length} 笔）
                </Text>
              </div>
            )}

            {filteredDividends.length === 0 && !loading && (
              <div className={styles.emptyState}>
                <Search20Regular className={styles.emptyIcon} />
                <Text size={400} weight="semibold">
                  没有分红记录
                </Text>
                <Text size={200}>
                  {stocks.length === 0
                    ? '请先点击"管理股票"添加股票'
                    : selectedStockIds.length > 0 || startDate
                    ? "当前筛选条件下没有数据"
                    : '点击"刷新"按钮获取最新分红数据'}
                </Text>
                {stocks.length === 0 && (
                  <Button appearance="primary" icon={<Add20Regular />} onClick={() => setPanelOpen(true)}>
                    添加股票
                  </Button>
                )}
              </div>
            )}

            {filteredDividends.map((d) => (
              <Card key={`${d.stock_id}-${d.pay_date}`} className={styles.dividendCard}>
                <div className={styles.dividendBody}>
                  <div className={styles.dividendInfo}>
                    <Text weight="semibold">{d.stock_name}</Text>
                    <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                      发放日期: {d.pay_date} · 每股 ¥{d.pay_amount.toFixed(2)}
                    </Text>
                  </div>
                  <div className={styles.dividendAmount}>
                    <Text className={styles.dividendAmountValue}>
                      ¥{d.total_amount.toFixed(2)}
                    </Text>
                    {d.stock_cnt > 1 && (
                      <Text className={styles.dividendShares}>
                        ×{d.stock_cnt}股
                      </Text>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </>
        )}
      </div>

      {/* Stock Management Panel */}
      <StockPanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        stocks={stocks}
        notify={notify}
        onStocksChanged={() => {
          loadData();
          notify("股票列表已更新", "success");
        }}
      />

      {/* 底部固定操作栏（安卓触摸优先） */}
      <div className={styles.bottomBar}>
        <Button
          className={styles.bottomBtn}
          icon={<ArrowSync20Regular />}
          appearance="outline"
          disabled={refreshing}
          onClick={() => refreshData(false)}
        >
          刷新（缓存）
        </Button>
        <Button
          className={styles.bottomBtn}
          icon={<ArrowSync20Regular />}
          appearance="outline"
          disabled={refreshing}
          onClick={() => refreshData(true)}
        >
          强制刷新
        </Button>
        <Button
          className={styles.bottomBtn}
          icon={<Add20Regular />}
          appearance="primary"
          onClick={() => setPanelOpen(true)}
        >
          管理股票
        </Button>
      </div>
    </div>
  );
}
