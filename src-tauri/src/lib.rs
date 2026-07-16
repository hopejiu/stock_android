mod api;
mod db;

use db::{Database, FilterSettings, Stock, StockDivide};
use std::fs;
use tauri::Manager;

// ── Error logging helper ──

fn log_err<T, E: std::fmt::Display>(r: Result<T, E>, ctx: &str) -> Result<T, String> {
    r.map_err(|e| {
        eprintln!("[jstock] {}: {}", ctx, e);
        e.to_string()
    })
}

// ── Stock commands ──

#[tauri::command]
fn get_stocks(db: tauri::State<'_, Database>) -> Result<Vec<Stock>, String> {
    log_err(db.get_stocks(), "get_stocks")
}

#[tauri::command]
fn find_stock_by_code(
    db: tauri::State<'_, Database>,
    code: String,
) -> Result<Option<Stock>, String> {
    log_err(db.find_stock_by_code(&code), "find_stock_by_code")
}

#[tauri::command]
fn insert_stock(db: tauri::State<'_, Database>, stock: Stock) -> Result<i64, String> {
    log_err(db.insert_stock(&stock), "insert_stock")
}

#[tauri::command]
fn update_stock(db: tauri::State<'_, Database>, stock: Stock) -> Result<(), String> {
    log_err(db.update_stock(&stock), "update_stock")
}

#[tauri::command]
fn delete_stock(db: tauri::State<'_, Database>, id: i64) -> Result<(), String> {
    log_err(db.delete_stock(id), "delete_stock")
}

#[tauri::command]
fn delete_all_stocks(db: tauri::State<'_, Database>) -> Result<(), String> {
    log_err(db.delete_all_stocks(), "delete_all_stocks")
}

// ── Dividend commands ──

#[tauri::command]
fn get_dividends(db: tauri::State<'_, Database>) -> Result<Vec<StockDivide>, String> {
    log_err(db.get_dividends(), "get_dividends")
}

#[tauri::command]
fn insert_dividend(db: tauri::State<'_, Database>, div: StockDivide) -> Result<i64, String> {
    log_err(db.insert_dividend(&div), "insert_dividend")
}

#[tauri::command]
fn delete_dividend(db: tauri::State<'_, Database>, id: i64) -> Result<(), String> {
    log_err(db.delete_dividend(id), "delete_dividend")
}

#[tauri::command]
fn delete_dividends_by_stock_id(
    db: tauri::State<'_, Database>,
    stock_id: i64,
) -> Result<(), String> {
    log_err(
        db.delete_dividends_by_stock_id(stock_id),
        "delete_dividends_by_stock_id",
    )
}

/// Atomically delete + re-insert dividends for a stock (wraps delete + inserts + last_query in one transaction).
#[tauri::command]
fn replace_dividends(
    db: tauri::State<'_, Database>,
    stock_id: i64,
    items: Vec<StockDivide>,
    last_query: String,
) -> Result<(), String> {
    log_err(
        db.replace_dividends(stock_id, &items, &last_query),
        "replace_dividends",
    )
}

// ── Filter commands ──

#[tauri::command]
fn get_filter_settings(
    db: tauri::State<'_, Database>,
) -> Result<Option<FilterSettings>, String> {
    log_err(db.get_filter_settings(), "get_filter_settings")
}

#[tauri::command]
fn save_filter_settings(
    db: tauri::State<'_, Database>,
    settings: FilterSettings,
) -> Result<(), String> {
    log_err(db.save_filter_settings(&settings), "save_filter_settings")
}

// ── App Entry ──

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let app_dir = app.path().app_data_dir().expect("failed to get app data dir");
            fs::create_dir_all(&app_dir).expect("failed to create app data dir");
            let db = Database::new(&app_dir.join("jstock.db"))
                .expect("failed to open database");
            app.manage(db);

            // Reusable HTTP client for external API calls
            let client = reqwest::Client::new();
            app.manage(client);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_stocks,
            find_stock_by_code,
            insert_stock,
            update_stock,
            delete_stock,
            delete_all_stocks,
            get_dividends,
            insert_dividend,
            delete_dividend,
            delete_dividends_by_stock_id,
            replace_dividends,
            get_filter_settings,
            save_filter_settings,
            api::search_stocks_http,
            api::fetch_dividends_http,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
