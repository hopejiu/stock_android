use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Mutex;

// ── Models ──

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Stock {
    #[serde(default)]
    pub id: Option<i64>,
    pub code: String,
    pub name: String,
    pub cnt: i64,
    pub last_query: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StockDivide {
    #[serde(default)]
    pub id: Option<i64>,
    pub stock_id: i64,
    pub notice_date: String,
    pub pay_date: String,
    pub pay_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilterSettings {
    pub selected_stock_ids: Vec<i64>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
}

// ── Database ──

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn new(db_path: &Path) -> Result<Self, rusqlite::Error> {
        let conn = Connection::open(db_path)?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS stocks (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                code        TEXT NOT NULL UNIQUE,
                name        TEXT NOT NULL,
                cnt         INTEGER NOT NULL DEFAULT 0,
                last_query  TEXT NOT NULL DEFAULT '1970-01-01 00:00:00'
            );
            CREATE TABLE IF NOT EXISTS stock_divides (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                stock_id     INTEGER NOT NULL REFERENCES stocks(id),
                notice_date  TEXT NOT NULL,
                pay_date     TEXT NOT NULL DEFAULT '1970-01-01',
                pay_amount   REAL NOT NULL DEFAULT 0.0
            );
            CREATE TABLE IF NOT EXISTS filter_settings (
                id                  INTEGER PRIMARY KEY DEFAULT 1,
                selected_stock_ids  TEXT NOT NULL DEFAULT '[]',
                start_date          TEXT,
                end_date            TEXT
            );
            INSERT OR IGNORE INTO filter_settings (id, selected_stock_ids) VALUES (1, '[]');
            ",
        )?;
        Ok(Database {
            conn: Mutex::new(conn),
        })
    }

    // ── Stocks ──

    pub fn get_stocks(&self) -> Result<Vec<Stock>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, code, name, cnt, last_query FROM stocks ORDER BY id DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(Stock {
                id: Some(row.get(0)?),
                code: row.get(1)?,
                name: row.get(2)?,
                cnt: row.get(3)?,
                last_query: row.get(4)?,
            })
        })?;
        rows.collect()
    }

    pub fn find_stock_by_code(&self, code: &str) -> Result<Option<Stock>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt =
            conn.prepare("SELECT id, code, name, cnt, last_query FROM stocks WHERE code = ?1")?;
        let mut rows = stmt.query_map(params![code], |row| {
            Ok(Stock {
                id: Some(row.get(0)?),
                code: row.get(1)?,
                name: row.get(2)?,
                cnt: row.get(3)?,
                last_query: row.get(4)?,
            })
        })?;
        match rows.next() {
            Some(Ok(stock)) => Ok(Some(stock)),
            _ => Ok(None),
        }
    }

    pub fn insert_stock(&self, stock: &Stock) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO stocks (code, name, cnt, last_query) VALUES (?1, ?2, ?3, ?4)",
            params![stock.code, stock.name, stock.cnt, stock.last_query],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn update_stock(&self, stock: &Stock) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE stocks SET name=?1, cnt=?2, last_query=?3 WHERE id=?4",
            params![stock.name, stock.cnt, stock.last_query, stock.id],
        )?;
        Ok(())
    }

    pub fn delete_stock(&self, id: i64) -> Result<(), rusqlite::Error> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM stock_divides WHERE stock_id=?1", params![id])?;
        tx.execute("DELETE FROM stocks WHERE id=?1", params![id])?;
        tx.commit()?;
        Ok(())
    }

    pub fn delete_all_stocks(&self) -> Result<(), rusqlite::Error> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM stock_divides", [])?;
        tx.execute("DELETE FROM stocks", [])?;
        tx.commit()?;
        Ok(())
    }

    // ── Dividends ──

    pub fn get_dividends(&self) -> Result<Vec<StockDivide>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, stock_id, notice_date, pay_date, pay_amount FROM stock_divides ORDER BY pay_date DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(StockDivide {
                id: Some(row.get(0)?),
                stock_id: row.get(1)?,
                notice_date: row.get(2)?,
                pay_date: row.get(3)?,
                pay_amount: row.get(4)?,
            })
        })?;
        rows.collect()
    }

    pub fn insert_dividend(&self, div: &StockDivide) -> Result<i64, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO stock_divides (stock_id, notice_date, pay_date, pay_amount) VALUES (?1, ?2, ?3, ?4)",
            params![div.stock_id, div.notice_date, div.pay_date, div.pay_amount],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn delete_dividend(&self, id: i64) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM stock_divides WHERE id=?1", params![id])?;
        Ok(())
    }

    pub fn delete_dividends_by_stock_id(&self, stock_id: i64) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM stock_divides WHERE stock_id=?1",
            params![stock_id],
        )?;
        Ok(())
    }

    /// Atomically delete + re-insert dividends for a stock and update last_query.
    pub fn replace_dividends(
        &self,
        stock_id: i64,
        items: &[StockDivide],
        last_query: &str,
    ) -> Result<(), rusqlite::Error> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM stock_divides WHERE stock_id=?1", params![stock_id])?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO stock_divides (stock_id, notice_date, pay_date, pay_amount) VALUES (?1, ?2, ?3, ?4)",
            )?;
            for item in items {
                stmt.execute(params![item.stock_id, item.notice_date, item.pay_date, item.pay_amount])?;
            }
        }
        tx.execute(
            "UPDATE stocks SET last_query=?1 WHERE id=?2",
            params![last_query, stock_id],
        )?;
        tx.commit()?;
        Ok(())
    }

    // ── Filter settings ──

    pub fn get_filter_settings(&self) -> Result<Option<FilterSettings>, rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT selected_stock_ids, start_date, end_date FROM filter_settings WHERE id=1",
        )?;
        let mut rows = stmt.query_map([], |row| {
            let ids_str: String = row.get(0)?;
            Ok(FilterSettings {
                selected_stock_ids: serde_json::from_str(&ids_str).unwrap_or_default(),
                start_date: row.get(1)?,
                end_date: row.get(2)?,
            })
        })?;
        match rows.next() {
            Some(Ok(s)) => Ok(Some(s)),
            _ => Ok(None),
        }
    }

    pub fn save_filter_settings(&self, settings: &FilterSettings) -> Result<(), rusqlite::Error> {
        let ids_str = serde_json::to_string(&settings.selected_stock_ids).unwrap_or_default();
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE filter_settings SET selected_stock_ids=?1, start_date=?2, end_date=?3 WHERE id=1",
            params![ids_str, settings.start_date, settings.end_date],
        )?;
        Ok(())
    }
}
