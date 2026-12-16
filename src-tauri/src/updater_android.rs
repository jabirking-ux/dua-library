#[cfg(not(target_os = "windows"))]
use crate::updater::UpdateCheckResult;

#[cfg(not(target_os = "windows"))]
pub fn check_for_updates(_include_prerelease: bool) -> Result<UpdateCheckResult, String> {
    Err("In-app updates are only supported on Windows.".to_string())
}

#[cfg(not(target_os = "windows"))]
pub fn open_release_page(_url: &str) {}

#[cfg(not(target_os = "windows"))]
pub fn silent_update(_include_prerelease: bool) -> Result<String, String> {
    Err("Silent updates are only supported on Windows.".to_string())
}
