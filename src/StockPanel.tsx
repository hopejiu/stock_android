import { useState, useEffect, useRef } from "react";
import {
  makeStyles,
  tokens,
  Button,
  Dialog,
  DialogSurface,
  DialogTitle,
  DialogBody,
  DialogContent,
  Input,
  Text,
  Tooltip,
  Spinner,
} from "@fluentui/react-components";
import {
  Add20Regular,
  Dismiss20Regular,
  Delete20Regular,
  Edit20Regular,
  ArrowUpload20Regular,
  ArrowDownload20Regular,
  Search20Regular,
  Checkmark20Regular,
} from "@fluentui/react-icons";
import { writeText, readText } from "@tauri-apps/plugin-clipboard-manager";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Stock } from "./types";
import { searchStocks } from "./api/sohu";
import * as db from "./api/tauri";

const useStyles = makeStyles({
  surface: {
    // 安卓全屏对话框，避免小屏被截断
    width: "100vw",
    height: "100dvh",
    maxWidth: "none",
    maxHeight: "none",
    borderRadius: 0,
    paddingTop: "env(safe-area-inset-top)",
    paddingBottom: "env(safe-area-inset-bottom)",
  },
  searchRow: {
    display: "flex",
    gap: "8px",
    marginBottom: "16px",
  },
  suggestions: {
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    maxHeight: "240px",
    overflowY: "auto",
    marginBottom: "12px",
  },
  suggestionItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "14px 12px",
    minHeight: "48px",
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover },
    ":active": { background: tokens.colorNeutralBackground1Pressed },
  },
  stockList: {
    maxHeight: "50vh",
    overflowY: "auto",
    WebkitOverflowScrolling: "touch",
  },
  stockItem: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "14px 12px",
    minHeight: "56px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    ":last-child": { borderBottom: "none" },
  },
  stockInfo: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    minWidth: 0,
  },
  actions: {
    display: "flex",
    gap: "4px",
  },
  actionBtn: {
    minWidth: "44px",
    minHeight: "44px",
  },
  actionRow: {
    display: "flex",
    gap: "8px",
    justifyContent: "stretch",
    marginTop: "16px",
    paddingTop: "12px",
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  actionRowBtn: {
    flex: 1,
    minHeight: "48px",
  },
  editDialog: {
    maxWidth: "400px",
  },
  editRow: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginTop: "8px",
  },
  divider: {
    height: "1px",
    background: tokens.colorNeutralStroke2,
    margin: "12px 0",
  },
  emptyText: {
    color: tokens.colorNeutralForeground3,
    textAlign: "center",
    padding: "24px",
  },
  searchInput: {
    flex: 1,
  },
  codeText: {
    color: tokens.colorNeutralForeground3,
  },
  suggestionCode: {
    marginLeft: "8px",
    color: tokens.colorNeutralForeground3,
  },
  addedLabel: {
    color: tokens.colorBrandForeground1,
  },
  spinnerWrap: {
    display: "flex",
    justifyContent: "center",
    padding: "16px",
  },
  editActions: {
    display: "flex",
    justifyContent: "flex-end",
    marginTop: "16px",
    gap: "8px",
  },
});

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stocks: Stock[];
  notify: (title: string, intent?: "success" | "error" | "info") => void;
  onStocksChanged: () => void;
}

export function StockPanel({ open, onOpenChange, stocks, notify, onStocksChanged }: Props) {
  const styles = useStyles();
  const composingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [keyword, setKeyword] = useState("");
  const [suggestions, setSuggestions] = useState<{ code: string; name: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [editingStock, setEditingStock] = useState<Stock | null>(null);
  const [editName, setEditName] = useState("");
  const [editCnt, setEditCnt] = useState("");

  // Reset when opening
  useEffect(() => {
    if (open) {
      setKeyword("");
      setSuggestions([]);
      setEditingStock(null);
    }
  }, [open]);

  // Intercept Android back button → close dialog instead of exiting app
  useEffect(() => {
    if (!open) return;
    let unlisten: () => void;
    getCurrentWindow().onCloseRequested(async (event) => {
      event.preventDefault();
      onOpenChange(false);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [open, onOpenChange]);

  // Debounced search — skip during IME composition (Chinese input)
  useEffect(() => {
    if (!keyword.trim() || composingRef.current) {
      if (!keyword.trim()) {
        setSuggestions([]);
      }
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      const results = await searchStocks(keyword.trim());
      setSuggestions(results);
      setSearching(false);
    }, 200);
    return () => clearTimeout(timer);
  }, [keyword]);

  // Check if code is already in local DB
  function isDuplicate(code: string): boolean {
    return stocks.some((s) => s.code === code);
  }

  async function handleAddStock(stock: { code: string; name: string }) {
    const existing = await db.findStockByCode(stock.code);
    if (existing) {
      // Name changed → update + sync
      if (existing.name !== stock.name) {
        await db.updateStock({ ...existing, name: stock.name });
        onStocksChanged();
      }
      setKeyword("");
      setSuggestions([]);
      return;
    }
    await db.insertStock({
      code: stock.code,
      name: stock.name,
      cnt: 0,
      last_query: "1970-01-01 00:00:00",
    });
    onStocksChanged();
    setKeyword("");
    setSuggestions([]);
  }

  async function handleDelete(id: number) {
    await db.deleteStock(id);
    onStocksChanged();
  }

  function openEdit(stock: Stock) {
    setEditingStock(stock);
    setEditName(stock.name);
    setEditCnt(String(stock.cnt));
  }

  async function handleSaveEdit() {
    if (!editingStock) return;
    const cnt = parseInt(editCnt, 10);
    if (isNaN(cnt) || cnt < 0) return;
    await db.updateStock({ ...editingStock, name: editName.trim(), cnt });
    setEditingStock(null);
    onStocksChanged();
  }

  async function handleExport() {
    const json = JSON.stringify(
      stocks.map((s) => ({ code: s.code, name: s.name, cnt: s.cnt, lastQuery: s.last_query })),
      null,
      2
    );
    try {
      await writeText(json);
      notify("已导出股票列表到剪贴板", "success");
    } catch (e) {
      notify(`导出失败：${e}`, "error");
    }
  }

  async function handleImport() {
    let text: string;
    try {
      text = await readText();
    } catch (e) {
      notify(`读取剪贴板失败：${e}`, "error");
      return;
    }
    try {
      const list = JSON.parse(text);
      if (!Array.isArray(list)) throw new Error("invalid");
      for (const item of list) {
        if (!item.code || !item.name) continue;
        const lq = item.lastQuery ?? item.last_query ?? "1970-01-01 00:00:00";
        const existing = await db.findStockByCode(item.code);
        if (existing) {
          await db.updateStock({ ...existing, name: item.name, cnt: item.cnt ?? existing.cnt });
        } else {
          await db.insertStock({
            code: item.code,
            name: item.name,
            cnt: item.cnt ?? 0,
            last_query: lq,
          });
        }
      }
      onStocksChanged();
      notify("已从剪贴板导入股票", "success");
    } catch {
      notify("导入失败：剪贴板内容不是有效的股票 JSON 格式", "error");
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(_e, data) => onOpenChange(data.open)}>
        <DialogSurface className={styles.surface} style={{ padding: 0 }}>
          <DialogTitle
            action={
              <Button
                appearance="subtle"
                icon={<Dismiss20Regular />}
                onClick={() => onOpenChange(false)}
              />
            }
          >
            管理股票
          </DialogTitle>
          <DialogBody>
            <DialogContent>
              {/* Search */}
              <div className={styles.searchRow}>
                <Input
                  input={{ ref: inputRef, autoFocus: true }}
                  placeholder="输入股票名称或代码搜索..."
                  value={keyword}
                  onChange={(_e, d) => setKeyword(d.value)}
                  onCompositionStart={() => { composingRef.current = true; }}
                  onCompositionEnd={() => { composingRef.current = false; }}
                  contentBefore={<Search20Regular />}
                  className={styles.searchInput}
                />
                <Button appearance="primary" icon={<Add20Regular />} onClick={async () => {
                  const kw = keyword.trim();
                  if (!kw) return;
                  setSearching(true);
                  const results = await searchStocks(kw);
                  setSuggestions(results);
                  setSearching(false);
                }}>
                  添加
                </Button>
              </div>

            {/* Suggestions */}
            {suggestions.length > 0 && (
              <div className={styles.suggestions}>
                {suggestions.map((s) => {
                  const dup = isDuplicate(s.code);
                  return (
                    <div
                      key={s.code}
                      className={styles.suggestionItem}
                      onClick={() => !dup && handleAddStock(s)}
                      style={{ opacity: dup ? 0.5 : 1, cursor: dup ? "default" : "pointer" }}
                    >
                      <div>
                        <Text weight="semibold">{s.name}</Text>
                        <Text size={200} className={styles.suggestionCode}>
                          {s.code}
                        </Text>
                      </div>
                      {dup && (
                        <Text size={200} className={styles.addedLabel}>
                          已添加
                        </Text>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

              {searching && (
                <div className={styles.spinnerWrap}>
                  <Spinner size="tiny" />
                </div>
              )}

              {/* Stock list */}
              <div className={styles.divider} />
              <Text weight="semibold" size={300}>
                已添加股票（{stocks.length}）
              </Text>
              <div className={styles.stockList}>
                {stocks.length === 0 && (
                  <div className={styles.emptyText}>
                    <Text>暂无股票，搜索后添加</Text>
                  </div>
                )}
                {stocks.map((s) => (
                  <div key={s.id} className={styles.stockItem}>
                    <div className={styles.stockInfo}>
                      <Text weight="semibold">{s.name}</Text>
                      <Text size={200} className={styles.codeText}>
                        {s.code} · {s.cnt}股
                      </Text>
                    </div>
                    <div className={styles.actions}>
                      <Tooltip content="编辑" relationship="label">
                        <Button size="small" appearance="subtle" icon={<Edit20Regular />} className={styles.actionBtn} onClick={() => openEdit(s)} />
                      </Tooltip>
                      <Tooltip content="删除" relationship="label">
                        <Button size="small" appearance="subtle" icon={<Delete20Regular />} className={styles.actionBtn} onClick={() => s.id != null && handleDelete(s.id)} />
                      </Tooltip>
                    </div>
                  </div>
                ))}
              </div>

              {/* Import / Export */}
              <div className={styles.actionRow}>
                <Button className={styles.actionRowBtn} appearance="outline" icon={<ArrowUpload20Regular />} onClick={handleImport}>
                  从剪贴板导入
                </Button>
                <Button className={styles.actionRowBtn} appearance="outline" icon={<ArrowDownload20Regular />} onClick={handleExport}>
                  导出到剪贴板
                </Button>
              </div>
            </DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>

      {/* Edit dialog — OUTSIDE main Dialog to avoid nested focus trap conflicts */}
      <Dialog open={!!editingStock} onOpenChange={() => setEditingStock(null)}>
        <DialogSurface className={styles.editDialog}>
          <DialogTitle
            action={
              <Button
                appearance="subtle"
                icon={<Dismiss20Regular />}
                onClick={() => setEditingStock(null)}
              />
            }
          >
            编辑股票
          </DialogTitle>
          <DialogBody>
            <DialogContent>
              <div className={styles.editRow}>
                <div>
                  <Text size={200} block>名称</Text>
                  <Input value={editName} onChange={(_e, d) => setEditName(d.value)} />
                </div>
                <div>
                  <Text size={200} block>持股数</Text>
                  <Input type="number" value={editCnt} onChange={(_e, d) => setEditCnt(d.value)} />
                </div>
              </div>
              <div className={styles.editActions}>
                <Button onClick={() => setEditingStock(null)}>取消</Button>
                <Button appearance="primary" icon={<Checkmark20Regular />} onClick={handleSaveEdit}>
                  保存
                </Button>
              </div>
            </DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </>
  );
}
