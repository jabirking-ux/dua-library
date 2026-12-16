#[cfg(target_os = "windows")]
use std::process::Command;

#[derive(Debug, Clone)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v');
    let mut parts = clean.split('.').map(|p| {
        p.split('-')
            .next()
            .unwrap_or("0")
            .parse::<u64>()
            .unwrap_or(0)
    });
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

#[cfg(target_os = "windows")]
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

    let update_available = parse_semver(&tag) > parse_semver(&current_version);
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

#[cfg(not(target_os = "windows"))]
pub use crate::updater_android::{check_for_updates, open_release_page, silent_update};

#[cfg(target_os = "windows")]
pub fn open_release_page(url: &str) {
    let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
}



#[cfg(target_os = "windows")]
pub fn silent_update(include_prerelease: bool) -> Result<String, String> {
    let api_url = if include_prerelease {
        "https://api.github.com/repos/jabirking-ux/dua-library/releases?per_page=10"
    } else {
        "https://api.github.com/repos/jabirking-ux/dua-library/releases/latest"
    };
    let ps_cmd = format!(
        "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; \
         $rel = Invoke-RestMethod -Uri '{api_url}' -Headers @{{'User-Agent'='DuaLibrary'}} | Select-Object -First 1; \
         $asset = $rel.assets | Where-Object {{ $_.name -like '*setup*.exe' -or $_.name -eq 'dua-library.exe' }} | Select-Object -First 1; \
         if (-not $asset) {{ throw 'No Windows executable asset found in release.' }}; \
         $dest = Join-Path $env:TEMP ('dua-library-update-' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + '.exe'); \
         Invoke-WebRequest -UseBasicParsing -Uri $asset.browser_download_url -OutFile $dest; \
         Start-Process -FilePath $dest -ArgumentList '--silent' -WindowStyle Hidden"
    );
    let output = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_cmd])
        .output()
        .map_err(|e| format!("Silent update failed: {e}"))?;

    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if err.is_empty() {
            "Silent update failed.".to_string()
        } else {
            err
        });
    }
    Ok("Update downloaded and installing silently in the background.".to_string())
}


