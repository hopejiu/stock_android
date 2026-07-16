import { invoke } from "@tauri-apps/api/core";
import type { StockDivideItem } from "../types";

export async function fetchDividends(
  stockCode: string
): Promise<StockDivideItem[]> {
  try {
    const raw = await invoke<string>("fetch_dividends_http", {
      code: stockCode,
    });
    const json = JSON.parse(raw);

    // East Money may return either an object or a JSON array literal
    if (Array.isArray(json)) return [];

    if (json.code !== 0 && json.message !== "ok") return [];

    const result = json.result ?? {};
    const dataList: any[] = result.data ?? [];
    return dataList
      .filter(
        (item: any) =>
          item.IMPL_PLAN_PROFILE != null &&
          (item.IMPL_PLAN_PROFILE as string).includes("10派")
      )
      .map((item: any) => {
        const desc: string = item.IMPL_PLAN_PROFILE;
        let payAmount = 0;
        const match = desc.match(/10派([\d.]+)元/);
        if (match) payAmount = parseFloat(match[1]) / 10;
        return {
          stockCode: item.SECURITY_CODE,
          noticeDate: item.NOTICE_DATE,
          payDate: item.PAY_CASH_DATE || "",
          payAmount,
        };
      });
  } catch {
    return [];
  }
}
