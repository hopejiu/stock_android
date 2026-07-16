export interface Stock {
  id?: number;
  code: string;
  name: string;
  cnt: number;
  last_query: string;
}

export interface StockDivide {
  id?: number;
  stock_id: number;
  notice_date: string;
  pay_date: string;
  pay_amount: number;
}

export interface FilterSettings {
  selected_stock_ids: number[];
  start_date?: string | null;
  end_date?: string | null;
}

/** Sohu search suggestion */
export interface SohuStockItem {
  code: string;
  name: string;
  typeId: string;
}

/** East Money dividend item */
export interface StockDivideItem {
  stockCode: string;
  noticeDate: string;
  payDate: string;
  payAmount: number;
}

/** Dividend with stock info (joined) */
export interface DividendDisplay {
  id?: number;
  stock_id: number;
  stock_name: string;
  stock_code: string;
  stock_cnt: number;
  notice_date: string;
  pay_date: string;
  pay_amount: number;
  total_amount: number;
}
