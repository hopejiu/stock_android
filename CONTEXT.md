# jstock — 专注红利追踪的桌面应用

## 术语

### 股票 (Stock)
用户自选的一只 A 股，以 6 位代码标识。属性：代码、名称、持有数量。

### 分红 (Dividend / StockDivide)
上市公司向股东的现金红利。属性：关联股票、公告日期、派息日期、每股派现金额（元）。

### 红利总额 = 持有数量 × 每股派现金额

---

## 架构决策

### 前端
- **框架**: React + Vite + TypeScript
- **UI**: Fluent UI (@fluentui/react-components, @fluentui/react-icons)
- **数据获取**: 前端直接 fetch 调用外部 API（搜狐搜索、东方财富分红）
- **剪贴板**: 前端 `navigator.clipboard` API

### 后端 (Rust)
- **数据库**: `rusqlite` 本地 SQLite
- **暴露接口**: Tauri commands (invoke)
- **业务逻辑**: 查询去重/校验/名字同步 由 Rust 侧保证

### 布局
- 主页 = 红利分红视图
- 股票管理 = 弹窗/侧面板（不占独立页面）

### 数据表
- `stocks` — id, code, name, cnt, last_query
- `stock_divides` — id, stock_id, notice_date, pay_date, pay_amount
- `filter_settings` — id, selected_stock_ids (JSON), start_date, end_date

---

### 外部 API
- **搜狐搜索**: `GET q.stock.sohu.com/suggest/search/all?type=cn_stock&count=10&keyword=`
- **东方财富分红**: `GET https://datacenter.eastmoney.com/securities/api/data/v1/get?reportName=RPT_F10_DIVIDEND_MAIN&columns=ALL&filter=(SECUCODE%3D%22{code}.SH/SZ%22)`
