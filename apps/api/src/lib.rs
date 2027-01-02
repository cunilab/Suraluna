//! The only Worker. It answers `/api` and the guest pages; the website's files
//! are served beside it as static assets.

mod clock;
mod invitations;
mod json_body;
mod payments;
mod response;
mod router;
mod themes;

use suraluna_core::api_error::ApiError;
use worker::wasm_bindgen::{JsValue, prelude::wasm_bindgen};
use worker::worker_sys::{ScheduleContext, ScheduledEvent};
use worker::{Context, Env, Request, Response, Result, console_error, console_log, event, js_sys};

#[event(fetch)]
async fn fetch(request: Request, env: Env, _: Context) -> Result<Response> {
    let path = request.path();
    let api = path == "/api" || path.starts_with("/api/");
    let result = if api {
        router::route(request, &env).await
    } else {
        themes::guest_page::serve(request, &env).await
    };
    result.or_else(|error| {
        // Log the variant name only. Error messages may contain request or D1 values.
        let kind: &'static str = error.into();
        console_error!("Request failed ({kind})");
        if api {
            response::api_error(503, ApiError::Unavailable)
        } else {
            themes::guest_page::failed()
        }
    })
}

// workers-rs 0.10's scheduled macro discards the return value. Export the
// handler directly so the runtime receives a rejected promise on failure.
#[wasm_bindgen(wasm_bindgen = worker::wasm_bindgen, wasm_bindgen_futures = worker::wasm_bindgen_futures)]
pub async fn scheduled(
    event: ScheduledEvent,
    env: Env,
    _: ScheduleContext,
) -> std::result::Result<(), JsValue> {
    match invitations::cleanup::run(&env, &event).await {
        Ok(deleted) => {
            console_log!("{deleted}");
            Ok(())
        }
        Err(_) => {
            const MESSAGE: &str = "Invitation cleanup failed";
            console_error!("{MESSAGE}");
            Err(js_sys::Error::new(MESSAGE).into())
        }
    }
}
