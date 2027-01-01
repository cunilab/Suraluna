mod admin;

use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{Value, json};
use suraluna_core::{PageState, deletion_cutoff, jakarta_day};
use suraluna_store::Receipt;
use worker::wasm_bindgen::{JsValue, prelude::wasm_bindgen};
use worker::worker_sys::{ScheduleContext, ScheduledEvent};
use worker::{
    Context, Date, Env, Error, Method, Request, Response, Result, console_error, console_log,
    event, js_sys,
};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct DraftInput {}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PaymentInput {
    transaction_number: String,
}

#[event(fetch)]
async fn fetch(request: Request, env: Env, _: Context) -> Result<Response> {
    match route(request, &env).await {
        Ok(response) => Ok(response),
        Err(error) => {
            // Log the variant name only. Error messages may contain request or D1 values.
            let kind: &'static str = error.into();
            console_error!("API request failed ({kind})");
            api_error(503, "unavailable")
        }
    }
}

async fn route(request: Request, env: &Env) -> Result<Response> {
    let path = request.path();
    if (path == "/api/admin" || path.starts_with("/api/admin/"))
        && !admin::authorized(&request, env)
    {
        let mut response = api_error(401, "unauthorized")?;
        response.headers_mut().set("WWW-Authenticate", "Bearer")?;
        return Ok(response);
    }
    match path.as_str() {
        "/api/health" if request.method() == Method::Get => {
            let database = match env.d1("DB") {
                Ok(db) => suraluna_store::is_ready(&db).await.is_ok(),
                Err(_) => false,
            };
            api_response(
                if database { 200 } else { 503 },
                json!({"version": env!("CARGO_PKG_VERSION"), "database": database}),
            )
        }
        "/api/health" => method_not_allowed("GET"),
        "/api/admin/pages" if request.method() == Method::Post => create_draft(request, env).await,
        "/api/admin/pages" => method_not_allowed("POST"),
        _ => match path.split('/').collect::<Vec<_>>().as_slice() {
            ["", "api", "pages", code] if admin::valid_code(code) => {
                if request.method() != Method::Get {
                    return method_not_allowed("GET");
                }
                get_page(env, code).await
            }
            ["", "api", "admin", "pages", code, "payments"] if admin::valid_code(code) => {
                if request.method() != Method::Post {
                    return method_not_allowed("POST");
                }
                confirm_payment(request, env, code).await
            }
            _ => api_error(404, "not_found"),
        },
    }
}

async fn get_page(env: &Env, code: &str) -> Result<Response> {
    let db = env.d1("DB")?;
    let dates = suraluna_store::page_dates(&db, code).await?;
    let today = day_at(now_ms())?;
    match dates.map(|page| page.state_on(today)) {
        Some(PageState::Online { end_date }) => api_response(200, json!({ "end_date": end_date })),
        Some(PageState::Closed) => api_error(410, "page_closed"),
        _ => api_error(404, "not_found"),
    }
}

async fn create_draft(mut request: Request, env: &Env) -> Result<Response> {
    if let Err(error) = admin::json_body::<DraftInput>(&mut request, true).await {
        return body_error(error);
    }
    let db = env.d1("DB")?;
    let today = day_at(now_ms())?;
    for _ in 0..4 {
        let code = admin::random_code()?;
        if suraluna_store::create_draft(&db, &code, today).await? {
            return api_response(201, json!({ "code": code }));
        }
    }
    api_error(503, "unavailable")
}

async fn confirm_payment(mut request: Request, env: &Env, code: &str) -> Result<Response> {
    let input = match admin::json_body::<PaymentInput>(&mut request, false).await {
        Ok(input) => input,
        Err(error) => return body_error(error),
    };
    let transaction = input.transaction_number;
    if !(1..=128).contains(&transaction.len())
        || !transaction.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return api_error(400, "invalid_transaction_number");
    }

    let db = env.d1("DB")?;
    for _ in 0..8 {
        let dates = suraluna_store::page_dates(&db, code).await?;
        let confirmed_at_ms = now_ms();
        let today = day_at(confirmed_at_ms)?;
        if let Some(dates) = dates {
            let state = dates.state_on(today);
            if state != PageState::Deleted {
                let end_date = state
                    .paid_through(today)
                    .ok_or_else(|| Error::RustError("Cannot calculate payment date".into()))?;
                if let Some(receipt) = suraluna_store::confirm_payment(
                    &db,
                    code,
                    &transaction,
                    confirmed_at_ms,
                    &dates,
                    end_date,
                )
                .await?
                {
                    return receipt_response(code, receipt);
                }
                // Another write changed the dates before our batch could apply.
                continue;
            }
        }
        return match suraluna_store::receipt(&db, &transaction).await? {
            Some(receipt) => receipt_response(code, receipt),
            None => api_error(404, "not_found"),
        };
    }
    api_error(503, "unavailable")
}

fn receipt_response(code: &str, receipt: Receipt) -> Result<Response> {
    if receipt.page_code != code {
        return api_error(409, "transaction_already_used");
    }
    api_response(200, json!({ "end_date": receipt.end_date }))
}

// workers-rs 0.10's scheduled macro discards the return value. Export the
// handler directly so the runtime receives a rejected promise on failure.
#[wasm_bindgen(wasm_bindgen = worker::wasm_bindgen, wasm_bindgen_futures = worker::wasm_bindgen_futures)]
pub async fn scheduled(
    event: ScheduledEvent,
    env: Env,
    _: ScheduleContext,
) -> std::result::Result<(), JsValue> {
    match cleanup(&env, &event).await {
        Ok(deleted) => {
            console_log!("{deleted}");
            Ok(())
        }
        Err(_) => {
            const MESSAGE: &str = "Page cleanup failed";
            console_error!("{MESSAGE}");
            Err(js_sys::Error::new(MESSAGE).into())
        }
    }
}

async fn cleanup(env: &Env, event: &ScheduledEvent) -> Result<usize> {
    let today = day_at(event.scheduled_time()? as i64)?;
    let Some(cutoff) = deletion_cutoff(today) else {
        return Ok(0);
    };
    suraluna_store::delete_due(&env.d1("DB")?, cutoff).await
}

fn now_ms() -> i64 {
    Date::now().as_millis() as i64
}

fn day_at(instant: i64) -> Result<NaiveDate> {
    jakarta_day(instant).ok_or_else(|| Error::RustError("Invalid timestamp".into()))
}

fn method_not_allowed(method: &str) -> Result<Response> {
    let mut response = api_error(405, "method_not_allowed")?;
    response.headers_mut().set("Allow", method)?;
    Ok(response)
}

fn body_error(error: admin::BodyError) -> Result<Response> {
    match error {
        admin::BodyError::TooLarge => api_error(413, "body_too_large"),
        admin::BodyError::Invalid => api_error(400, "invalid_json"),
    }
}

fn api_error(status: u16, error: &str) -> Result<Response> {
    api_response(status, json!({ "error": error }))
}

fn api_response(status: u16, body: Value) -> Result<Response> {
    let mut response = Response::from_json(&body)?.with_status(status);
    let headers = response.headers_mut();
    for (name, value) in [
        ("Cache-Control", "no-store"),
        (
            "Content-Security-Policy",
            "default-src 'none'; frame-ancestors 'none'",
        ),
        (
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=()",
        ),
        ("Referrer-Policy", "no-referrer"),
        ("X-Content-Type-Options", "nosniff"),
        ("X-Frame-Options", "DENY"),
        ("X-Robots-Tag", "noindex, nofollow"),
    ] {
        headers.set(name, value)?;
    }
    Ok(response)
}
