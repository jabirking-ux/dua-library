use std::process::Command;

#[derive(Debug, Clone)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
}

pub fn check_for_updates(include_prerelease: bool) -> Result<UpdateCheckResult, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let ps_cmd = if include_prerelease {
        "(Invoke-RestMethod -Uri 'https://api.github.com/repos/jabirking-ux/dua-library/releases?per_page=10' -Headers @{'User-Agent'='DuaLibrary'} | Select-Object -First 1).tag_name"
    } else {
        "(Invoke-RestMethod -Uri 'https://api.github.com/repos/jabirking-ux/dua-library/releases/latest' -Headers @{'User-Agent'='DuaLibrary'}).tag_name"
    };

    let output = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_cmd])
        .output()
        .map_err(|e| format!("Failed to check updates: {e}"))?;

    if !output.status.success() {
        return Err("No published GitHub releases found yet.".to_string());
    }

    let tag = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if tag.is_empty() {
        return Err("No published GitHub releases found yet.".to_string());
    }

    let latest_clean = tag.trim_start_matches('v').to_string();
    let update_available = latest_clean != current_version;
    let release_url = format!(
        "https://github.com/jabirking-ux/dua-library/releases/tag/{tag}"
    );

    Ok(UpdateCheckResult {
        current_version,
        latest_version: tag,
        update_available,
        release_url,
    })
}

pub fn open_release_page(url: &str) {
    let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
}
