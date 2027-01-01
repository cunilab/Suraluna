use serde_json::{Value, json};
use worker::{Context, Env, Method, Request, Response, Result, event};

#[event(fetch)]
async fn fetch(request: Request, env: Env, _: Context) -> Result<Response> {
    match request.path().as_str() {
        "/api/health" if request.method() == Method::Get => {
            let database = match env.d1("DB") {
                Ok(db) => suraluna_store::is_ready(&db).await.unwrap_or(false),
                Err(_) => false,
            };
            api_response(
                if database { 200 } else { 503 },
                json!({"version": env!("CARGO_PKG_VERSION"), "database": database}),
            )
        }
        "/api/health" => {
            let mut response = api_response(405, json!({"error": "method_not_allowed"}))?;
            response.headers_mut().set("Allow", "GET")?;
            Ok(response)
        }
        _ => api_response(404, json!({"error": "not_found"})),
    }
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
