#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::ptr::{null, null_mut};

use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::Graphics::Gdi::{GetStockObject, COLOR_WINDOW, DEFAULT_GUI_FONT};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, MessageBoxW, PostQuitMessage,
    RegisterClassW, SendMessageW, ShowWindow, TranslateMessage, BM_SETSTATE, BS_DEFPUSHBUTTON,
    CW_USEDEFAULT, MB_ICONERROR, MB_OK, MSG, SW_SHOW, WM_COMMAND, WM_CREATE, WM_DESTROY,
    WM_SETFONT, WNDCLASSW, WS_CHILD, WS_OVERLAPPED, WS_CAPTION, WS_SYSMENU, WS_VISIBLE,
};

const APP_EXE_BYTES: &[u8] = include_bytes!("../../src-tauri/target/release/dua-library.exe");

const ID_BTN_INSTALL: usize = 101;
const ID_BTN_CLOSE: usize = 102;

static mut HWND_STATUS: HWND = null_mut();
static mut HWND_INSTALL_BTN: HWND = null_mut();
static mut INSTALLED: bool = false;

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn install_app() -> Result<PathBuf, String> {
    let local_app_data = env::var("LOCALAPPDATA").unwrap_or_else(|_| ".".to_string());
    let install_dir = PathBuf::from(&local_app_data).join("Dua Library");
    fs::create_dir_all(&install_dir).map_err(|e| format!("Failed to create folder: {e}"))?;

    let exe_path = install_dir.join("dua-library.exe");
    fs::write(&exe_path, APP_EXE_BYTES).map_err(|e| format!("Failed to write executable: {e}"))?;

    let exe_str = exe_path.to_string_lossy().replace('\'', "''");
    let ps_script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $s1 = $ws.CreateShortcut(\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Dua Library.lnk\"); \
         $s1.TargetPath = '{exe_str}'; $s1.Save(); \
         $s2 = $ws.CreateShortcut(\"$env:USERPROFILE\\Desktop\\Dua Library.lnk\"); \
         $s2.TargetPath = '{exe_str}'; $s2.Save();"
    );
    let _ = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_script])
        .output();

    Ok(exe_path)
}

unsafe extern "system" fn wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_CREATE => {
            let hinst = GetModuleHandleW(null());
            let font = GetStockObject(DEFAULT_GUI_FONT as i32);

            let static_cls = to_wide("STATIC");
            let button_cls = to_wide("BUTTON");

            let title_text = to_wide("Dua Library v1.0.0 Setup");
            let hwnd_title = CreateWindowExW(
                0,
                static_cls.as_ptr(),
                title_text.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                24,
                20,
                380,
                24,
                hwnd,
                null_mut(),
                hinst,
                null(),
            );
            SendMessageW(hwnd_title, WM_SETFONT, font as WPARAM, 1);

            let status_text = to_wide(
                "Ready to install Dua Library to:\r\n%LOCALAPPDATA%\\Dua Library\r\n\r\nClick Install to begin.",
            );
            HWND_STATUS = CreateWindowExW(
                0,
                static_cls.as_ptr(),
                status_text.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                24,
                56,
                380,
                72,
                hwnd,
                null_mut(),
                hinst,
                null(),
            );
            SendMessageW(HWND_STATUS, WM_SETFONT, font as WPARAM, 1);

            let install_text = to_wide("Install");
            HWND_INSTALL_BTN = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                install_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON as u32,
                220,
                150,
                92,
                32,
                hwnd,
                ID_BTN_INSTALL as HWND,
                hinst,
                null(),
            );
            SendMessageW(HWND_INSTALL_BTN, WM_SETFONT, font as WPARAM, 1);

            let cancel_text = to_wide("Close");
            let hwnd_close = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                cancel_text.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                322,
                150,
                82,
                32,
                hwnd,
                ID_BTN_CLOSE as HWND,
                hinst,
                null(),
            );
            SendMessageW(hwnd_close, WM_SETFONT, font as WPARAM, 1);
            0
        }
        WM_COMMAND => {
            let id = wparam & 0xFFFF;
            if id == ID_BTN_INSTALL {
                if !INSTALLED {
                    match install_app() {
                        Ok(exe_path) => {
                            INSTALLED = true;
                            let done_msg = to_wide(
                                "Installation complete!\r\nStart Menu and Desktop shortcuts created.",
                            );
                            windows_sys::Win32::UI::WindowsAndMessaging::SetWindowTextW(
                                HWND_STATUS,
                                done_msg.as_ptr(),
                            );
                            let launch_msg = to_wide("Launch");
                            windows_sys::Win32::UI::WindowsAndMessaging::SetWindowTextW(
                                HWND_INSTALL_BTN,
                                launch_msg.as_ptr(),
                            );
                            let _ = SendMessageW(HWND_INSTALL_BTN, BM_SETSTATE, 0, 0);
                            let _ = exe_path;
                        }
                        Err(err) => {
                            let err_w = to_wide(&err);
                            let cap_w = to_wide("Installation Error");
                            MessageBoxW(hwnd, err_w.as_ptr(), cap_w.as_ptr(), MB_OK | MB_ICONERROR);
                        }
                    }
                } else {
                    let local_app_data =
                        env::var("LOCALAPPDATA").unwrap_or_else(|_| ".".to_string());
                    let exe_path = PathBuf::from(&local_app_data)
                        .join("Dua Library")
                        .join("dua-library.exe");
                    let _ = Command::new(&exe_path).spawn();
                    PostQuitMessage(0);
                }
            } else if id == ID_BTN_CLOSE {
                PostQuitMessage(0);
            }
            0
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            0
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

fn main() {
    unsafe {
        let hinst = GetModuleHandleW(null());
        let cls_name = to_wide("DuaLibrarySetupClass");

        let wc = WNDCLASSW {
            style: 0,
            lpfnWndProc: Some(wnd_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: hinst,
            hIcon: null_mut(),
            hCursor: null_mut(),
            hbrBackground: (COLOR_WINDOW + 1) as _,
            lpszMenuName: null(),
            lpszClassName: cls_name.as_ptr(),
        };
        RegisterClassW(&wc);

        let win_title = to_wide("Dua Library Setup");
        let hwnd = CreateWindowExW(
            0,
            cls_name.as_ptr(),
            win_title.as_ptr(),
            WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_VISIBLE,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            440,
            235,
            null_mut(),
            null_mut(),
            hinst,
            null(),
        );

        ShowWindow(hwnd, SW_SHOW);

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
}
