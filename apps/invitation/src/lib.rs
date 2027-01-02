//! The guest pages. This Worker finds one invitation by its address and shows
//! it. It only reads: no write, no API, no owner token and no cookie. The
//! theme's files are served beside it as static assets.

mod invitations;
mod themes;

use invitations::address_lookup::Setting;
use suraluna_store::invitations::guest::Guests;
use worker::{Context, Env, Request, Response, Result, console_error, event};

#[event(fetch)]
async fn fetch(request: Request, env: Env, _: Context) -> Result<Response> {
    let setting = Setting::of(&env);
    let commit = env.var("COMMIT").ok().map(|value| value.to_string());
    // The binding goes straight behind the guests' door; nothing else gets it.
    let guests = Guests::new(env);
    themes::guest_page::serve(request, &guests, &setting, commit.as_deref())
        .await
        .or_else(|error| {
            // Log the variant name only. Error messages may contain request or D1 values.
            let kind: &'static str = error.into();
            console_error!("Request failed ({kind})");
            themes::response::failed()
        })
}
