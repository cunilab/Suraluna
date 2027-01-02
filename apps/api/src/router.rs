//! Which area answers which `/api` path.

use crate::invitations::{code, create, read, update};
use crate::payments::{confirm, owner_token};
use crate::response::{api_error, api_response, method_not_allowed};
use crate::themes::preview;
use serde_json::json;
use suraluna_core::api_error::ApiError;
use worker::{Env, Request, Response, Result};

pub async fn route(request: Request, env: &Env) -> Result<Response> {
    let path = request.path();
    if (path == "/api/admin" || path.starts_with("/api/admin/"))
        && !owner_token::authorized(&request, env)
    {
        let mut response = api_error(401, ApiError::Unauthorized)?;
        response.headers_mut().set("WWW-Authenticate", "Bearer")?;
        return Ok(response);
    }
    // The text as sent: workers-rs reads a method it does not know as GET.
    let method = request.inner().method();
    match path.as_str() {
        "/api/health" if method == "GET" => {
            let database = match env.d1("DB") {
                Ok(db) => suraluna_store::is_ready(&db).await.is_ok(),
                Err(_) => false,
            };
            // Set by a deploy, so that it can be checked; none locally.
            let commit = env.var("COMMIT").ok().map(|commit| commit.to_string());
            api_response(
                if database { 200 } else { 503 },
                json!({
                    "version": env!("CARGO_PKG_VERSION"),
                    "commit": commit,
                    "database": database,
                }),
            )
        }
        "/api/health" => method_not_allowed("GET"),
        "/api/invitations" => match method.as_str() {
            "GET" => read::read(request, env).await,
            "POST" => create::create(request, env).await,
            "PUT" => update::update(request, env).await,
            _ => method_not_allowed("GET, POST, PUT"),
        },
        "/api/invitations/preview" if method == "GET" => preview::preview(request, env).await,
        "/api/invitations/preview" => method_not_allowed("GET"),
        _ => match path.split('/').collect::<Vec<_>>().as_slice() {
            ["", "api", "admin", "invitations", code, "payments"] if code::is_valid(code) => {
                if method != "POST" {
                    return method_not_allowed("POST");
                }
                confirm::confirm(request, env, code).await
            }
            _ => api_error(404, ApiError::NotFound),
        },
    }
}
