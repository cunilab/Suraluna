//! The website's 404 page, for every path that is neither the API nor a file of
//! the website, `/<address>` among them.

use worker::{Env, Response, Result};

pub async fn not_found(env: &Env) -> Result<Response> {
    // The asset server knows 404.html as /404. The host name is not used.
    let mut page = env
        .assets("ASSETS")?
        .fetch("https://assets.local/404", None)
        .await?;
    // The headers of `_headers` come with the asset.
    let headers = page.headers().clone();
    headers.set("Cache-Control", "no-store")?;
    headers.delete("ETag")?;
    Ok(Response::from_bytes(page.bytes().await?)?
        .with_headers(headers)
        .with_status(404))
}
