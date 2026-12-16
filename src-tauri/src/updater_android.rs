#[cfg(not(target_os = "windows"))]
use crate::updater::UpdateCheckResult;

#[cfg(not(target_os = "windows"))]
fn releases_url(include_prerelease: bool) -> String {
    if include_prerelease {
        "https://github.com/jabirking-ux/dua-library/releases".to_string()
    } else {
        "https://github.com/jabirking-ux/dua-library/releases/latest".to_string()
    }
}

#[cfg(not(target_os = "windows"))]
pub fn check_for_updates(include_prerelease: bool) -> Result<UpdateCheckResult, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    Ok(UpdateCheckResult {
        current_version: current_version.clone(),
        latest_version: current_version,
        update_available: false,
        release_url: releases_url(include_prerelease),
    })
}

#[cfg(target_os = "android")]
pub fn open_release_page(url: &str) {
    let _ = std::process::Command::new("am")
        .args(["start", "-a", "android.intent.action.VIEW", "-d", url])
        .spawn();
}

#[cfg(all(not(target_os = "windows"), not(target_os = "android")))]
pub fn open_release_page(_url: &str) {}

#[cfg(target_os = "android")]
pub fn silent_update(include_prerelease: bool) -> Result<String, String> {
    let url = releases_url(include_prerelease);
    open_release_page(&url);
    Ok("Opened GitHub Releases in browser to download the latest Android APK.".to_string())
}

#[cfg(all(not(target_os = "windows"), not(target_os = "android")))]
pub fn silent_update(_include_prerelease: bool) -> Result<String, String> {
    Err("Silent updates are only supported on Windows.".to_string())
}
