/// HTTP proxy for external stock APIs (bypass CORS in Tauri WebView).
/// Returns raw JSON string; the frontend already has parsing logic.

use tauri::State;

fn exchange_suffix(code: &str) -> String {
    if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
        return String::new();
    }
    match code.chars().next().unwrap() {
        '6' if code.starts_with("60") || code.starts_with("68") => format!("{}.SH", code),
        '0' | '3' => format!("{}.SZ", code),
        '8' => format!("{}.BJ", code), // 北交所
        _ => String::new(),
    }
}

#[tauri::command]
pub async fn search_stocks_http(
    client: State<'_, reqwest::Client>,
    keyword: String,
) -> Result<String, String> {
    let resp = client
        .get("https://q.stock.sohu.com/suggest/search/all")
        .query(&[
            ("type", "cn_stock"),
            ("count", "10"),
            ("terminal", "pc"),
            ("keyword", &keyword),
        ])
        .header("referer", "https://q.stock.sohu.com/")
        .header("user-agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
        .send()
        .await
        .map_err(|e| {
            eprintln!("[jstock] search_stocks_http error: {}", e);
            format!("search request failed: {}", e)
        })?;
    resp.text().await.map_err(|e| {
        eprintln!("[jstock] search_stocks_http read body error: {}", e);
        format!("read body failed: {}", e)
    })
}

#[tauri::command]
pub async fn fetch_dividends_http(
    client: State<'_, reqwest::Client>,
    code: String,
) -> Result<String, String> {
    let suffix = exchange_suffix(&code);
    if suffix.is_empty() {
        eprintln!("[jstock] fetch_dividends_http: unknown exchange for code {}", code);
        return Ok("[]".to_string());
    }
    let url = format!(
        "https://datacenter.eastmoney.com/securities/api/data/v1/get?\
         reportName=RPT_F10_DIVIDEND_MAIN&columns=ALL&\
         filter=(SECUCODE%3D%22{}%22)&pageNumber=1&pageSize=10&\
         sortTypes=-1&sortColumns=NOTICE_DATE",
        suffix
    );
    let resp = client
        .get(&url)
        .header("user-agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
        .send()
        .await
        .map_err(|e| {
            eprintln!("[jstock] fetch_dividends_http error: {}", e);
            format!("dividend request failed: {}", e)
        })?;
    resp.text().await.map_err(|e| {
        eprintln!("[jstock] fetch_dividends_http read body error: {}", e);
        format!("read body failed: {}", e)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_exchange_suffix() {
        assert_eq!(exchange_suffix("600000"), "600000.SH");
        assert_eq!(exchange_suffix("688001"), "688001.SH");
        assert_eq!(exchange_suffix("000001"), "000001.SZ");
        assert_eq!(exchange_suffix("300001"), "300001.SZ");
        assert_eq!(exchange_suffix("833171"), "833171.BJ");
        assert_eq!(exchange_suffix("123"), "");
        assert_eq!(exchange_suffix("abc123"), "");
        assert_eq!(exchange_suffix("999999"), "");
    }
}
