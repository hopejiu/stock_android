import { invoke } from "@tauri-apps/api/core";
import type { SohuStockItem } from "../types";

export async function searchStocks(keyword: string): Promise<SohuStockItem[]> {
  try {
    const raw = await invoke<string>("search_stocks_http", { keyword });
    const json = JSON.parse(raw);
    if (json.code !== 200 || !Array.isArray(json.data)) return [];

    return json.data
      .filter((item: any) => item.typeId === "001001")
      .map((item: any) => ({
        code: stripHtml(item.code),
        name: stripHtml(item.name),
        typeId: item.typeId,
      }));
  } catch {
    return [];
  }
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}
