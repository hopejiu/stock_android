import { invoke } from "@tauri-apps/api/core";
import type { Stock, StockDivide, FilterSettings } from "../types";

// ── Stocks ──

export const getStocks = () => invoke<Stock[]>("get_stocks");

export const findStockByCode = (code: string) =>
  invoke<Stock | null>("find_stock_by_code", { code });

export const insertStock = (stock: Stock) =>
  invoke<number>("insert_stock", { stock });

export const updateStock = (stock: Stock) =>
  invoke<void>("update_stock", { stock });

export const deleteStock = (id: number) =>
  invoke<void>("delete_stock", { id });

export const deleteAllStocks = () => invoke<void>("delete_all_stocks");

// ── Dividends ──

export const getDividends = () => invoke<StockDivide[]>("get_dividends");

export const insertDividend = (div: StockDivide) =>
  invoke<number>("insert_dividend", { div });

export const deleteDividend = (id: number) =>
  invoke<void>("delete_dividend", { id });

export const deleteDividendsByStockId = (stockId: number) =>
  invoke<void>("delete_dividends_by_stock_id", { stockId });

export const replaceDividends = (
  stockId: number,
  items: StockDivide[],
  lastQuery: string
) => invoke<void>("replace_dividends", { stockId, items, lastQuery });

// ── Filter Settings ──

export const getFilterSettings = () =>
  invoke<FilterSettings | null>("get_filter_settings");

export const saveFilterSettings = (settings: FilterSettings) =>
  invoke<void>("save_filter_settings", { settings });
