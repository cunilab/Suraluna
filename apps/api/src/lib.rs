mod invitations;
mod json_body;
mod payments;
mod themes;

use invitations::{keys, requests as page};
use payments::confirm as admin;
use themes::guest_page as guest;

use chrono::NaiveDate;
use serde_json::{Value, json};
use suraluna_core::{deletion_cutoff, jakarta_day};
use worker::wasm_bindgen::{JsValue, prelude::wasm_bindgen};
use worker::worker_sys::{ScheduleContext, ScheduledEvent};
use worker::{
    Context, Date, Env, Error, Headers, Method, Request, Response, Result, console_error,
    console_log, event, js_sys,
};

#[event(fetch)]
async fn fetch(request: Request, env: Env, _: Context) -> Result<Response> {
    let path = request.path();
    let api = path == "/api" || path.starts_with("/api/");
    let result = if api {
        route(request, &env).await
    } else {
        guest::serve(request, &env).await
    };
    result.or_else(|error| {
        // Log the variant name only. Error messages may contain request or D1 values.
        let kind: &'static str = error.into();
        console_error!("Request failed ({kind})");
        if api {
            api_error(503, "unavailable")
        } else {
            guest::page_response(503, "Maaf, terjadi kesalahan. Silakan coba lagi.".into())
        }
    })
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
        "/api/page" => match request.method() {
            Method::Get => page::read(request, env).await,
            Method::Post => page::create(request, env).await,
            Method::Put => page::update(request, env).await,
            _ => method_not_allowed("GET, POST, PUT"),
        },
        "/api/page/preview" if request.method() == Method::Get => page::preview(request, env).await,
        "/api/page/preview" => method_not_allowed("GET"),
        _ => match path.split('/').collect::<Vec<_>>().as_slice() {
            ["", "api", "admin", "pages", code, "payments"] if keys::valid_code(code) => {
                if request.method() != Method::Post {
                    return method_not_allowed("POST");
                }
                admin::confirm_payment(request, env, code).await
            }
            _ => api_error(404, "not_found"),
        },
    }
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

fn api_error(status: u16, error: &str) -> Result<Response> {
    api_response(status, json!({ "error": error }))
}

fn api_response(status: u16, body: Value) -> Result<Response> {
    let mut response = Response::from_json(&body)?.with_status(status);
    secure(
        response.headers_mut(),
        "default-src 'none'; frame-ancestors 'none'",
    )?;
    Ok(response)
}

/// The headers of every answer the Worker makes itself.
fn secure(headers: &mut Headers, content_security_policy: &str) -> Result<()> {
    for (name, value) in [
        ("Cache-Control", "no-store"),
        ("Content-Security-Policy", content_security_policy),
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
    Ok(())
}
