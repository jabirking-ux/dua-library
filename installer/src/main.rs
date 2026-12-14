#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::ptr::{null, null_mut};

use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, MAX_PATH, WPARAM};
use windows_sys::Win32::Graphics::Gdi::{
    CreateFontW, GetStockObject, COLOR_WINDOW, DEFAULT_CHARSET, DEFAULT_GUI_FONT,
    DEFAULT_PITCH, FF_SWISS, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY,
};
use windows_sys::Win32::System::Com::CoTaskMemFree;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::Shell::{
    BIF_NEWDIALOGSTYLE, BIF_RETURNONLYFSDIRS, BROWSEINFOW, SHBrowseForFolderW,
    SHGetPathFromIDListW,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, GetWindowTextW,
    MessageBoxW, PostQuitMessage, RegisterClassW, SendMessageW, SetWindowTextW, ShowWindow,
    TranslateMessage, BM_GETCHECK, BM_SETCHECK, BS_AUTOCHECKBOX, BS_DEFPUSHBUTTON,
    CW_USEDEFAULT, ES_AUTOHSCROLL, MB_ICONERROR, MB_OK, MSG, SW_SHOW,
    WM_COMMAND, WM_CREATE, WM_DESTROY, WM_SETFONT, WNDCLASSW, WS_BORDER, WS_CAPTION,
    WS_CHILD, WS_OVERLAPPED, WS_SYSMENU, WS_TABSTOP, WS_VISIBLE,
};

const APP_EXE_BYTES: &[u8] = include_bytes!("../../src-tauri/target/release/dua-library.exe");

const ID_EDIT_PATH: usize = 100;
const ID_BTN_BROWSE: usize = 101;
const ID_CHK_DESKTOP: usize = 102;
const ID_BTN_INSTALL: usize = 103;
const ID_BTN_CLOSE: usize = 104;
const BST_CHECKED: usize = 1;

static mut HWND_PATH_EDIT: HWND = null_mut();
static mut HWND_BROWSE_BTN: HWND = null_mut();
static mut HWND_DESKTOP_CHK: HWND = null_mut();
static mut HWND_STATUS: HWND = null_mut();
static mut HWND_INSTALL_BTN: HWND = null_mut();
static mut INSTALLED_EXE: Option<PathBuf> = None;

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn from_wide(buf: &[u16]) -> String {
    let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..end])
}

unsafe fn browse_folder(owner: HWND) -> Option<String> {
    let title = to_wide("Select Installation Folder");
    let mut display_name = [0u16; MAX_PATH as usize];
    let bi = BROWSEINFOW {
        hwndOwner: owner,
        pidlRoot: null_mut(),
        pszDisplayName: display_name.as_mut_ptr(),
        lpszTitle: title.as_ptr(),
        ulFlags: BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE,
        lpfn: None,
        lParam: 0,
        iImage: 0,
    };
    let pidl = SHBrowseForFolderW(&bi);
    if pidl.is_null() {
        return None;
    }
    let mut path_buf = [0u16; MAX_PATH as usize];
    let ok = SHGetPathFromIDListW(pidl, path_buf.as_mut_ptr());
    CoTaskMemFree(pidl as *const _);
    if ok != 0 {
        let selected = from_wide(&path_buf);
        if !selected.is_empty() {
            return Some(format!("{selected}\\Dua Library"));
        }
    }
    None
}

fn install_app(install_dir: &PathBuf, create_desktop: bool) -> Result<PathBuf, String> {
    let _ = Command::new("taskkill")
        .args(["/F", "/IM", "dua-library.exe"])
        .output();

    fs::create_dir_all(install_dir).map_err(|e| format!("Failed to create folder: {e}"))?;

    let exe_path = install_dir.join("dua-library.exe");
    {
        use std::io::Write;
        let file = fs::File::create(&exe_path).map_err(|e| format!("Failed to create executable: {e}"))?;
        let mut writer = std::io::BufWriter::with_capacity(256 * 1024, file);
        writer.write_all(APP_EXE_BYTES).map_err(|e| format!("Failed to write executable: {e}"))?;
        writer.flush().map_err(|e| format!("Failed to flush executable: {e}"))?;
    }

    let exe_str = exe_path.to_string_lossy().replace('\'', "''");
    let desktop_cmd = if create_desktop {
        format!(
            "$s2 = $ws.CreateShortcut(\"$env:USERPROFILE\\Desktop\\Islamic Duas.lnk\"); \
             $s2.TargetPath = '{exe_str}'; $s2.IconLocation = '{exe_str},0'; $s2.Save();"
        )
    } else {
        String::new()
    };

    let ps_script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $s1 = $ws.CreateShortcut(\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Islamic Duas.lnk\"); \
         $s1.TargetPath = '{exe_str}'; $s1.IconLocation = '{exe_str},0'; $s1.Save(); \
         {desktop_cmd}"
    );
    let _ = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_script])
        .spawn();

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
            let font_name = to_wide("Segoe UI");
            let mut font = CreateFontW(
                -14,
                0,
                0,
                0,
                400,
                0,
                0,
                0,
                DEFAULT_CHARSET as u32,
                OUT_DEFAULT_PRECIS as u32,
                CLIP_DEFAULT_PRECIS as u32,
                CLEARTYPE_QUALITY as u32,
                (DEFAULT_PITCH | FF_SWISS) as u32,
                font_name.as_ptr(),
            );
            if font.is_null() {
                font = GetStockObject(DEFAULT_GUI_FONT as i32);
            }
            let title_font = CreateFontW(
                -19,
                0,
                0,
                0,
                600,
                0,
                0,
                0,
                DEFAULT_CHARSET as u32,
                OUT_DEFAULT_PRECIS as u32,
                CLIP_DEFAULT_PRECIS as u32,
                CLEARTYPE_QUALITY as u32,
                (DEFAULT_PITCH | FF_SWISS) as u32,
                font_name.as_ptr(),
            );

            let static_cls = to_wide("STATIC");
            let edit_cls = to_wide("EDIT");
            let button_cls = to_wide("BUTTON");

            // Header Title
            let title_text = to_wide("Dua Library Setup");
            let hwnd_title = CreateWindowExW(
                0,
                static_cls.as_ptr(),
                title_text.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                24,
                20,
                430,
                28,
                hwnd,
                null_mut(),
                hinst,
                null(),
            );
            SendMessageW(
                hwnd_title,
                WM_SETFONT,
                if title_font.is_null() { font } else { title_font } as WPARAM,
                1,
            );

            let sub_text = to_wide("Personal Islamic Dua Library (v1.0.0)");
            let hwnd_sub = CreateWindowExW(
                0,
                static_cls.as_ptr(),
                sub_text.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                24,
                50,
                430,
                20,
                hwnd,
                null_mut(),
                hinst,
                null(),
            );
            SendMessageW(hwnd_sub, WM_SETFONT, font as WPARAM, 1);

            // Folder label
            let folder_lbl = to_wide("Install Location:");
            let hwnd_lbl = CreateWindowExW(
                0,
                static_cls.as_ptr(),
                folder_lbl.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                24,
                88,
                430,
                20,
                hwnd,
                null_mut(),
                hinst,
                null(),
            );
            SendMessageW(hwnd_lbl, WM_SETFONT, font as WPARAM, 1);

            // Editable Path Box
            let local_app_data = env::var("LOCALAPPDATA").unwrap_or_else(|_| "C:\\".to_string());
            let default_dir = to_wide(&format!("{local_app_data}\\Dua Library"));
            HWND_PATH_EDIT = CreateWindowExW(
                0,
                edit_cls.as_ptr(),
                default_dir.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_BORDER | WS_TABSTOP | ES_AUTOHSCROLL as u32,
                24,
                112,
                340,
                28,
                hwnd,
                ID_EDIT_PATH as HWND,
                hinst,
                null(),
            );
            SendMessageW(HWND_PATH_EDIT, WM_SETFONT, font as WPARAM, 1);

            // Browse Button
            let browse_text = to_wide("Browse...");
            HWND_BROWSE_BTN = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                browse_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP,
                372,
                111,
                84,
                30,
                hwnd,
                ID_BTN_BROWSE as HWND,
                hinst,
                null(),
            );
            SendMessageW(HWND_BROWSE_BTN, WM_SETFONT, font as WPARAM, 1);

            // Desktop Shortcut Checkbox
            let chk_text = to_wide("Create Desktop shortcut");
            HWND_DESKTOP_CHK = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                chk_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP | BS_AUTOCHECKBOX as u32,
                24,
                154,
                240,
                22,
                hwnd,
                ID_CHK_DESKTOP as HWND,
                hinst,
                null(),
            );
            SendMessageW(HWND_DESKTOP_CHK, WM_SETFONT, font as WPARAM, 1);
            SendMessageW(HWND_DESKTOP_CHK, BM_SETCHECK, BST_CHECKED as WPARAM, 0);

            // Status
            let status_text = to_wide("Ready to install.");
            HWND_STATUS = CreateWindowExW(
                0,
                static_cls.as_ptr(),
                status_text.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                24,
                190,
                430,
                22,
                hwnd,
                null_mut(),
                hinst,
                null(),
            );
            SendMessageW(HWND_STATUS, WM_SETFONT, font as WPARAM, 1);

            // Install / Launch Button
            let install_text = to_wide("Install");
            HWND_INSTALL_BTN = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                install_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP | BS_DEFPUSHBUTTON as u32,
                264,
                226,
                96,
                34,
                hwnd,
                ID_BTN_INSTALL as HWND,
                hinst,
                null(),
            );
            SendMessageW(HWND_INSTALL_BTN, WM_SETFONT, font as WPARAM, 1);

            // Close Button
            let cancel_text = to_wide("Close");
            let hwnd_close = CreateWindowExW(
                0,
                button_cls.as_ptr(),
                cancel_text.as_ptr(),
                WS_CHILD | WS_VISIBLE | WS_TABSTOP,
                368,
                226,
                88,
                34,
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
            if id == ID_BTN_BROWSE {
                if let Some(folder) = browse_folder(hwnd) {
                    let w = to_wide(&folder);
                    SetWindowTextW(HWND_PATH_EDIT, w.as_ptr());
                }
            } else if id == ID_BTN_INSTALL {
                if let Some(ref exe_path) = INSTALLED_EXE {
                    let _ = Command::new(exe_path).spawn();
                    PostQuitMessage(0);
                } else {
                    let mut buf = [0u16; MAX_PATH as usize];
                    GetWindowTextW(HWND_PATH_EDIT, buf.as_mut_ptr(), MAX_PATH as i32);
                    let dir_str = from_wide(&buf).trim().to_string();
                    if dir_str.is_empty() {
                        let msg = to_wide("Please select an installation folder.");
                        let cap = to_wide("Invalid Folder");
                        MessageBoxW(hwnd, msg.as_ptr(), cap.as_ptr(), MB_OK | MB_ICONERROR);
                        return 0;
                    }
                    let create_desktop =
                        SendMessageW(HWND_DESKTOP_CHK, BM_GETCHECK, 0, 0) == BST_CHECKED as isize;
                    match install_app(&PathBuf::from(dir_str), create_desktop) {
                        Ok(exe_path) => {
                            INSTALLED_EXE = Some(exe_path);
                            let done_msg = to_wide("Installation complete! Ready to launch.");
                            SetWindowTextW(HWND_STATUS, done_msg.as_ptr());
                            let launch_msg = to_wide("Launch");
                            SetWindowTextW(HWND_INSTALL_BTN, launch_msg.as_ptr());
                        }
                        Err(err) => {
                            let err_w = to_wide(&err);
                            let cap_w = to_wide("Installation Error");
                            MessageBoxW(hwnd, err_w.as_ptr(), cap_w.as_ptr(), MB_OK | MB_ICONERROR);
                        }
                    }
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
    if env::args().any(|a| a == "--silent" || a == "/S" || a == "-s") {
        let local_app_data = env::var("LOCALAPPDATA").unwrap_or_else(|_| "C:\\".to_string());
        let install_dir = PathBuf::from(&local_app_data).join("Dua Library");
        if let Ok(exe_path) = install_app(&install_dir, true) {
            let _ = Command::new(exe_path).spawn();
        }
        return;
    }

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
            492,
            316,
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
