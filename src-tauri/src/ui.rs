use crate::backup;
use crate::db;
use crate::models::{
    BackupPreview, Category, Dua, DuaFilter, DuaImage, DuaImageSection, DuaMixedSection,
    DuaReference, DuaSectionType, Tag,
};
use crate::storage;
use crate::updater;
use eframe::egui::{self, Color32, Rounding, Margin, RichText, Stroke, Vec2};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::mpsc::Receiver;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum NavTab {
    Library,
    Search,
    Favorites,
    Categories,
    Backup,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
enum ThemeMode {
    System,
    Light,
    Dark,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
struct AppSettings {
    theme: ThemeMode,
    include_prerelease: bool,
    auto_install_updates: bool,
    #[serde(default)]
    pub auto_cache_webp: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: ThemeMode::System,
            include_prerelease: false,
            auto_install_updates: true,
            auto_cache_webp: false,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum SortOrder {
    RecentlyUpdated,
    RecentlyAdded,
    Alphabetical,
}

impl SortOrder {
    fn as_db_str(&self) -> &'static str {
        match self {
            SortOrder::RecentlyUpdated => "updated_desc",
            SortOrder::RecentlyAdded => "created_desc",
            SortOrder::Alphabetical => "title_asc",
        }
    }

    fn label(&self) -> &'static str {
        match self {
            SortOrder::RecentlyUpdated => "Recently Updated",
            SortOrder::RecentlyAdded => "Recently Added",
            SortOrder::Alphabetical => "Alphabetical",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum ActiveView {
    Tab(NavTab),
    Reader(String),
    Editor(Option<String>),
}

struct Palette {
    is_dark: bool,
    bg: Color32,
    surface: Color32,
    surface_alt: Color32,
    text: Color32,
    text_muted: Color32,
    accent: Color32,
    accent_soft: Color32,
    accent_text: Color32,
    border: Color32,
    danger: Color32,
}

impl Palette {
    fn light() -> Self {
        Self {
            is_dark: false,
            bg: Color32::from_rgb(0xF4, 0xF6, 0xF5),
            surface: Color32::from_rgba_unmultiplied(0xFF, 0xFF, 0xFF, 236),
            surface_alt: Color32::from_rgba_unmultiplied(0xE9, 0xEF, 0xED, 220),
            text: Color32::from_rgb(0x12, 0x18, 0x16),
            text_muted: Color32::from_rgb(0x54, 0x62, 0x5D),
            accent: Color32::from_rgb(0x1A, 0x6B, 0x58),
            accent_soft: Color32::from_rgba_unmultiplied(0x1A, 0x6B, 0x58, 28),
            accent_text: Color32::WHITE,
            border: Color32::from_rgba_unmultiplied(0xBE, 0xCB, 0xC6, 175),
            danger: Color32::from_rgb(0xC6, 0x3A, 0x3A),
        }
    }

    fn dark() -> Self {
        Self {
            is_dark: true,
            bg: Color32::from_rgb(0x0A, 0x0E, 0x0D),
            surface: Color32::from_rgba_unmultiplied(0x14, 0x1C, 0x1A, 226),
            surface_alt: Color32::from_rgba_unmultiplied(0x1E, 0x28, 0x25, 210),
            text: Color32::from_rgb(0xF4, 0xF7, 0xF5),
            text_muted: Color32::from_rgb(0x96, 0xA6, 0xA0),
            accent: Color32::from_rgb(0x52, 0xB7, 0x9E),
            accent_soft: Color32::from_rgba_unmultiplied(0x52, 0xB7, 0x9E, 36),
            accent_text: Color32::from_rgb(0x0A, 0x0E, 0x0D),
            border: Color32::from_rgba_unmultiplied(0xFF, 0xFF, 0xFF, 30),
            danger: Color32::from_rgb(0xE5, 0x6B, 0x6B),
        }
    }
}

#[derive(Default)]
struct DuaEditorState {
    editing_id: Option<String>,
    title: String,
    notes: String,
    category_id: Option<String>,
    selected_tag_ids: Vec<String>,
    ref_source: String,
    ref_reference: String,
    ref_collection: String,
    ref_authenticity: String,
    dua_images: Vec<DuaImage>,
    meaning_text: String,
    meaning_images: Vec<DuaImage>,
    benefits_text: String,
    benefits_images: Vec<DuaImage>,
    is_favorite: bool,
    created_at: String,
}

struct ImageViewerState {
    uri: String,
    zoom: f32,
    target_zoom: f32,
    pan: Vec2,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum QuickFilter {
    All,
    HasImages,
    HasMeaning,
    HasBenefits,
}

impl QuickFilter {
    fn label(&self) -> &'static str {
        match self {
            QuickFilter::All => "All",
            QuickFilter::HasImages => "With Images",
            QuickFilter::HasMeaning => "With Meaning",
            QuickFilter::HasBenefits => "With Benefits",
        }
    }
}

pub struct DuaLibraryApp {
    conn: Connection,
    data_dir: PathBuf,
    theme: ThemeMode,
    include_prerelease: bool,
    auto_install_updates: bool,
    auto_cache_webp: bool,
    view: ActiveView,
    last_tab: NavTab,

    categories: Vec<Category>,
    tags: Vec<Tag>,
    duas: Vec<Dua>,

    selected_category_id: Option<String>,
    sort_order: SortOrder,
    search_query: String,
    quick_filter: QuickFilter,
    reader_font_scale: f32,
    command_palette_open: bool,
    command_palette_query: String,

    new_category_name: String,
    renaming_category_id: Option<String>,
    renaming_category_name: String,
    new_tag_name: String,

    editor: DuaEditorState,
    reader_dua: Option<Dua>,
    image_viewer: Option<ImageViewerState>,

    backup_preview: Option<(String, BackupPreview)>,
    status_message: Option<(String, bool)>,
    update_rx: Option<Receiver<(String, bool)>>,
    startup_update_rx: Option<Receiver<updater::UpdateCheckResult>>,
    startup_update_prompt: Option<updater::UpdateCheckResult>,
    fonts_loaded: bool,
}

impl DuaLibraryApp {
    pub fn new(conn: Connection, data_dir: PathBuf) -> Self {
        let settings = Self::load_settings(&data_dir);
        #[cfg(not(target_os = "android"))]
        let startup_update_rx = {
            let (tx, rx) = std::sync::mpsc::channel();
            let include_prerelease = settings.include_prerelease;
            std::thread::spawn(move || {
                if let Ok(info) = updater::check_for_updates(include_prerelease) {
                    if info.update_available {
                        let _ = tx.send(info);
                    }
                }
            });
            Some(rx)
        };
        #[cfg(target_os = "android")]
        let startup_update_rx = None;
        let mut app = Self {
            conn,
            data_dir,
            theme: settings.theme,
            include_prerelease: settings.include_prerelease,
            auto_install_updates: settings.auto_install_updates,
            auto_cache_webp: settings.auto_cache_webp,
            view: ActiveView::Tab(NavTab::Library),
            last_tab: NavTab::Library,
            categories: Vec::new(),
            tags: Vec::new(),
            duas: Vec::new(),
            selected_category_id: None,
            sort_order: SortOrder::RecentlyUpdated,
            search_query: String::new(),
            quick_filter: QuickFilter::All,
            reader_font_scale: 1.0,
            command_palette_open: false,
            command_palette_query: String::new(),
            new_category_name: String::new(),
            renaming_category_id: None,
            renaming_category_name: String::new(),
            new_tag_name: String::new(),
            editor: DuaEditorState::default(),
            reader_dua: None,
            image_viewer: None,
            backup_preview: None,
            status_message: None,
            update_rx: None,
            startup_update_rx,
            startup_update_prompt: None,
            fonts_loaded: false,
        };
        app.refresh_all();
        app
    }

    fn set_status(&mut self, msg: impl Into<String>, is_error: bool) {
        self.status_message = Some((msg.into(), is_error));
    }

    fn load_settings(data_dir: &std::path::Path) -> AppSettings {
        let path = data_dir.join("settings.json");
        std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    }

    fn save_settings(&self) {
        let settings = AppSettings {
            theme: self.theme,
            include_prerelease: self.include_prerelease,
            auto_install_updates: self.auto_install_updates,
            auto_cache_webp: self.auto_cache_webp,
        };
        if let Ok(json) = serde_json::to_string_pretty(&settings) {
            let _ = std::fs::write(self.data_dir.join("settings.json"), json);
        }
    }

    fn refresh_all(&mut self) {
        self.categories = db::list_categories(&self.conn).unwrap_or_default();
        self.tags = db::list_tags(&self.conn).unwrap_or_default();
        self.refresh_duas();
    }

    fn refresh_duas(&mut self) {
        let filter = match &self.view {
            ActiveView::Tab(NavTab::Favorites) => DuaFilter {
                favorites_only: Some(true),
                sort_order: Some(self.sort_order.as_db_str().to_string()),
                ..Default::default()
            },
            ActiveView::Tab(NavTab::Search) => DuaFilter {
                search_query: if self.search_query.trim().is_empty() {
                    None
                } else {
                    Some(self.search_query.trim().to_string())
                },
                sort_order: Some(self.sort_order.as_db_str().to_string()),
                ..Default::default()
            },
            _ => DuaFilter {
                category_id: self.selected_category_id.clone(),
                sort_order: Some(self.sort_order.as_db_str().to_string()),
                ..Default::default()
            },
        };
        self.duas = db::list_duas(&self.conn, &filter).unwrap_or_default();
    }

    fn open_reader(&mut self, dua_id: &str) {
        match db::get_dua_by_id(&self.conn, dua_id) {
            Ok(Some(dua)) => {
                self.reader_dua = Some(dua);
                self.view = ActiveView::Reader(dua_id.to_string());
            }
            Ok(None) => self.set_status("Dua not found", true),
            Err(e) => self.set_status(format!("Failed to load Dua: {e}"), true),
        }
    }

    fn open_editor_new(&mut self) {
        let id = Uuid::new_v4().to_string();
        self.editor = DuaEditorState {
            editing_id: None,
            created_at: chrono::Utc::now().to_rfc3339(),
            ..Default::default()
        };
        self.editor.editing_id = Some(id);
        // Track whether it's new by checking if it exists in DB or using a flag;
        // actually save_dua handles upsert cleanly!
        self.view = ActiveView::Editor(None);
    }

    fn open_editor_existing(&mut self, dua: &Dua) {
        let r = dua.reference.clone().unwrap_or_default();
        self.editor = DuaEditorState {
            editing_id: Some(dua.id.clone()),
            title: dua.title.clone(),
            notes: dua.notes.clone().unwrap_or_default(),
            category_id: dua.category.as_ref().map(|c| c.id.clone()),
            selected_tag_ids: dua.tags.iter().map(|t| t.id.clone()).collect(),
            ref_source: r.source.unwrap_or_default(),
            ref_reference: r.reference.unwrap_or_default(),
            ref_collection: r.collection.unwrap_or_default(),
            ref_authenticity: r.authenticity_info.unwrap_or_default(),
            dua_images: dua.dua_section.images.clone(),
            meaning_text: dua.meaning_section.text.clone(),
            meaning_images: dua.meaning_section.images.clone(),
            benefits_text: dua.benefits_section.text.clone(),
            benefits_images: dua.benefits_section.images.clone(),
            is_favorite: dua.is_favorite,
            created_at: dua.created_at.clone(),
        };
        self.view = ActiveView::Editor(Some(dua.id.clone()));
    }

    fn pick_and_import_images(&mut self, section: DuaSectionType) {
        let dua_id = self
            .editor
            .editing_id
            .clone()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        self.editor.editing_id = Some(dua_id.clone());

        #[cfg(not(target_os = "android"))]
        let picked_paths = rfd::FileDialog::new()
            .add_filter("Images", &["png", "jpg", "jpeg", "webp", "bmp", "gif"])
            .pick_files();
        #[cfg(target_os = "android")]
        let picked_paths: Option<Vec<PathBuf>> = {
            let found = crate::ui_android::pick_import_images(&self.data_dir);
            if found.is_none() {
                let import_dir = self.data_dir.join("import_images");
                self.set_status(
                    format!(
                        "No images found in {}. Place .png/.jpg/.jpeg/.webp files there to import.",
                        import_dir.display()
                    ),
                    true,
                );
            }
            found
        };

        if let Some(paths) = picked_paths
        {
            let target_vec = match section {
                DuaSectionType::Dua => &mut self.editor.dua_images,
                DuaSectionType::Meaning => &mut self.editor.meaning_images,
                DuaSectionType::Benefits => &mut self.editor.benefits_images,
            };

            let mut imported = 0usize;
            for path in paths {
                let order = target_vec.len() as i64;
                if let Some(path_str) = path.to_str() {
                    match storage::import_image_file(
                        &self.data_dir,
                        path_str,
                        &dua_id,
                        section.clone(),
                        order,
                    ) {
                        Ok(img) => {
                            if self.auto_cache_webp {
                                let _ = storage::cache_image_as_webp(
                                    &self.data_dir,
                                    path_str,
                                    &img.id,
                                );
                            }
                            target_vec.push(img);
                            imported += 1;
                        }
                        Err(e) => {
                            self.status_message = Some((format!("Image import error: {e}"), true));
                        }
                    }
                }
            }
            if imported > 0 {
                self.set_status(format!("Imported {imported} image(s)"), false);
            }
        }
    }

    fn save_editor(&mut self) {
        let title = self.editor.title.trim().to_string();
        if title.is_empty() {
            self.set_status("Title is required", true);
            return;
        }

        let dua_id = self
            .editor
            .editing_id
            .clone()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let now = chrono::Utc::now().to_rfc3339();

        let category = self
            .editor
            .category_id
            .as_ref()
            .and_then(|cid| self.categories.iter().find(|c| &c.id == cid).cloned());

        let tags: Vec<Tag> = self
            .tags
            .iter()
            .filter(|t| self.editor.selected_tag_ids.contains(&t.id))
            .cloned()
            .collect();

        let reference = if self.editor.ref_source.trim().is_empty()
            && self.editor.ref_reference.trim().is_empty()
            && self.editor.ref_collection.trim().is_empty()
            && self.editor.ref_authenticity.trim().is_empty()
        {
            None
        } else {
            Some(DuaReference {
                source: non_empty(&self.editor.ref_source),
                reference: non_empty(&self.editor.ref_reference),
                collection: non_empty(&self.editor.ref_collection),
                authenticity_info: non_empty(&self.editor.ref_authenticity),
            })
        };

        let mut dua_imgs = self.editor.dua_images.clone();
        for (i, img) in dua_imgs.iter_mut().enumerate() {
            img.display_order = i as i64;
        }
        let mut meaning_imgs = self.editor.meaning_images.clone();
        for (i, img) in meaning_imgs.iter_mut().enumerate() {
            img.display_order = i as i64;
        }
        let mut benefits_imgs = self.editor.benefits_images.clone();
        for (i, img) in benefits_imgs.iter_mut().enumerate() {
            img.display_order = i as i64;
        }

        let dua = Dua {
            id: dua_id.clone(),
            title,
            notes: non_empty(&self.editor.notes),
            category,
            tags,
            is_favorite: self.editor.is_favorite,
            dua_section: DuaImageSection { images: dua_imgs },
            meaning_section: DuaMixedSection {
                text: self.editor.meaning_text.clone(),
                images: meaning_imgs,
            },
            benefits_section: DuaMixedSection {
                text: self.editor.benefits_text.clone(),
                images: benefits_imgs,
            },
            reference,
            created_at: if self.editor.created_at.is_empty() {
                now.clone()
            } else {
                self.editor.created_at.clone()
            },
            updated_at: now,
        };

        match db::save_dua(&mut self.conn, &dua) {
            Ok(saved) => {
                self.refresh_all();
                self.reader_dua = Some(saved.clone());
                self.view = ActiveView::Reader(saved.id);
                self.set_status("Dua saved", false);
            }
            Err(e) => self.set_status(format!("Failed to save Dua: {e}"), true),
        }
    }

    fn install_bundled_fonts(ctx: &egui::Context) {
        const INTER_ZIP: &[u8] = include_bytes!("../assets/inter.zip");
        let cursor = std::io::Cursor::new(INTER_ZIP);
        if let Ok(mut archive) = zip::ZipArchive::new(cursor) {
            if let Ok(mut file) = archive.by_index(0) {
                let mut ttf_bytes = Vec::new();
                if std::io::Read::read_to_end(&mut file, &mut ttf_bytes).is_ok()
                    && !ttf_bytes.is_empty()
                {
                    let mut fonts = egui::FontDefinitions::default();
                    fonts.font_data.insert(
                        "inter".to_owned(),
                        egui::FontData::from_owned(ttf_bytes),
                    );
                    if let Some(family) = fonts.families.get_mut(&egui::FontFamily::Proportional) {
                        family.insert(0, "inter".to_owned());
                        for (name, path) in [
                            ("win_tahoma", r"C:\Windows\Fonts\tahoma.ttf"),
                            ("win_arial", r"C:\Windows\Fonts\arial.ttf"),
                            ("win_segoeui", r"C:\Windows\Fonts\segoeui.ttf"),
                        ] {
                            if let Ok(bytes) = std::fs::read(path) {
                                fonts.font_data.insert(
                                    name.to_owned(),
                                    egui::FontData::from_owned(bytes),
                                );
                                family.push(name.to_owned());
                            }
                        }
                    }
                    ctx.set_fonts(fonts);
                }
            }
        }
    }

    fn apply_theme(&mut self, ctx: &egui::Context) -> Palette {
        if !self.fonts_loaded {
            self.fonts_loaded = true;
            Self::install_bundled_fonts(ctx);
        }
        let is_dark = match self.theme {
            ThemeMode::Light => false,
            ThemeMode::Dark => true,
            ThemeMode::System => ctx.style().visuals.dark_mode,
        };
        let pal = if is_dark {
            Palette::dark()
        } else {
            Palette::light()
        };

        let mut visuals = if is_dark {
            egui::Visuals::dark()
        } else {
            egui::Visuals::light()
        };
        visuals.panel_fill = pal.bg;
        visuals.window_fill = pal.surface;
        visuals.extreme_bg_color = pal.surface_alt;
        visuals.widgets.noninteractive.bg_fill = pal.surface;
        visuals.widgets.noninteractive.fg_stroke = Stroke::new(1.0_f32, pal.text);
        visuals.widgets.inactive.bg_fill = pal.surface_alt;
        visuals.widgets.inactive.fg_stroke = Stroke::new(1.0_f32, pal.text);
        visuals.widgets.hovered.bg_fill = pal.surface_alt;
        visuals.widgets.hovered.bg_stroke = Stroke::new(1.0_f32, pal.accent);
        visuals.widgets.active.bg_fill = pal.accent_soft;
        visuals.widgets.active.bg_stroke = Stroke::new(1.5_f32, pal.accent);
        visuals.selection.bg_fill = pal.accent;
        visuals.selection.stroke = Stroke::new(1.0_f32, pal.accent_text);
        visuals.widgets.noninteractive.rounding = Rounding::same(10.0);
        visuals.widgets.inactive.rounding = Rounding::same(10.0);
        visuals.widgets.hovered.rounding = Rounding::same(10.0);
        visuals.widgets.active.rounding = Rounding::same(10.0);
        visuals.window_rounding = Rounding::same(14.0);
        visuals.window_shadow = egui::epaint::Shadow {
            offset: Vec2::new(0.0, 6.0),
            blur: 20.0,
            spread: 0.0,
            color: Color32::from_black_alpha(32),
        };
        ctx.set_visuals(visuals);

        ctx.style_mut(|style| {
            style.animation_time = 0.22;
            style.spacing.item_spacing = Vec2::new(10.0, 11.0);
            style.spacing.button_padding = Vec2::new(16.0, 9.5);
            style.spacing.text_edit_width = 320.0;
            style.spacing.scroll.bar_width = 7.0;
            style.spacing.scroll.bar_inner_margin = 4.0;
            style.text_styles.insert(
                egui::TextStyle::Body,
                egui::FontId::proportional(14.5),
            );
            style.text_styles.insert(
                egui::TextStyle::Button,
                egui::FontId::proportional(14.0),
            );
            style.text_styles.insert(
                egui::TextStyle::Heading,
                egui::FontId::proportional(24.0),
            );
            style.text_styles.insert(
                egui::TextStyle::Small,
                egui::FontId::proportional(12.0),
            );
            style.text_styles.insert(
                egui::TextStyle::Name("Headline".into()),
                egui::FontId::proportional(17.0),
            );
        });
        pal
    }
}

fn non_empty(s: &str) -> Option<String> {
    let t = s.trim();
    if t.is_empty() {
        None
    } else {
        Some(t.to_string())
    }
}

fn file_uri(path: &str) -> String {
    storage::to_egui_file_uri(path)
}

impl eframe::App for DuaLibraryApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        if let Some(rx) = &self.update_rx {
            if let Ok((msg, is_err)) = rx.try_recv() {
                self.set_status(msg, is_err);
                self.update_rx = None;
            } else {
                ctx.request_repaint_after(std::time::Duration::from_millis(100));
            }
        }
        let pal = self.apply_theme(ctx);

        // Global keyboard shortcuts
        if ctx.input(|i| i.modifiers.command && i.key_pressed(egui::Key::K)) {
            self.command_palette_open = !self.command_palette_open;
            self.command_palette_query.clear();
        }
        if ctx.input(|i| i.modifiers.command && i.key_pressed(egui::Key::N)) {
            self.open_editor_new();
        }
        if ctx.input(|i| i.key_pressed(egui::Key::Escape)) {
            if self.image_viewer.is_some() {
                self.image_viewer = None;
            } else if self.command_palette_open {
                self.command_palette_open = false;
            }
        }

        // Left navigation rail
        let is_mobile = cfg!(target_os = "android") || ctx.screen_rect().width() < 680.0;
        let is_dark_bg = pal.bg.r() < 128;
        let rail_bg = if is_dark_bg {
            Color32::from_rgb(22, 27, 25)
        } else {
            Color32::from_rgb(245, 247, 246)
        };
        if is_mobile {
            egui::TopBottomPanel::bottom("mobile_nav")
                .frame(
                    egui::Frame::none()
                        .fill(rail_bg)
                        .stroke(Stroke::new(1.0_f32, pal.border))
                        .inner_margin(Margin::symmetric(10.0, 8.0)),
                )
                .show(ctx, |ui| {
                    let tabs = [
                        (NavTab::Library, "Library"),
                        (NavTab::Search, "Search"),
                        (NavTab::Favorites, "Favorites"),
                        (NavTab::Categories, "Tags"),
                        (NavTab::Backup, "Backup"),
                    ];
                    ui.columns(tabs.len(), |cols| {
                        for (idx, (tab, label)) in tabs.into_iter().enumerate() {
                            let active = matches!(&self.view, ActiveView::Tab(t) if *t == tab);
                            let btn = egui::Button::new(
                                RichText::new(label)
                                    .size(12.0)
                                    .strong()
                                    .color(if active { pal.accent_text } else { pal.text_muted }),
                            )
                            .fill(if active { pal.accent } else { Color32::TRANSPARENT })
                            .stroke(Stroke::NONE)
                            .rounding(Rounding::same(10.0))
                            .min_size(Vec2::new(cols[idx].available_width(), 38.0));
                            if cols[idx].add(btn).clicked() {
                                self.last_tab = tab;
                                self.view = ActiveView::Tab(tab);
                                self.refresh_duas();
                            }
                        }
                    });
                });
        } else {
            let inactive_text = if is_dark_bg {
                Color32::WHITE
            } else {
                Color32::from_rgb(17, 24, 21)
            };
            egui::SidePanel::left("nav_rail")
                .exact_width(220.0)
                .resizable(false)
                .frame(
                    egui::Frame::none()
                        .fill(pal.bg)
                        .stroke(Stroke::NONE)
                        .inner_margin(Margin::symmetric(14.0, 18.0)),
                )
                .show(ctx, |ui| {
                    ui.painter().rect_filled(ui.max_rect(), Rounding::ZERO, pal.bg);
                    ui.horizontal(|ui| {
                        egui::Frame::none()
                            .fill(pal.accent)
                            .rounding(Rounding::same(8.0))
                            .inner_margin(Margin::symmetric(8.0, 4.0))
                            .show(ui, |ui| {
                                ui.label(
                                    RichText::new("ID")
                                        .size(14.0)
                                        .strong()
                                        .color(pal.accent_text),
                                );
                            });
                        ui.add_space(6.0);
                        ui.label(
                            RichText::new("Islamic Duas")
                                .size(14.5)
                                .strong()
                                .color(pal.text),
                        );
                    });
                    ui.add_space(14.0);
                    ui.separator();
                    ui.add_space(10.0);

                    let rail_w = ui.available_width();
                    let tabs = [
                        (NavTab::Library, "Library"),
                        (NavTab::Search, "Search"),
                        (NavTab::Favorites, "Favorites"),
                        (NavTab::Categories, "Categories & Tags"),
                        (NavTab::Backup, "Backup & Settings"),
                    ];
                    for (tab, label) in tabs {
                        let active = matches!(&self.view, ActiveView::Tab(t) if *t == tab);
                        let btn = egui::Button::new(
                            RichText::new(label)
                                .size(13.5)
                                .strong()
                                .color(if active { pal.accent_text } else { inactive_text }),
                        )
                        .fill(if active { pal.accent } else { Color32::TRANSPARENT })
                        .stroke(Stroke::NONE)
                        .rounding(Rounding::same(10.0))
                        .min_size(Vec2::new(rail_w, 36.0));
                        if ui.add(btn).clicked() {
                            self.last_tab = tab;
                            self.view = ActiveView::Tab(tab);
                            self.refresh_duas();
                        }
                        ui.add_space(4.0);
                    }

                    ui.add_space(12.0);
                    let add_btn = egui::Button::new(
                        RichText::new("+ New Dua")
                            .size(13.5)
                            .strong()
                            .color(pal.accent_text),
                    )
                    .fill(pal.accent)
                    .stroke(Stroke::NONE)
                    .rounding(Rounding::same(10.0))
                    .min_size(Vec2::new(rail_w, 38.0));
                    if ui.add(add_btn).clicked() {
                        self.open_editor_new();
                    }
                });
        }

        let content_margin = if is_mobile {
            Margin::symmetric(14.0, 14.0)
        } else {
            Margin::symmetric(26.0, 22.0)
        };

        egui::CentralPanel::default()
            .frame(
                egui::Frame::none()
                    .fill(pal.bg)
                    .inner_margin(content_margin),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if is_mobile {
                            let new_btn = egui::Button::new(
                                RichText::new("+ New Dua")
                                    .size(12.5)
                                    .strong()
                                    .color(pal.accent_text),
                            )
                            .fill(pal.accent)
                            .stroke(Stroke::NONE)
                            .rounding(Rounding::same(10.0))
                            .min_size(Vec2::new(0.0, 30.0));
                            if ui.add(new_btn).clicked() {
                                self.editor = DuaEditorState::default();
                                self.view = ActiveView::Editor(None);
                            }
                        }
                        let refresh_btn = egui::Button::new(
                            RichText::new("Refresh").size(12.5).color(pal.text),
                        )
                        .fill(pal.surface_alt)
                        .stroke(Stroke::new(1.0_f32, pal.border))
                        .rounding(Rounding::same(10.0))
                        .min_size(Vec2::new(0.0, 30.0));
                        if ui.add(refresh_btn).clicked() {
                            self.refresh_all();
                        }
                        if !is_mobile {
                            let jump_btn = egui::Button::new(
                                RichText::new("Quick Jump (Ctrl+K)")
                                    .size(12.5)
                                    .color(pal.text_muted),
                            )
                            .fill(pal.surface_alt)
                            .stroke(Stroke::new(1.0_f32, pal.border))
                            .rounding(Rounding::same(10.0))
                            .min_size(Vec2::new(0.0, 30.0));
                            if ui.add(jump_btn).clicked() {
                                self.command_palette_open = true;
                                self.command_palette_query.clear();
                            }
                        }
                    });
                });
                ui.add_space(8.0);
                if let Some((msg, is_err)) = self.status_message.clone() {
                    let timer_id = egui::Id::new("status_msg_timer");
                    let now = std::time::Instant::now();
                    let expired = ctx.data_mut(|d| {
                        let entry = d.get_temp_mut_or_insert_with(timer_id, || (msg.clone(), now));
                        if entry.0 != msg {
                            *entry = (msg.clone(), now);
                        }
                        now.duration_since(entry.1).as_secs_f32() >= 3.5
                    });
                    if expired && !is_err {
                        self.status_message = None;
                        ctx.data_mut(|d| d.remove::<(String, std::time::Instant)>(timer_id));
                    } else {
                        if !is_err {
                            ctx.request_repaint_after(std::time::Duration::from_millis(250));
                        }
                    let bg = if is_err { pal.danger } else { pal.accent };
                    egui::Frame::none()
                        .fill(bg)
                        .rounding(Rounding::same(8.0))
                        .inner_margin(Margin::symmetric(12.0, 8.0))
                        .show(ui, |ui| {
                            ui.horizontal(|ui| {
                                ui.label(RichText::new(&msg).color(Color32::WHITE).size(13.0));
                                ui.with_layout(
                                    egui::Layout::right_to_left(egui::Align::Center),
                                    |ui| {
                                        if ui
                                            .small_button(RichText::new("✕").color(Color32::WHITE))
                                            .clicked()
                                        {
                                            self.status_message = None;
                                            ctx.data_mut(|d| d.remove::<(String, std::time::Instant)>(timer_id));
                                        }
                                    },
                                );
                            });
                        });
                    ui.add_space(10.0);
                    }
                }

                match self.view.clone() {
                    ActiveView::Tab(NavTab::Library) => self.render_library(ui, &pal, false),
                    ActiveView::Tab(NavTab::Favorites) => self.render_library(ui, &pal, true),
                    ActiveView::Tab(NavTab::Search) => self.render_search(ui, &pal),
                    ActiveView::Tab(NavTab::Categories) => self.render_categories(ui, &pal),
                    ActiveView::Tab(NavTab::Backup) => self.render_backup(ui, &pal),
                    ActiveView::Reader(_) => self.render_reader(ui, &pal),
                    ActiveView::Editor(_) => self.render_editor(ui, &pal),
                }
            });

        // Full-resolution Image Viewer Modal
        if let Some(mut viewer) = self.image_viewer.take() {
            let mut open = true;
            viewer.zoom = ctx.animate_value_with_time(
                egui::Id::new("image_viewer_zoom"),
                viewer.target_zoom,
                0.16,
            );
            let screen = ctx.screen_rect();
            egui::Area::new(egui::Id::new("image_lightbox_backdrop"))
                .order(egui::Order::Foreground)
                .fixed_pos(screen.min)
                .show(ctx, |ui| {
                    let backdrop_resp = ui.allocate_response(screen.size(), egui::Sense::click());
                    ui.painter().rect_filled(
                        screen,
                        Rounding::ZERO,
                        Color32::from_rgba_unmultiplied(8, 12, 10, 225),
                    );
                    if backdrop_resp.clicked() || ctx.input(|i| i.key_pressed(egui::Key::Escape)) {
                        open = false;
                    }
                });

            egui::Area::new(egui::Id::new("image_lightbox_content"))
                .order(egui::Order::Tooltip)
                .anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0])
                .show(ctx, |ui| {
                    // Mouse wheel, pinch, and keyboard zoom (+/-/0)
                    let (scroll_y, pinch_zoom, zoom_in, zoom_out, zoom_reset) = ctx.input(|i| {
                        (
                            i.raw_scroll_delta.y,
                            i.zoom_delta(),
                            i.key_pressed(egui::Key::Plus) || i.key_pressed(egui::Key::Equals),
                            i.key_pressed(egui::Key::Minus),
                            i.key_pressed(egui::Key::Num0),
                        )
                    });
                    if (pinch_zoom - 1.0).abs() > 0.001 {
                        viewer.target_zoom = (viewer.target_zoom * pinch_zoom).clamp(0.25, 5.0);
                    } else if scroll_y.abs() > 0.0 {
                        let factor = (1.0 + scroll_y * 0.0025).clamp(0.75, 1.35);
                        viewer.target_zoom = (viewer.target_zoom * factor).clamp(0.25, 5.0);
                    }
                    if zoom_in {
                        viewer.target_zoom = (viewer.target_zoom + 0.25).min(5.0);
                    }
                    if zoom_out {
                        viewer.target_zoom = (viewer.target_zoom - 0.25).max(0.25);
                    }
                    if zoom_reset {
                        viewer.target_zoom = 1.0;
                        viewer.pan = Vec2::ZERO;
                    }

                    let max_w = (screen.width() - 64.0).max(320.0);
                    let max_h = (screen.height() - 120.0).max(240.0);

                    egui::Frame::none()
                        .fill(Color32::TRANSPARENT)
                        .show(ui, |ui| {
                            egui::ScrollArea::both()
                                .max_width(max_w)
                                .max_height(max_h)
                                .show(ui, |ui| {
                                    let img_resp = ui
                                        .add(
                                            egui::Image::new(file_uri(&viewer.uri))
                                                .texture_options(
                                                    egui::TextureOptions::LINEAR
                                                        .with_mipmap_mode(Some(egui::TextureFilter::Linear)),
                                                )
                                                .fit_to_original_size(viewer.zoom / ctx.pixels_per_point())
                                                .rounding(Rounding::same(8.0))
                                                .sense(egui::Sense::click()),
                                        )
                                        .on_hover_text("Double-click to toggle 100% / 200% zoom");
                                    if img_resp.double_clicked() {
                                        if (viewer.target_zoom - 1.0).abs() < 0.05 {
                                            viewer.target_zoom = 2.0;
                                        } else {
                                            viewer.target_zoom = 1.0;
                                            viewer.pan = Vec2::ZERO;
                                        }
                                    }
                                });

                            ui.add_space(12.0);
                            ui.horizontal(|ui| {
                                egui::Frame::none()
                                    .fill(Color32::from_rgb(24, 30, 27))
                                    .stroke(Stroke::new(1.0_f32, pal.border))
                                    .rounding(Rounding::same(20.0))
                                    .inner_margin(Margin::symmetric(14.0, 8.0))
                                    .show(ui, |ui| {
                                        if ui.button("Zoom -").on_hover_text("Zoom out (-)").clicked() {
                                            viewer.target_zoom = (viewer.target_zoom - 0.25).max(0.25);
                                        }
                                        ui.label(
                                            RichText::new(format!("{:.0}%", viewer.target_zoom * 100.0))
                                                .strong()
                                                .color(pal.accent),
                                        );
                                        if ui.button("Zoom +").on_hover_text("Zoom in (+)").clicked() {
                                            viewer.target_zoom = (viewer.target_zoom + 0.25).min(5.0);
                                        }
                                        ui.separator();
                                        for (lbl, z) in [("100%", 1.0), ("150%", 1.5), ("200%", 2.0)] {
                                            if ui.selectable_label((viewer.target_zoom - z).abs() < 0.05, lbl).clicked() {
                                                viewer.target_zoom = z;
                                            }
                                        }
                                        if ui.button("Reset").on_hover_text("Reset zoom (0)").clicked() {
                                            viewer.target_zoom = 1.0;
                                            viewer.pan = Vec2::ZERO;
                                        }
                                        ui.separator();
                                        if ui.button("Close").on_hover_text("Close (Esc)").clicked() {
                                            open = false;
                                        }
                                    });
                            });
                        });
                });
            if open {
                self.image_viewer = Some(viewer);
            }
        }

        // Command Palette Modal (Ctrl+K)
        if self.command_palette_open {
            self.render_command_palette(ctx, &pal);
        }

        // Startup Update Prompt (desktop only)
        #[cfg(not(target_os = "android"))]
        {
            if let Some(rx) = &self.startup_update_rx {
                if let Ok(info) = rx.try_recv() {
                    self.startup_update_prompt = Some(info);
                    self.startup_update_rx = None;
                }
            }
            if let Some(info) = self.startup_update_prompt.clone() {
                let mut open = true;
                egui::Window::new("Update Available")
                    .open(&mut open)
                    .collapsible(false)
                    .resizable(false)
                    .anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0])
                    .show(ctx, |ui| {
                        ui.label(
                            RichText::new(format!(
                                "A new version ({}) is available (current: v{}).",
                                info.latest_version, info.current_version
                            ))
                            .size(14.0)
                            .color(pal.text),
                        );
                        ui.add_space(12.0);
                        ui.horizontal(|ui| {
                            let update_btn = egui::Button::new(
                                RichText::new("Update Now")
                                    .size(13.0)
                                    .strong()
                                    .color(pal.accent_text),
                            )
                            .fill(pal.accent)
                            .rounding(Rounding::same(10.0))
                            .min_size(Vec2::new(110.0, 32.0));
                            if ui.add(update_btn).clicked() {
                                let include_prerelease = self.include_prerelease;
                                self.startup_update_prompt = None;
                                self.status_message =
                                    Some(("Downloading and installing update...".to_string(), false));
                                std::thread::spawn(move || {
                                    if updater::silent_update(include_prerelease).is_ok() {
                                        std::process::exit(0);
                                    }
                                });
                            }
                            let later_btn = egui::Button::new(
                                RichText::new("Later").size(13.0).color(pal.text_muted),
                            )
                            .fill(pal.surface_alt)
                            .stroke(Stroke::new(1.0_f32, pal.border))
                            .rounding(Rounding::same(10.0))
                            .min_size(Vec2::new(80.0, 32.0));
                            if ui.add(later_btn).clicked() {
                                self.startup_update_prompt = None;
                            }
                        });
                    });
                if !open {
                    self.startup_update_prompt = None;
                }
            }
        }
    }
}

impl DuaLibraryApp {
    fn render_library(&mut self, ui: &mut egui::Ui, pal: &Palette, favorites_only: bool) {
        let narrow = ui.available_width() < 420.0;
        let render_sort_combo = |ui: &mut egui::Ui, app: &mut DuaLibraryApp| {
            egui::ComboBox::from_id_salt("sort_combo")
                .selected_text(app.sort_order.label())
                .show_ui(ui, |ui| {
                    for order in [
                        SortOrder::RecentlyUpdated,
                        SortOrder::RecentlyAdded,
                        SortOrder::Alphabetical,
                    ] {
                        if ui
                            .selectable_value(&mut app.sort_order, order, order.label())
                            .clicked()
                        {
                            app.refresh_duas();
                        }
                    }
                });
        };
        if narrow {
            ui.horizontal_wrapped(|ui| {
                ui.heading(
                    RichText::new(if favorites_only { "Favorites" } else { "Library" })
                        .size(24.0)
                        .strong()
                        .color(pal.text),
                );
                ui.add_space(6.0);
                egui::Frame::none()
                    .fill(pal.accent_soft)
                    .rounding(Rounding::same(10.0))
                    .inner_margin(Margin::symmetric(9.0, 3.0))
                    .show(ui, |ui| {
                        ui.label(
                            RichText::new(format!("{} duas", self.duas.len()))
                                .size(12.0)
                                .strong()
                                .color(pal.accent),
                        );
                    });
                render_sort_combo(ui, self);
            });
        } else {
            ui.horizontal(|ui| {
                ui.heading(
                    RichText::new(if favorites_only { "Favorites" } else { "Library" })
                        .size(24.0)
                        .strong()
                        .color(pal.text),
                );
                ui.add_space(6.0);
                egui::Frame::none()
                    .fill(pal.accent_soft)
                    .rounding(Rounding::same(10.0))
                    .inner_margin(Margin::symmetric(9.0, 3.0))
                    .show(ui, |ui| {
                        ui.label(
                            RichText::new(format!("{} duas", self.duas.len()))
                                .size(12.0)
                                .strong()
                                .color(pal.accent),
                        );
                    });
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    render_sort_combo(ui, self);
                });
            });
        }

        if !favorites_only {
            ui.add_space(10.0);
            self.render_stats_strip(ui, pal);
            ui.add_space(10.0);
            self.render_quick_filter_bar(ui, pal);
            ui.add_space(8.0);
            ui.horizontal_wrapped(|ui| {
                let all_selected = self.selected_category_id.is_none();
                if ui_pill_button(ui, pal, "cat_all", "All Categories", all_selected).clicked() {
                    self.selected_category_id = None;
                    self.refresh_duas();
                }
                let cats = self.categories.clone();
                for cat in cats {
                    let selected = self.selected_category_id.as_deref() == Some(&cat.id);
                    if ui_pill_button(ui, pal, ("cat_chip", &cat.id), &cat.name, selected).clicked()
                    {
                        self.selected_category_id = Some(cat.id.clone());
                        self.refresh_duas();
                    }
                }
            });
        }

        ui.add_space(14.0);
        self.render_dua_list(ui, pal);
    }

    fn render_search(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        ui_section_header(
            ui,
            pal,
            "Search",
            Some("Find duas by title, meaning, benefits, category, or tags"),
            Some(&format!("{} results", self.duas.len())),
        );
        ui.add_space(6.0);
        let resp = ui.add(
            egui::TextEdit::singleline(&mut self.search_query)
                .hint_text("Search by title, meaning, benefits, category, or tags...")
                .desired_width(ui.available_width()),
        );
        if resp.changed() {
            self.refresh_duas();
        }
        ui.add_space(14.0);
        if self.duas.is_empty() && !self.search_query.trim().is_empty() {
            if ui_empty_state_card(
                ui,
                pal,
                "?",
                "No matching duas found",
                "Try a shorter keyword, a tag, or clear the search query.",
                Some("Clear Search"),
            ) {
                self.search_query.clear();
                self.refresh_duas();
            }
        } else {
            self.render_dua_list(ui, pal);
        }
    }

    fn render_dua_list(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        if self.duas.is_empty() {
            let (empty_title, empty_subtitle) = match &self.view {
                ActiveView::Tab(NavTab::Favorites) => (
                    "No Favorites Yet",
                    "Mark any Dua with a star to keep it here for quick daily access.",
                ),
                ActiveView::Tab(NavTab::Search) => (
                    "No Matching Duas",
                    "Try a different keyword or add a new Dua to your library.",
                ),
                _ => (
                    "No Duas Yet",
                    "Start building your personal, offline-first Dua sanctuary.",
                ),
            };
            ui.centered_and_justified(|ui| {
                ui.vertical_centered(|ui| {
                    ui.add_space(40.0);
                    ui.label(
                        RichText::new(empty_title)
                            .size(20.0)
                            .strong()
                            .color(pal.text),
                    );
                    ui.add_space(6.0);
                    ui.label(
                        RichText::new(empty_subtitle)
                            .size(13.5)
                            .color(pal.text_muted),
                    );
                    ui.add_space(16.0);
                    let cta = egui::Button::new(
                        RichText::new("  + Add Dua  ")
                            .size(14.0)
                            .strong()
                            .color(pal.accent_text),
                    )
                    .fill(pal.accent)
                    .stroke(Stroke::NONE)
                    .rounding(Rounding::same(18.0))
                    .min_size(Vec2::new(130.0, 36.0));
                    if ui.add(cta).clicked() {
                        self.open_editor_new();
                    }
                });
            });
            return;
        }

        let duas: Vec<Dua> = self
            .duas
            .iter()
            .filter(|d| match self.quick_filter {
                QuickFilter::All => true,
                QuickFilter::HasImages => {
                    !d.dua_section.images.is_empty()
                        || !d.meaning_section.images.is_empty()
                        || !d.benefits_section.images.is_empty()
                }
                QuickFilter::HasMeaning => {
                    !d.meaning_section.text.trim().is_empty()
                        || !d.meaning_section.images.is_empty()
                }
                QuickFilter::HasBenefits => {
                    !d.benefits_section.text.trim().is_empty()
                        || !d.benefits_section.images.is_empty()
                }
            })
            .cloned()
            .collect();
        let mut open_id: Option<String> = None;
        let mut toggle_fav_id: Option<String> = None;

        smooth_scroll_area(ui, ("smooth_scroll", line!()), |ui| {
            let avail_w = ui.available_width();
            let cols = if avail_w >= 760.0 { 2 } else { 1 };
            let gap = 14.0;
            let card_w = if cols == 2 {
                (avail_w - gap).max(300.0) / 2.0
            } else {
                avail_w
            };

            for row in duas.chunks(cols) {
                ui.horizontal_top(|ui| {
                    for (idx, dua) in row.iter().enumerate() {
                        if idx > 0 {
                            ui.add_space(gap);
                        }
                        ui.allocate_ui_with_layout(
                            Vec2::new(card_w, 0.0),
                            egui::Layout::top_down(egui::Align::Min),
                            |ui| {
                                let card_resp = crate::glassloom::glass_surface(
                                    ui,
                                    pal.is_dark,
                                    crate::glassloom::GlassStrength::Regular,
                                    12.0,
                                    Margin::same(16.0),
                                    |ui| {
                                        ui.set_width(ui.available_width());
                                        ui.horizontal(|ui| {
                                            ui.vertical(|ui| {
                                                if ui
                                                    .link(
                                                        RichText::new(&dua.title)
                                                            .size(17.0)
                                                            .strong()
                                                            .color(pal.text),
                                                    )
                                                    .clicked()
                                                {
                                                    open_id = Some(dua.id.clone());
                                                }
                                                ui.add_space(6.0);
                                                ui.horizontal_wrapped(|ui| {
                                                    if let Some(cat) = &dua.category {
                                                        egui::Frame::none()
                                                            .fill(pal.accent_soft)
                                                            .rounding(Rounding::same(10.0))
                                                            .inner_margin(Margin::symmetric(8.0, 3.0))
                                                            .show(ui, |ui| {
                                                                ui.label(
                                                                    RichText::new(&cat.name)
                                                                        .size(11.5)
                                                                        .strong()
                                                                        .color(pal.accent),
                                                                );
                                                            });
                                                    }
                                                    ui.label(
                                                        RichText::new(format!(
                                                            "{} image(s)",
                                                            dua.dua_section.images.len()
                                                        ))
                                                        .size(12.0)
                                                        .color(pal.text_muted),
                                                    );
                                                    for tag in &dua.tags {
                                                        egui::Frame::none()
                                                            .fill(pal.surface_alt)
                                                            .rounding(Rounding::same(10.0))
                                                            .inner_margin(Margin::symmetric(7.0, 3.0))
                                                            .show(ui, |ui| {
                                                                ui.label(
                                                                    RichText::new(format!(
                                                                        "#{}",
                                                                        tag.name
                                                                    ))
                                                                    .size(11.5)
                                                                    .color(pal.text_muted),
                                                                );
                                                            });
                                                    }
                                                });
                                            });

                                            ui.with_layout(
                                                egui::Layout::right_to_left(egui::Align::Center),
                                                |ui| {
                                                    let open_btn = egui::Button::new(
                                                        RichText::new("Open")
                                                            .size(13.0)
                                                            .color(pal.text),
                                                    )
                                                    .fill(pal.surface_alt)
                                                    .stroke(Stroke::new(1.0_f32, pal.border))
                                                    .rounding(Rounding::same(10.0))
                                                    .min_size(Vec2::new(64.0, 30.0));
                                                    if ui.add(open_btn).clicked() {
                                                        open_id = Some(dua.id.clone());
                                                    }
                                                    let star =
                                                        if dua.is_favorite { "★" } else { "☆" };
                                                    if ui
                                                        .button(
                                                            RichText::new(star)
                                                                .size(17.0)
                                                                .color(pal.accent),
                                                        )
                                                        .clicked()
                                                    {
                                                        toggle_fav_id = Some(dua.id.clone());
                                                    }
                                                },
                                            );
                                        });
                                        ui.add_space(4.0);
                                        ui_dua_card_metadata_strip(ui, pal, &dua);
                                    });
                                let hovered = ui.rect_contains_pointer(card_resp.response.rect);
                                let hover_t = ui.ctx().animate_bool_with_time(
                                    egui::Id::new(("card_hover", &dua.id)),
                                    hovered,
                                    0.18,
                                );
                                if hover_t > 0.01 {
                                    ui.painter().rect_stroke(
                                        card_resp.response.rect,
                                        Rounding::same(12.0),
                                        Stroke::new(1.5_f32, pal.accent.linear_multiply(hover_t)),
                                    );
                                }
                            },
                        );
                    }
                });
                ui.add_space(12.0);
            }
        });

        if let Some(id) = toggle_fav_id {
            if let Err(e) = db::toggle_favorite(&self.conn, &id) {
                self.set_status(format!("Favorite error: {e}"), true);
            } else {
                self.refresh_duas();
            }
        }
        if let Some(id) = open_id {
            self.open_reader(&id);
        }
    }

    fn render_reader(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        let Some(dua) = self.reader_dua.clone() else {
            self.view = ActiveView::Tab(self.last_tab);
            return;
        };

        let current_idx = self
            .duas
            .iter()
            .position(|d| d.id == dua.id)
            .unwrap_or(0);
        let filled_sections = [
            !dua.dua_section.images.is_empty(),
            !dua.meaning_section.text.trim().is_empty()
                || !dua.meaning_section.images.is_empty(),
            !dua.benefits_section.text.trim().is_empty()
                || !dua.benefits_section.images.is_empty(),
        ]
        .into_iter()
        .filter(|&b| b)
        .count();

        if ui.available_width() < 460.0 {
            ui.horizontal_wrapped(|ui| {
                let back_btn = egui::Button::new(RichText::new("← Back").size(13.0).color(pal.text))
                    .fill(pal.surface_alt)
                    .stroke(Stroke::new(1.0_f32, pal.border))
                    .rounding(Rounding::same(10.0))
                    .min_size(Vec2::new(68.0, 30.0));
                if ui.add(back_btn).clicked() {
                    self.view = ActiveView::Tab(self.last_tab);
                    self.refresh_duas();
                    return;
                }
                let edit_btn = egui::Button::new(
                    RichText::new("Edit")
                        .size(13.0)
                        .strong()
                        .color(pal.accent_text),
                )
                .fill(pal.accent)
                .stroke(Stroke::NONE)
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(60.0, 30.0));
                if ui.add(edit_btn).clicked() {
                    self.open_editor_existing(&dua);
                }
                let dup_btn = egui::Button::new(
                    RichText::new("Duplicate").size(13.0).color(pal.text),
                )
                .fill(pal.surface_alt)
                .stroke(Stroke::new(1.0_f32, pal.border))
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(0.0, 30.0));
                if ui.add(dup_btn).clicked() {
                    if let Ok(copy) = db::duplicate_dua(&mut self.conn, &dua.id) {
                        self.reader_dua = Some(copy);
                        self.refresh_duas();
                        self.set_status("Dua duplicated", false);
                    }
                }
                let del_btn = egui::Button::new(
                    RichText::new("Delete").size(13.0).color(pal.danger),
                )
                .fill(pal.surface_alt)
                .stroke(Stroke::new(1.0_f32, pal.border))
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(0.0, 30.0));
                if ui.add(del_btn).clicked() {
                    if let Err(e) = db::delete_dua(&self.conn, &dua.id) {
                        self.set_status(format!("Delete failed: {e}"), true);
                    } else {
                        self.reader_dua = None;
                        self.view = ActiveView::Tab(self.last_tab);
                        self.refresh_all();
                        self.set_status("Dua deleted", false);
                    }
                }
            });
        } else {
            ui.horizontal(|ui| {
                let back_btn = egui::Button::new(RichText::new("← Back").size(13.0).color(pal.text))
                .fill(pal.surface_alt)
                .stroke(Stroke::new(1.0_f32, pal.border))
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(72.0, 30.0));
            if ui.add(back_btn).clicked() {
                self.view = ActiveView::Tab(self.last_tab);
                self.refresh_duas();
                return;
            }
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let del_btn = egui::Button::new(
                    RichText::new("Delete").size(13.0).color(pal.danger),
                )
                .fill(pal.surface_alt)
                .stroke(Stroke::new(1.0_f32, pal.border))
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(0.0, 30.0));
                if ui.add(del_btn).clicked() {
                    if let Err(e) = db::delete_dua(&self.conn, &dua.id) {
                        self.set_status(format!("Delete failed: {e}"), true);
                    } else {
                        self.reader_dua = None;
                        self.view = ActiveView::Tab(self.last_tab);
                        self.refresh_all();
                        self.set_status("Dua deleted", false);
                    }
                }
                let edit_btn = egui::Button::new(
                    RichText::new("Edit")
                        .size(13.0)
                        .strong()
                        .color(pal.accent_text),
                )
                .fill(pal.accent)
                .stroke(Stroke::NONE)
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(68.0, 30.0));
                if ui.add(edit_btn).clicked() {
                    self.open_editor_existing(&dua);
                }
                let dup_btn = egui::Button::new(
                    RichText::new("Duplicate").size(13.0).color(pal.text),
                )
                .fill(pal.surface_alt)
                .stroke(Stroke::new(1.0_f32, pal.border))
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(0.0, 30.0));
                if ui.add(dup_btn).clicked() {
                    match db::duplicate_dua(&mut self.conn, &dua.id) {
                        Ok(copy) => {
                            self.refresh_all();
                            self.reader_dua = Some(copy);
                            self.set_status("Dua duplicated", false);
                        }
                        Err(e) => self.set_status(format!("Duplicate failed: {e}"), true),
                    }
                }
                let fav_lbl = if dua.is_favorite {
                    "★ Favorited"
                } else {
                    "☆ Favorite"
                };
                let fav_btn = egui::Button::new(
                    RichText::new(fav_lbl)
                        .size(13.0)
                        .color(if dua.is_favorite { pal.accent } else { pal.text }),
                )
                .fill(if dua.is_favorite {
                    pal.accent_soft
                } else {
                    pal.surface_alt
                })
                .stroke(Stroke::new(
                    1.0_f32,
                    if dua.is_favorite { pal.accent } else { pal.border },
                ))
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(0.0, 30.0));
                if ui.add(fav_btn).clicked() {
                    if let Ok(updated) = db::toggle_favorite(&self.conn, &dua.id) {
                        self.reader_dua = Some(updated);
                        self.refresh_duas();
                    }
                }
                ui.separator();
                if ui.small_button("A+").clicked() {
                    self.reader_font_scale = (self.reader_font_scale + 0.1).min(1.6);
                }
                ui.label(
                    RichText::new(format!("{:.0}%", self.reader_font_scale * 100.0))
                        .size(12.0)
                        .color(pal.text_muted),
                );
                if ui.small_button("A-").clicked() {
                    self.reader_font_scale = (self.reader_font_scale - 0.1).max(0.8);
                }
            });
            });
        }

        ui.add(egui::Separator::default().spacing(12.0));
        let _ = (current_idx, filled_sections);
        ui.add_space(10.0);
        smooth_scroll_area(ui, ("smooth_scroll", line!()), |ui| {
            let col_w = ui.available_width().min(760.0);
            ui.vertical_centered(|ui| {
                ui.allocate_ui_with_layout(
                    Vec2::new(col_w, 0.0),
                    egui::Layout::top_down(egui::Align::Min),
                    |ui| {
                        ui.heading(RichText::new(&dua.title).size(26.0).strong().color(pal.text));
                        if let Some(notes) = &dua.notes {
                            ui.add_space(6.0);
                            ui.label(RichText::new(notes).size(14.5).color(pal.text_muted));
                        }
                        ui.add(egui::Separator::default().spacing(14.0));

                        // Section 1: The Dua (Images ONLY — never typed text)
                        Self::render_reader_section_card(ui, pal, "01 · THE DUA", |ui| {
                            if dua.dua_section.images.is_empty() {
                                ui.label(
                                    RichText::new("No Dua images attached.")
                                        .color(pal.text_muted)
                                        .italics(),
                                );
                            } else {
                                self.render_image_gallery(
                                    ui,
                                    pal,
                                    &dua.dua_section.images,
                                    &dua.title,
                                );
                            }
                        });

                        ui.add_space(14.0);

                        // Section 2: The Meaning (Images + selectable/readable text simultaneously)
                        Self::render_reader_section_card(ui, pal, "02 · THE MEANING", |ui| {
                            if !dua.meaning_section.text.trim().is_empty() {
                                let mut txt = dua.meaning_section.text.clone();
                                ui.add(
                                    egui::TextEdit::multiline(&mut txt)
                                        .desired_width(ui.available_width())
                                        .interactive(true)
                                        .frame(false),
                                );
                                ui.add_space(8.0);
                            }
                            if !dua.meaning_section.images.is_empty() {
                                self.render_image_gallery(
                                    ui,
                                    pal,
                                    &dua.meaning_section.images,
                                    &dua.title,
                                );
                            }
                            if dua.meaning_section.text.trim().is_empty()
                                && dua.meaning_section.images.is_empty()
                            {
                                ui.label(
                                    RichText::new("No meaning added.")
                                        .color(pal.text_muted)
                                        .italics(),
                                );
                            }
                        });

                        ui.add_space(14.0);

                        // Section 3: The Benefits (Images + selectable/readable text simultaneously)
                        Self::render_reader_section_card(ui, pal, "03 · THE BENEFITS", |ui| {
                            if !dua.benefits_section.text.trim().is_empty() {
                                let mut txt = dua.benefits_section.text.clone();
                                ui.add(
                                    egui::TextEdit::multiline(&mut txt)
                                        .desired_width(ui.available_width())
                                        .interactive(true)
                                        .frame(false),
                                );
                                ui.add_space(8.0);
                            }
                            if !dua.benefits_section.images.is_empty() {
                                self.render_image_gallery(
                                    ui,
                                    pal,
                                    &dua.benefits_section.images,
                                    &dua.title,
                                );
                            }
                            if dua.benefits_section.text.trim().is_empty()
                                && dua.benefits_section.images.is_empty()
                            {
                                ui.label(
                                    RichText::new("No benefits added.")
                                        .color(pal.text_muted)
                                        .italics(),
                                );
                            }
                        });

                        if let Some(r) = &dua.reference {
                            ui.add_space(14.0);
                            Self::render_reader_section_card(ui, pal, "REFERENCE", |ui| {
                                if let Some(v) = &r.source {
                                    ui.label(format!("Source: {v}"));
                                }
                                if let Some(v) = &r.reference {
                                    ui.label(format!("Reference: {v}"));
                                }
                                if let Some(v) = &r.collection {
                                    ui.label(format!("Collection: {v}"));
                                }
                                if let Some(v) = &r.authenticity_info {
                                    ui.label(format!("Authenticity: {v}"));
                                }
                            });
                        }
                    },
                );
            });
        });
    }

    fn render_reader_section_card(
        ui: &mut egui::Ui,
        pal: &Palette,
        title: &str,
        add_contents: impl FnOnce(&mut egui::Ui),
    ) {
        crate::glassloom::glass_surface(
            ui,
            pal.is_dark,
            crate::glassloom::GlassStrength::Regular,
            14.0,
            Margin::symmetric(20.0, 18.0),
            |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    let (bar_rect, _) = ui.allocate_exact_size(Vec2::new(3.5, 18.0), egui::Sense::hover());
                    ui.painter().rect_filled(bar_rect, Rounding::same(2.0), pal.accent);
                    ui.add_space(6.0);
                    ui.label(RichText::new(title).size(14.5).strong().color(pal.accent));
                });
                ui.add_space(8.0);
                let div_rect = ui.available_rect_before_wrap();
                let line_rect = egui::Rect::from_min_size(
                    div_rect.min,
                    Vec2::new(div_rect.width(), 1.0),
                );
                ui.painter().rect_filled(line_rect, Rounding::ZERO, pal.border.linear_multiply(0.6));
                ui.add_space(12.0);
                add_contents(ui);
            },
        );
    }

    fn render_image_gallery(
        &mut self,
        ui: &mut egui::Ui,
        pal: &Palette,
        images: &[DuaImage],
        _title: &str,
    ) {
        ui.horizontal_wrapped(|ui| {
            for (_idx, img) in images.iter().enumerate() {
                let uri = file_uri(img.thumbnail_uri.as_deref().unwrap_or(&img.original_uri));
                egui::Frame::none()
                    .fill(pal.surface_alt)
                    .stroke(Stroke::new(1.0_f32, pal.border))
                    .rounding(Rounding::same(10.0))
                    .inner_margin(Margin::same(6.0))
                    .show(ui, |ui| {
                        let resp = ui.add(
                            egui::Image::new(uri)
                                .fit_to_exact_size(Vec2::new(180.0, 140.0))
                                .rounding(Rounding::same(8.0))
                                .sense(egui::Sense::click()),
                        );
                        if resp.clicked() {
                            self.image_viewer = Some(ImageViewerState {
                                uri: img.original_uri.clone(),
                                zoom: 1.0,
                                target_zoom: 1.0,
                                pan: Vec2::ZERO,
                            });
                        }
                    });
                ui.add_space(6.0);
            }
        });
    }

    fn render_editor(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        ui.horizontal_wrapped(|ui| {
            let cancel_btn =
                egui::Button::new(RichText::new("← Cancel").size(13.0).color(pal.text))
                    .fill(pal.surface_alt)
                    .stroke(Stroke::new(1.0_f32, pal.border))
                    .rounding(Rounding::same(10.0))
                    .min_size(Vec2::new(82.0, 32.0));
            if ui.add(cancel_btn).clicked() {
                self.view = ActiveView::Tab(self.last_tab);
                return;
            }
            ui.add_space(6.0);
            ui.heading(RichText::new("Edit Dua").size(22.0).strong().color(pal.text));
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let save_btn = egui::Button::new(
                    RichText::new("Save Dua")
                        .size(13.5)
                        .color(pal.accent_text)
                        .strong(),
                )
                .fill(pal.accent)
                .stroke(Stroke::NONE)
                .rounding(Rounding::same(10.0))
                .min_size(Vec2::new(96.0, 32.0));
                if ui.add(save_btn).clicked() {
                    self.save_editor();
                }
            });
        });

        ui.add(egui::Separator::default().spacing(12.0));
        smooth_scroll_area(ui, ("smooth_scroll", line!()), |ui| {
            ui.label(RichText::new("Title *").size(13.0).strong().color(pal.text));
            ui.add(
                egui::TextEdit::singleline(&mut self.editor.title)
                    .desired_width(ui.available_width()),
            );
            ui.add_space(8.0);

            ui.label(RichText::new("Notes (optional)").size(13.0).strong().color(pal.text));
            ui.add(
                egui::TextEdit::multiline(&mut self.editor.notes)
                    .desired_rows(2)
                    .desired_width(ui.available_width()),
            );
            ui.add_space(8.0);

            ui.horizontal_wrapped(|ui| {
                ui.label("Category:");
                let current_cat_name = self
                    .editor
                    .category_id
                    .as_ref()
                    .and_then(|id| self.categories.iter().find(|c| &c.id == id))
                    .map(|c| c.name.as_str())
                    .unwrap_or("None");
                egui::ComboBox::from_id_salt("editor_cat_combo")
                    .selected_text(current_cat_name)
                    .show_ui(ui, |ui| {
                        ui.selectable_value(&mut self.editor.category_id, None, "None");
                        for cat in &self.categories {
                            ui.selectable_value(
                                &mut self.editor.category_id,
                                Some(cat.id.clone()),
                                &cat.name,
                            );
                        }
                    });
            });

            if !self.tags.is_empty() {
                ui.add_space(6.0);
                ui.horizontal_wrapped(|ui| {
                    ui.label("Tags:");
                    for tag in &self.tags {
                        let mut selected = self.editor.selected_tag_ids.contains(&tag.id);
                        if ui.checkbox(&mut selected, &tag.name).changed() {
                            if selected {
                                self.editor.selected_tag_ids.push(tag.id.clone());
                            } else {
                                self.editor.selected_tag_ids.retain(|id| id != &tag.id);
                            }
                        }
                    }
                });
            }

            ui.add(egui::Separator::default().spacing(16.0));

            // Section 1: The Dua (Images ONLY — NO text input)
            ui_editor_section_card_header(
                ui,
                pal,
                1,
                "Section 1 — The Dua",
                "Images only (Arabic/scripture scans)",
                !self.editor.dua_images.is_empty(),
                self.editor.dua_images.len(),
            );
            if ui.button("+ Add Dua Images").clicked() {
                self.pick_and_import_images(DuaSectionType::Dua);
            }
            Self::render_editor_image_list(ui, &mut self.editor.dua_images);

            ui.add(egui::Separator::default().spacing(16.0));

            // Section 2: The Meaning (Images + Text)
            ui_editor_section_card_header(
                ui,
                pal,
                2,
                "Section 2 — The Meaning",
                "Translation, tafsir, and optional reference images",
                !self.editor.meaning_text.trim().is_empty()
                    || !self.editor.meaning_images.is_empty(),
                self.editor.meaning_images.len(),
            );
            ui.add(
                egui::TextEdit::multiline(&mut self.editor.meaning_text)
                    .hint_text("Enter meaning / translation text...")
                    .desired_rows(4)
                    .desired_width(ui.available_width()),
            );
            ui.add_space(6.0);
            if ui.button("+ Add Meaning Images").clicked() {
                self.pick_and_import_images(DuaSectionType::Meaning);
            }
            Self::render_editor_image_list(ui, &mut self.editor.meaning_images);

            ui.add(egui::Separator::default().spacing(16.0));

            // Section 3: The Benefits (Images + Text)
            ui_editor_section_card_header(
                ui,
                pal,
                3,
                "Section 3 — The Benefits",
                "Virtues, context, and optional reference images",
                !self.editor.benefits_text.trim().is_empty()
                    || !self.editor.benefits_images.is_empty(),
                self.editor.benefits_images.len(),
            );
            ui.add(
                egui::TextEdit::multiline(&mut self.editor.benefits_text)
                    .hint_text("Enter benefits / virtues text...")
                    .desired_rows(4)
                    .desired_width(ui.available_width()),
            );
            ui.add_space(6.0);
            if ui.button("+ Add Benefits Images").clicked() {
                self.pick_and_import_images(DuaSectionType::Benefits);
            }
            Self::render_editor_image_list(ui, &mut self.editor.benefits_images);

            ui.add(egui::Separator::default().spacing(16.0));
            ui.collapsing("Reference Metadata (Optional)", |ui| {
                ui.label("Source:");
                ui.text_edit_singleline(&mut self.editor.ref_source);
                ui.label("Reference:");
                ui.text_edit_singleline(&mut self.editor.ref_reference);
                ui.label("Collection:");
                ui.text_edit_singleline(&mut self.editor.ref_collection);
                ui.label("Authenticity:");
                ui.text_edit_singleline(&mut self.editor.ref_authenticity);
            });
        });
    }

    fn render_editor_image_list(ui: &mut egui::Ui, images: &mut Vec<DuaImage>) {
        let mut move_up: Option<usize> = None;
        let mut move_down: Option<usize> = None;
        let mut remove_idx: Option<usize> = None;

        for (i, img) in images.iter().enumerate() {
            ui.horizontal(|ui| {
                let uri = file_uri(img.thumbnail_uri.as_deref().unwrap_or(&img.original_uri));
                ui.add(
                    egui::Image::new(uri)
                        .fit_to_exact_size(Vec2::new(64.0, 48.0))
                        .rounding(Rounding::same(4.0)),
                );
                ui.label(format!("Image {}", i + 1));
                if i > 0 && ui.small_button("↑").clicked() {
                    move_up = Some(i);
                }
                if i + 1 < images.len() && ui.small_button("↓").clicked() {
                    move_down = Some(i);
                }
                if ui.small_button("Remove").clicked() {
                    remove_idx = Some(i);
                }
            });
        }

        if let Some(i) = move_up {
            images.swap(i, i - 1);
        }
        if let Some(i) = move_down {
            images.swap(i, i + 1);
        }
        if let Some(i) = remove_idx {
            let removed = images.remove(i);
            storage::delete_image_files(&removed.original_uri, removed.thumbnail_uri.as_deref());
        }
    }

    fn render_categories(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        ui.heading(
            RichText::new("Categories & Tags")
                .size(24.0)
                .strong()
                .color(pal.text),
        );
        ui.add_space(12.0);

        ui.label(RichText::new("Categories").size(16.0).strong().color(pal.accent));
        ui.horizontal_wrapped(|ui| {
            ui.text_edit_singleline(&mut self.new_category_name);
            if ui.button("Add Category").clicked() && !self.new_category_name.trim().is_empty() {
                match db::create_category(&self.conn, self.new_category_name.trim()) {
                    Ok(_) => {
                        self.new_category_name.clear();
                        self.refresh_all();
                    }
                    Err(e) => self.set_status(format!("Category error: {e}"), true),
                }
            }
        });
        ui.add_space(6.0);
        let cats = self.categories.clone();
        for cat in cats {
            ui.horizontal_wrapped(|ui| {
                if self.renaming_category_id.as_deref() == Some(&cat.id) {
                    ui.text_edit_singleline(&mut self.renaming_category_name);
                    if ui.small_button("Save").clicked() {
                        if let Err(e) =
                            db::update_category(&self.conn, &cat.id, &self.renaming_category_name)
                        {
                            self.set_status(format!("Rename error: {e}"), true);
                        } else {
                            self.renaming_category_id = None;
                            self.refresh_all();
                        }
                    }
                    if ui.small_button("Cancel").clicked() {
                        self.renaming_category_id = None;
                    }
                } else {
                    ui.label(&cat.name);
                    if ui.small_button("Rename").clicked() {
                        self.renaming_category_id = Some(cat.id.clone());
                        self.renaming_category_name = cat.name.clone();
                    }
                    if ui.small_button("Delete").clicked() {
                        let _ = db::delete_category(&self.conn, &cat.id);
                        self.refresh_all();
                    }
                }
            });
        }

        ui.add_space(18.0);
        ui_section_header(
            ui,
            pal,
            "Category Overview",
            Some("Click any category chip to filter your Library"),
            Some(&format!("{} total", self.categories.len())),
        );
        ui.horizontal_wrapped(|ui| {
            let cats = self.categories.clone();
            for cat in cats {
                let count = self
                    .duas
                    .iter()
                    .filter(|d| d.category.as_ref().map(|c| c.id.as_str()) == Some(cat.id.as_str()))
                    .count();
                let selected = self.selected_category_id.as_deref() == Some(cat.id.as_str());
                if ui_category_chip_with_count(ui, pal, ("cat_overview", &cat.id), &cat.name, count, selected)
                    .clicked()
                {
                    self.selected_category_id = Some(cat.id.clone());
                    self.view = ActiveView::Tab(NavTab::Library);
                    self.refresh_duas();
                }
            }
        });

        ui.add_space(18.0);
        ui_section_header(
            ui,
            pal,
            "Tags",
            Some("Organize duas with flexible cross-cutting labels"),
            Some(&format!("{} tags", self.tags.len())),
        );
        ui.horizontal(|ui| {
            ui.text_edit_singleline(&mut self.new_tag_name);
            if ui.button("Add Tag").clicked() && !self.new_tag_name.trim().is_empty() {
                match db::create_tag(&self.conn, self.new_tag_name.trim()) {
                    Ok(_) => {
                        self.new_tag_name.clear();
                        self.refresh_all();
                    }
                    Err(e) => self.set_status(format!("Tag error: {e}"), true),
                }
            }
        });
        ui.add_space(6.0);
        let tags = self.tags.clone();
        ui.horizontal_wrapped(|ui| {
            for tag in tags {
                ui.label(format!("#{}", tag.name));
                if ui.small_button("✕").clicked() {
                    let _ = db::delete_tag(&self.conn, &tag.id);
                    self.refresh_all();
                }
            }
        });
    }

    fn render_backup(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        ui.heading(
            RichText::new("Backup & Settings")
                .size(24.0)
                .strong()
                .color(pal.text),
        );
        ui.add_space(14.0);

        smooth_scroll_area(ui, ("smooth_scroll", line!()), |ui| {
            let col_w = ui.available_width().min(680.0);
            ui.vertical_centered(|ui| {
                ui.allocate_ui_with_layout(
                    Vec2::new(col_w, 0.0),
                    egui::Layout::top_down(egui::Align::Min),
                    |ui| {
            // Card 1: Appearance
            Self::render_reader_section_card(ui, pal, "Appearance", |ui| {
                ui.label(
                    RichText::new("Choose how Dua Library looks on your device.")
                        .size(13.0)
                        .color(pal.text_muted),
                );
                ui.add_space(10.0);
                ui.horizontal(|ui| {
                    for (mode, lbl) in [
                        (ThemeMode::System, "System"),
                        (ThemeMode::Light, "Light"),
                        (ThemeMode::Dark, "Dark"),
                    ] {
                        let active = self.theme == mode;
                        let btn = egui::Button::new(
                            RichText::new(format!("  {lbl}  "))
                                .size(13.0)
                                .strong()
                                .color(if active { pal.accent_text } else { pal.text }),
                        )
                        .fill(if active { pal.accent } else { pal.surface_alt })
                        .stroke(if active {
                            Stroke::NONE
                        } else {
                            Stroke::new(1.0_f32, pal.border)
                        })
                        .rounding(Rounding::same(16.0))
                        .min_size(Vec2::new(76.0, 32.0));
                        if ui.add(btn).clicked() {
                            self.theme = mode;
                            self.save_settings();
                        }
                        ui.add_space(6.0);
                    }
                });
            });

            ui.add_space(12.0);

            // Card 2: Updates
            Self::render_reader_section_card(ui, pal, "Updates", |ui| {
                if ui
                    .checkbox(&mut self.include_prerelease, "Include Pre-release builds")
                    .changed()
                {
                    self.save_settings();
                }
                if ui
                    .checkbox(
                        &mut self.auto_install_updates,
                        "Automatically install updates in the background when your not using the app",
                    )
                    .changed()
                {
                    self.save_settings();
                }
                ui.add_space(8.0);
                let checking = self.update_rx.is_some();
                let check_lbl = if checking {
                    "Checking..."
                } else {
                    "Check for Updates"
                };
                if ui
                    .add_enabled(!checking, egui::Button::new(check_lbl))
                    .clicked()
                {
                    let include_prerelease = self.include_prerelease;
                    let auto_install = self.auto_install_updates;
                    let (tx, rx) = std::sync::mpsc::channel();
                    self.update_rx = Some(rx);
                    std::thread::spawn(move || {
                        let res = match updater::check_for_updates(include_prerelease) {
                            Ok(info) if info.update_available => {
                                if auto_install {
                                    match updater::silent_update(include_prerelease) {
                                        Ok(msg) => {
                                            std::thread::spawn(|| {
                                                std::thread::sleep(std::time::Duration::from_millis(300));
                                                std::process::exit(0);
                                            });
                                            (msg, false)
                                        }
                                        Err(e) => (e, true),
                                    }
                                } else {
                                    updater::open_release_page(&info.release_url);
                                    (
                                        format!(
                                            "Update available: {} (current v{}). Opening GitHub...",
                                            info.latest_version, info.current_version
                                        ),
                                        false,
                                    )
                                }
                            }
                            Ok(_) => (
                                "You are in the latest version already!".to_string(),
                                false,
                            ),
                            Err(e) => (e, true),
                        };
                        let _ = tx.send(res);
                    });
                }
            });

            ui.add_space(12.0);

            // Card 3: Backup & Restore
            Self::render_reader_section_card(ui, pal, "Backup & Restore", |ui| {
                ui.label(
                    RichText::new("Export your entire Dua library and images to a portable ZIP archive, or restore from an existing backup.")
                        .size(13.0)
                        .color(pal.text_muted),
                );
                ui.add_space(10.0);
                ui.horizontal(|ui| {
                    if ui.button("Export Library ZIP").clicked() {
                        #[cfg(not(target_os = "android"))]
                        let export_path = rfd::FileDialog::new()
                            .set_file_name("dua-library-backup.zip")
                            .add_filter("ZIP Archive", &["zip"])
                            .save_file();
                        #[cfg(target_os = "android")]
                        let export_path = Some(self.data_dir.join("dua-library-backup.zip"));

                        if let Some(path) = export_path {
                            if let Some(p) = path.to_str() {
                                match backup::export_library_zip(&self.conn, p) {
                                    Ok(res) => self.set_status(
                                        format!(
                                            "Exported {} Duas and {} images",
                                            res.duas_processed, res.images_processed
                                        ),
                                        false,
                                    ),
                                    Err(e) => self.set_status(format!("Export failed: {e}"), true),
                                }
                            }
                        }
                    }

                    if ui.button("Inspect & Restore ZIP").clicked() {
                        #[cfg(not(target_os = "android"))]
                        let restore_path = rfd::FileDialog::new()
                            .add_filter("ZIP Archive", &["zip"])
                            .pick_file();
                        #[cfg(target_os = "android")]
                        let restore_path = Some(self.data_dir.join("dua-library-backup.zip"));

                        if let Some(path) = restore_path {
                            if let Some(p) = path.to_str() {
                                match backup::inspect_backup_zip(&self.conn, p) {
                                    Ok(preview) => {
                                        self.backup_preview = Some((p.to_string(), preview));
                                    }
                                    Err(e) => self.set_status(format!("Inspect failed: {e}"), true),
                                }
                            }
                        }
                    }
                });

                if let Some((zip_path, preview)) = self.backup_preview.clone() {
                    ui.add_space(14.0);
                    egui::Frame::none()
                        .fill(pal.surface_alt)
                        .stroke(Stroke::new(1.0_f32, pal.border))
                        .rounding(Rounding::same(12.0))
                        .inner_margin(Margin::same(16.0))
                        .show(ui, |ui| {
                            ui.label(RichText::new("Backup Preview").strong().size(15.0));
                            ui.label(format!(
                                "Duas: {} | Images: {} | Format v{}",
                                preview.dua_count, preview.image_count, preview.format_version
                            ));
                            ui.add_space(8.0);
                            ui.horizontal(|ui| {
                                if ui.button("Restore (Merge)").clicked() {
                                    match backup::restore_backup_zip(
                                        &mut self.conn,
                                        &zip_path,
                                        "merge",
                                    ) {
                                        Ok(res) => {
                                            self.backup_preview = None;
                                            self.refresh_all();
                                            self.set_status(
                                                format!(
                                                    "Merged {} Duas and {} images",
                                                    res.duas_processed, res.images_processed
                                                ),
                                                false,
                                            );
                                        }
                                        Err(e) => {
                                            self.set_status(format!("Restore failed: {e}"), true)
                                        }
                                    }
                                }
                                if ui
                                    .button(RichText::new("Restore (Replace All)").color(pal.danger))
                                    .clicked()
                                {
                                    match backup::restore_backup_zip(
                                        &mut self.conn,
                                        &zip_path,
                                        "replace",
                                    ) {
                                        Ok(res) => {
                                            self.backup_preview = None;
                                            self.refresh_all();
                                            self.set_status(
                                                format!(
                                                    "Replaced library with {} Duas and {} images",
                                                    res.duas_processed, res.images_processed
                                                ),
                                                false,
                                            );
                                        }
                                        Err(e) => {
                                            self.set_status(format!("Restore failed: {e}"), true)
                                        }
                                    }
                                }
                                if ui.button("Cancel").clicked() {
                                    self.backup_preview = None;
                                }
                            });
                        });
                }
            });

            ui.add_space(12.0);

            // Card 4: Storage
            Self::render_reader_section_card(ui, pal, "Storage", |ui| {
                if ui
                    .checkbox(
                        &mut self.auto_cache_webp,
                        "Auto-save imported images to app cache as .webp",
                    )
                    .changed()
                {
                    self.save_settings();
                }
                ui.add_space(6.0);
                ui.label(
                    RichText::new("Remove unreferenced image files left over from deleted Duas.")
                        .size(13.0)
                        .color(pal.text_muted),
                );
                ui.add_space(10.0);
                if ui.button("Cleanup Orphaned Images").clicked() {
                    let mut referenced: Vec<String> = Vec::new();
                    if let Ok(all_duas) = db::list_duas(&self.conn, &DuaFilter::default()) {
                        for d in all_duas {
                            for img in d
                                .dua_section
                                .images
                                .iter()
                                .chain(d.meaning_section.images.iter())
                                .chain(d.benefits_section.images.iter())
                            {
                                referenced.push(img.original_uri.clone());
                                if let Some(t) = &img.thumbnail_uri {
                                    referenced.push(t.clone());
                                }
                            }
                        }
                    }
                    match storage::cleanup_orphaned_images(&self.data_dir, &referenced) {
                        Ok(count) => {
                            self.set_status(format!("Removed {count} orphaned image(s)"), false);
                        }
                        Err(e) => self.set_status(format!("Cleanup failed: {e}"), true),
                    }
                }
            });

            ui.add_space(12.0);
            self.render_keyboard_shortcuts_card(ui, pal);
            ui.add_space(12.0);
            self.render_about_diagnostics_card(ui, pal);
                    },
                );
            });
        });
    }

    fn render_command_palette(&mut self, ctx: &egui::Context, pal: &Palette) {
        let mut open = self.command_palette_open;
        let mut action_to_run: Option<String> = None;
        let mut open_dua_id: Option<String> = None;
        let mut switch_tab: Option<NavTab> = None;

        egui::Window::new("Quick Jump & Commands")
            .open(&mut open)
            .collapsible(false)
            .resizable(false)
            .title_bar(false)
            .fixed_size([520.0, 420.0])
            .anchor(egui::Align2::CENTER_TOP, [0.0, 64.0])
            .frame(
                egui::Frame::none()
                    .fill(pal.surface)
                    .stroke(Stroke::new(1.0_f32, pal.border))
                    .rounding(Rounding::same(12.0))
                    .inner_margin(Margin::same(16.0)),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(
                        RichText::new("Quick Jump")
                            .size(16.0)
                            .strong()
                            .color(pal.accent),
                    );
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(
                            RichText::new("Esc to close")
                                .size(11.5)
                                .color(pal.text_muted),
                        );
                    });
                });
                ui.add_space(8.0);
                let resp = ui.add(
                    egui::TextEdit::singleline(&mut self.command_palette_query)
                        .hint_text("Type a Dua title, tab name, or command...")
                        .desired_width(ui.available_width()),
                );
                resp.request_focus();
                ui.add_space(10.0);
                ui.separator();
                ui.add_space(6.0);

                let q = self.command_palette_query.trim().to_lowercase();
                egui::ScrollArea::vertical()
                    .max_height(310.0)
                    .auto_shrink([false, false])
                    .show(ui, |ui| {
                        ui.label(
                            RichText::new("ACTIONS")
                                .size(11.0)
                                .strong()
                                .color(pal.text_muted),
                        );
                        ui.add_space(4.0);
                        for (id, label) in [
                            ("new_dua", "+ New Dua (Ctrl+N)"),
                            ("toggle_theme", "Cycle Theme (System / Light / Dark)"),
                            ("refresh", "Refresh Library"),
                        ] {
                            if q.is_empty() || label.to_lowercase().contains(&q) {
                                let btn = egui::Button::new(
                                    RichText::new(label).size(13.0).color(pal.text),
                                )
                                .fill(pal.surface_alt)
                                .stroke(Stroke::NONE)
                                .rounding(Rounding::same(8.0))
                                .min_size(Vec2::new(ui.available_width(), 32.0));
                                if ui.add(btn).clicked() {
                                    action_to_run = Some(id.to_string());
                                }
                                ui.add_space(4.0);
                            }
                        }

                        ui.add_space(8.0);
                        ui.label(
                            RichText::new("NAVIGATION")
                                .size(11.0)
                                .strong()
                                .color(pal.text_muted),
                        );
                        ui.add_space(4.0);
                        for (tab, label) in [
                            (NavTab::Library, "Go to Library"),
                            (NavTab::Search, "Go to Search"),
                            (NavTab::Favorites, "Go to Favorites"),
                            (NavTab::Categories, "Go to Categories & Tags"),
                            (NavTab::Backup, "Go to Backup & Settings"),
                        ] {
                            if q.is_empty() || label.to_lowercase().contains(&q) {
                                if ui_command_palette_row(
                                    ui,
                                    pal,
                                    ("cmd_nav", label),
                                    label,
                                    None,
                                    Some("Tab"),
                                    false,
                                )
                                .clicked()
                                {
                                    switch_tab = Some(tab);
                                }
                            }
                        }

                        ui.add_space(8.0);
                        ui.label(
                            RichText::new("DUAS")
                                .size(11.0)
                                .strong()
                                .color(pal.text_muted),
                        );
                        ui.add_space(4.0);
                        let mut shown = 0;
                        for dua in &self.duas {
                            if q.is_empty() || dua.title.to_lowercase().contains(&q) {
                                let btn = egui::Button::new(
                                    RichText::new(&dua.title).size(13.0).color(pal.text),
                                )
                                .fill(Color32::TRANSPARENT)
                                .stroke(Stroke::NONE)
                                .rounding(Rounding::same(8.0))
                                .min_size(Vec2::new(ui.available_width(), 30.0));
                                if ui.add(btn).clicked() {
                                    open_dua_id = Some(dua.id.clone());
                                }
                                shown += 1;
                                if shown >= 12 {
                                    break;
                                }
                            }
                        }
                    });
            });

        self.command_palette_open = open;
        if let Some(act) = action_to_run {
            self.command_palette_open = false;
            match act.as_str() {
                "new_dua" => self.open_editor_new(),
                "toggle_theme" => {
                    self.theme = match self.theme {
                        ThemeMode::System => ThemeMode::Light,
                        ThemeMode::Light => ThemeMode::Dark,
                        ThemeMode::Dark => ThemeMode::System,
                    };
                    self.save_settings();
                }
                "refresh" => {
                    self.refresh_all();
                    self.set_status("Library refreshed", false);
                }
                _ => {}
            }
        }
        if let Some(tab) = switch_tab {
            self.command_palette_open = false;
            self.last_tab = tab;
            self.view = ActiveView::Tab(tab);
            self.refresh_duas();
        }
        if let Some(id) = open_dua_id {
            self.command_palette_open = false;
            self.open_reader(&id);
        }
    }

    fn render_stats_strip(&self, ui: &mut egui::Ui, pal: &Palette) {
        let total = self.duas.len();
        let favs = self.duas.iter().filter(|d| d.is_favorite).count();
        let cats = self.categories.len();
        let imgs: usize = self
            .duas
            .iter()
            .map(|d| {
                d.dua_section.images.len()
                    + d.meaning_section.images.len()
                    + d.benefits_section.images.len()
            })
            .sum();

        crate::glassloom::glass_surface(
            ui,
            pal.is_dark,
            crate::glassloom::GlassStrength::Clear,
            12.0,
            Margin::same(16.0),
            |ui| {
                let items = [
                    ("Total Duas", total.to_string()),
                    ("Favorites", favs.to_string()),
                    ("Categories", cats.to_string()),
                    ("Images", imgs.to_string()),
                ];
                ui.columns(4, |cols| {
                    for (idx, (label, val)) in items.iter().enumerate() {
                        cols[idx].vertical(|ui| {
                            ui.label(
                                RichText::new(val)
                                    .size(18.0)
                                    .strong()
                                    .color(pal.accent),
                            );
                            ui.label(
                                RichText::new(*label)
                                    .size(12.0)
                                    .color(pal.text_muted),
                            );
                        });
                    }
                });
            },
        );
    }

    fn render_quick_filter_bar(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        ui.horizontal_wrapped(|ui| {
            ui.label(
                RichText::new("Filter:")
                    .size(12.5)
                    .color(pal.text_muted),
            );
            for f in [
                QuickFilter::All,
                QuickFilter::HasImages,
                QuickFilter::HasMeaning,
                QuickFilter::HasBenefits,
            ] {
                let active = self.quick_filter == f;
                let btn = egui::Button::new(
                    RichText::new(f.label())
                        .size(12.0)
                        .strong()
                        .color(if active { pal.accent } else { pal.text_muted }),
                )
                .fill(if active {
                    pal.accent_soft
                } else {
                    pal.surface_alt
                })
                .stroke(Stroke::NONE)
                .rounding(Rounding::same(12.0))
                .min_size(Vec2::new(0.0, 26.0));
                if ui.add(btn).clicked() {
                    self.quick_filter = f;
                }
            }
        });
    }

    fn render_keyboard_shortcuts_card(&self, ui: &mut egui::Ui, pal: &Palette) {
        Self::render_reader_section_card(ui, pal, "Keyboard Shortcuts", |ui| {
            for (keys, desc) in [
                ("Ctrl + K", "Open Quick Jump & Command Palette"),
                ("Ctrl + N", "Create a New Dua"),
                ("Esc", "Close active modal or palette"),
            ] {
                ui.horizontal(|ui| {
                    ui_keycap_pill(ui, pal, keys);
                    ui.add_space(8.0);
                    ui.label(RichText::new(desc).size(13.0).color(pal.text));
                });
                ui.add_space(4.0);
            }
            ui_divider_with_label(ui, pal, "NAVIGATION");
            ui.label(
                RichText::new("Use the left rail or Ctrl + K to jump between Library, Favorites, Search, Categories, and Backup.")
                    .size(12.0)
                    .color(pal.text_muted),
            );
        });
    }

    fn render_about_diagnostics_card(&mut self, ui: &mut egui::Ui, pal: &Palette) {
        let total_duas = self.duas.len();
        let total_cats = self.categories.len();
        let total_tags = self.tags.len();
        let total_imgs: usize = self
            .duas
            .iter()
            .map(|d| {
                d.dua_section.images.len()
                    + d.meaning_section.images.len()
                    + d.benefits_section.images.len()
            })
            .sum();
        let data_dir_str = self.data_dir.display().to_string();
        let version = env!("CARGO_PKG_VERSION");

        ui_backup_health_card(
            ui,
            pal,
            total_duas,
            total_imgs,
            self.auto_cache_webp,
        );
        ui.add_space(12.0);
        Self::render_reader_section_card(ui, pal, "About & Diagnostics", |ui| {
            ui_diagnostic_kv_row(
                ui,
                pal,
                "Application Version",
                &format!("v{version}"),
                Some(pal.accent),
            );
            ui_diagnostic_kv_row(
                ui,
                pal,
                "Library Duas",
                &format!("{total_duas} entries"),
                None,
            );
            ui_diagnostic_kv_row(
                ui,
                pal,
                "Categories / Tags",
                &format!("{total_cats} / {total_tags}"),
                None,
            );
            ui_diagnostic_kv_row(
                ui,
                pal,
                "Attached Images",
                &format!("{total_imgs} files"),
                None,
            );
            ui.add_space(4.0);
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new(format!("Dua Library v{version}"))
                        .size(14.0)
                        .strong()
                        .color(pal.text),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.button("Copy Diagnostics").clicked() {
                        let diag = format!(
                            "Dua Library v{version}\nData Dir: {data_dir_str}\nDuas: {total_duas}\nCategories: {total_cats}\nTags: {total_tags}\nImages: {total_imgs}"
                        );
                        ui.ctx().copy_text(diag);
                        self.set_status("Diagnostics copied to clipboard", false);
                    }
                });
            });
            ui.add_space(8.0);
            for (k, v) in [
                ("Data Directory", data_dir_str.as_str()),
                ("Total Duas", &total_duas.to_string()),
                ("Categories", &total_cats.to_string()),
                ("Tags", &total_tags.to_string()),
                ("Attached Images", &total_imgs.to_string()),
            ] {
                ui.horizontal(|ui| {
                    ui.label(
                        RichText::new(format!("{k}:"))
                            .size(12.5)
                            .strong()
                            .color(pal.text_muted),
                    );
                    ui.label(RichText::new(v).size(12.5).color(pal.text));
                });
            }
        });
    }

    #[allow(dead_code)]
    fn render_reader_navigation_footer(&mut self, ui: &mut egui::Ui, pal: &Palette, current_id: &str) {
        if self.duas.len() <= 1 {
            return;
        }
        let pos = self.duas.iter().position(|d| d.id == current_id);
        let Some(idx) = pos else {
            return;
        };
        let prev_id = if idx > 0 {
            Some(self.duas[idx - 1].id.clone())
        } else {
            None
        };
        let next_id = if idx + 1 < self.duas.len() {
            Some(self.duas[idx + 1].id.clone())
        } else {
            None
        };

        ui.add_space(16.0);
        crate::glassloom::glass_surface(
            ui,
            pal.is_dark,
            crate::glassloom::GlassStrength::Clear,
            12.0,
            Margin::symmetric(16.0, 10.0),
            |ui| {
                ui.horizontal(|ui| {
                    if let Some(pid) = prev_id {
                        if ui
                            .add(
                                egui::Button::new(
                                    RichText::new("← Previous Dua").size(13.0).color(pal.text),
                                )
                                .rounding(8.0)
                                .min_size(Vec2::new(130.0, 32.0)),
                            )
                            .clicked()
                        {
                            self.open_reader(&pid);
                        }
                    } else {
                        ui.add_enabled(
                            false,
                            egui::Button::new(
                                RichText::new("← Previous Dua").size(13.0).color(pal.text_muted),
                            )
                            .rounding(8.0)
                            .min_size(Vec2::new(130.0, 32.0)),
                        );
                    }
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if let Some(nid) = next_id {
                            if ui
                                .add(
                                    egui::Button::new(
                                        RichText::new("Next Dua →").size(13.0).color(pal.text),
                                    )
                                    .rounding(8.0)
                                    .min_size(Vec2::new(130.0, 32.0)),
                                )
                                .clicked()
                            {
                                self.open_reader(&nid);
                            }
                        } else {
                            ui.add_enabled(
                                false,
                                egui::Button::new(
                                    RichText::new("Next Dua →").size(13.0).color(pal.text_muted),
                                )
                                .rounding(8.0)
                                .min_size(Vec2::new(130.0, 32.0)),
                            );
                        }
                    });
                });
            },
        );
    }
}

#[derive(Clone, Copy, Default)]
struct SmoothScrollState {
    target_y: f32,
    current_y: f32,
    initialized: bool,
}

fn smooth_scroll_area(
    ui: &mut egui::Ui,
    id_salt: impl std::hash::Hash,
    add_contents: impl FnOnce(&mut egui::Ui),
) {
    let scroll_id = ui.make_persistent_id(&id_salt);
    let mut state = ui
        .ctx()
        .data_mut(|d| d.get_temp::<SmoothScrollState>(scroll_id))
        .unwrap_or_default();

    let (raw_delta_y, dt, pointer_pos) = ui.input(|i| {
        (
            i.raw_scroll_delta.y,
            i.unstable_dt.clamp(0.001, 0.05),
            i.pointer.hover_pos(),
        )
    });

    let avail_rect = ui.available_rect_before_wrap();
    let is_hovered = pointer_pos.map_or(false, |p| avail_rect.contains(p));

    let mut scroll_area = egui::ScrollArea::vertical()
        .id_salt(id_salt)
        .auto_shrink([false, false]);

    if state.initialized {
        scroll_area = scroll_area.vertical_scroll_offset(state.current_y);
    }

    let output = scroll_area.show(ui, add_contents);

    let max_scroll = (output.content_size.y - output.inner_rect.height()).max(0.0);

    if !state.initialized {
        state.current_y = output.state.offset.y;
        state.target_y = output.state.offset.y;
        state.initialized = true;
    }

    if is_hovered && raw_delta_y.abs() > 0.0 {
        state.target_y = (state.target_y - raw_delta_y * 1.25).clamp(0.0, max_scroll);
    } else if (output.state.offset.y - state.current_y).abs() > 1.5 {
        // Sync if user dragged the scrollbar or used keyboard/scroll_to_me
        state.target_y = output.state.offset.y.clamp(0.0, max_scroll);
        state.current_y = state.target_y;
    } else {
        state.target_y = state.target_y.clamp(0.0, max_scroll);
    }

    let diff = state.target_y - state.current_y;
    if diff.abs() > 0.25 {
        let factor = 1.0 - (-16.0 * dt).exp();
        state.current_y += diff * factor;
        ui.ctx().request_repaint();
    } else {
        state.current_y = state.target_y;
    }

    ui.ctx().data_mut(|d| d.insert_temp(scroll_id, state));
}

// ============================================================================
// High-Craft Modular UI Kit & Custom-Drawn Components
// ============================================================================

/// Consistent elevated card frame with subtle border and generous inner margin.
fn ui_card_frame(pal: &Palette) -> egui::Frame {
    egui::Frame::none()
        .fill(pal.surface)
        .stroke(Stroke::new(1.0_f32, pal.border))
        .rounding(Rounding::same(12.0))
        .inner_margin(Margin::symmetric(18.0, 14.0))
}

/// Custom-drawn section header with an accent vertical bar, title, optional
/// subtitle, and an optional right-aligned pill badge.
fn ui_section_header(
    ui: &mut egui::Ui,
    pal: &Palette,
    title: &str,
    subtitle: Option<&str>,
    badge: Option<&str>,
) {
    ui.horizontal(|ui| {
        let (bar_rect, _) = ui.allocate_exact_size(egui::vec2(4.0, 22.0), egui::Sense::hover());
        ui.painter()
            .rect_filled(bar_rect, Rounding::same(2.0), pal.accent);
        ui.add_space(6.0);
        ui.vertical(|ui| {
            ui.spacing_mut().item_spacing.y = 2.0;
            ui.label(
                RichText::new(title)
                    .size(17.0)
                    .strong()
                    .color(pal.text),
            );
            if let Some(sub) = subtitle {
                ui.label(
                    RichText::new(sub)
                        .size(12.0)
                        .color(pal.text_muted),
                );
            }
        });
        if let Some(b) = badge {
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                ui_metadata_badge(ui, pal, b, pal.accent_soft, pal.accent);
            });
        }
    });
    ui.add_space(4.0);
}

/// Animated hover/press pill button with smooth color and border interpolation.
fn ui_pill_button(
    ui: &mut egui::Ui,
    pal: &Palette,
    id_salt: impl std::hash::Hash,
    label: &str,
    active: bool,
) -> egui::Response {
    let font_id = egui::FontId::proportional(12.5);
    let galley = ui.painter().layout_no_wrap(
        label.to_string(),
        font_id,
        if active { pal.accent_text } else { pal.text },
    );
    let desired_size = egui::vec2(galley.size().x + 22.0, 28.0);
    let (rect, response) = ui.allocate_exact_size(desired_size, egui::Sense::click());

    let anim_id = ui.make_persistent_id(&id_salt);
    let hover_t = ui
        .ctx()
        .animate_bool(anim_id.with("hover"), response.hovered());
    let press_t = ui
        .ctx()
        .animate_bool(anim_id.with("press"), response.is_pointer_button_down_on());

    let base_fill = if active {
        pal.accent
    } else {
        pal.surface_alt
    };
    let hover_fill = if active {
        pal.accent
    } else {
        pal.accent_soft
    };
    let fill = lerp_color32(base_fill, hover_fill, hover_t);
    let fill = if press_t > 0.01 {
        lerp_color32(fill, pal.accent_soft, press_t * 0.35)
    } else {
        fill
    };

    let stroke_color = if active {
        pal.accent
    } else {
        lerp_color32(pal.border, pal.accent, hover_t * 0.65)
    };

    ui.painter().rect_filled(rect, Rounding::same(14.0), fill);
    ui.painter().rect_stroke(
        rect,
        Rounding::same(14.0),
        Stroke::new(1.0_f32, stroke_color),
    );

    let text_pos = rect.center() - galley.size() * 0.5;
    ui.painter().galley(
        text_pos,
        galley,
        if active { pal.accent_text } else { pal.text },
    );

    response
}

/// Linearly interpolate between two Color32 values.
fn lerp_color32(a: Color32, b: Color32, t: f32) -> Color32 {
    let t = t.clamp(0.0, 1.0);
    let inv = 1.0 - t;
    Color32::from_rgba_unmultiplied(
        (a.r() as f32 * inv + b.r() as f32 * t).round() as u8,
        (a.g() as f32 * inv + b.g() as f32 * t).round() as u8,
        (a.b() as f32 * inv + b.b() as f32 * t).round() as u8,
        (a.a() as f32 * inv + b.a() as f32 * t).round() as u8,
    )
}

/// Crisp pill badge for Dua card metadata, counts, and status indicators.
fn ui_metadata_badge(
    ui: &mut egui::Ui,
    _pal: &Palette,
    label: &str,
    bg_color: Color32,
    text_color: Color32,
) {
    let font_id = egui::FontId::proportional(11.0);
    let galley = ui
        .painter()
        .layout_no_wrap(label.to_string(), font_id, text_color);
    let size = egui::vec2(galley.size().x + 14.0, 20.0);
    let (rect, _) = ui.allocate_exact_size(size, egui::Sense::hover());
    ui.painter()
        .rect_filled(rect, Rounding::same(10.0), bg_color);
    let text_pos = rect.center() - galley.size() * 0.5;
    ui.painter().galley(text_pos, galley, text_color);
}

/// Styled empty-state card with custom-drawn circular emblem, title,
/// description, and optional primary action button.
fn ui_empty_state_card(
    ui: &mut egui::Ui,
    pal: &Palette,
    emblem: &str,
    title: &str,
    description: &str,
    action_label: Option<&str>,
) -> bool {
    let mut clicked = false;
    ui.add_space(18.0);
    ui_card_frame(pal).show(ui, |ui| {
        ui.set_min_width(ui.available_width());
        ui.vertical_centered(|ui| {
            ui.add_space(14.0);
            let (circle_rect, _) =
                ui.allocate_exact_size(egui::vec2(52.0, 52.0), egui::Sense::hover());
            ui.painter()
                .circle_filled(circle_rect.center(), 26.0, pal.accent_soft);
            ui.painter().circle_stroke(
                circle_rect.center(),
                26.0,
                Stroke::new(1.0_f32, pal.accent),
            );
            let galley = ui.painter().layout_no_wrap(
                emblem.to_string(),
                egui::FontId::proportional(20.0),
                pal.accent,
            );
            ui.painter().galley(
                circle_rect.center() - galley.size() * 0.5,
                galley,
                pal.accent,
            );

            ui.add_space(10.0);
            ui.label(RichText::new(title).size(16.0).strong().color(pal.text));
            ui.add_space(4.0);
            ui.label(
                RichText::new(description)
                    .size(13.0)
                    .color(pal.text_muted),
            );

            if let Some(btn_text) = action_label {
                ui.add_space(12.0);
                if ui_pill_button(ui, pal, ("empty_action", title), btn_text, true).clicked() {
                    clicked = true;
                }
            }
            ui.add_space(10.0);
        });
    });
    clicked
}

/// Horizontal hairline divider with a centered muted label.
fn ui_divider_with_label(ui: &mut egui::Ui, pal: &Palette, label: &str) {
    ui.add_space(6.0);
    ui.horizontal(|ui| {
        let avail = ui.available_width();
        let galley = ui.painter().layout_no_wrap(
            label.to_string(),
            egui::FontId::proportional(11.0),
            pal.text_muted,
        );
        let text_w = galley.size().x + 14.0;
        let line_w = ((avail - text_w) * 0.5).max(12.0);

        let (left_rect, _) = ui.allocate_exact_size(egui::vec2(line_w, 16.0), egui::Sense::hover());
        ui.painter().line_segment(
            [left_rect.left_center(), left_rect.right_center()],
            Stroke::new(1.0_f32, pal.border),
        );

        let (mid_rect, _) = ui.allocate_exact_size(egui::vec2(text_w, 16.0), egui::Sense::hover());
        ui.painter().galley(
            mid_rect.center() - galley.size() * 0.5,
            galley,
            pal.text_muted,
        );

        let (right_rect, _) = ui.allocate_exact_size(egui::vec2(line_w, 16.0), egui::Sense::hover());
        ui.painter().line_segment(
            [right_rect.left_center(), right_rect.right_center()],
            Stroke::new(1.0_f32, pal.border),
        );
    });
    ui.add_space(6.0);
}

/// Styled keyboard shortcut keycap pill.
fn ui_keycap_pill(ui: &mut egui::Ui, pal: &Palette, keys: &str) {
    let galley = ui.painter().layout_no_wrap(
        keys.to_string(),
        egui::FontId::monospace(11.0),
        pal.text,
    );
    let size = egui::vec2(galley.size().x + 12.0, 20.0);
    let (rect, _) = ui.allocate_exact_size(size, egui::Sense::hover());
    ui.painter()
        .rect_filled(rect, Rounding::same(5.0), pal.surface_alt);
    ui.painter().rect_stroke(
        rect,
        Rounding::same(5.0),
        Stroke::new(1.0_f32, pal.border),
    );
    ui.painter()
        .galley(rect.center() - galley.size() * 0.5, galley, pal.text);
}

/// Custom-drawn rounded progress bar.
fn ui_progress_bar(ui: &mut egui::Ui, pal: &Palette, fraction: f32, height: f32) {
    let frac = fraction.clamp(0.0, 1.0);
    let width = ui.available_width().max(40.0);
    let (rect, _) = ui.allocate_exact_size(egui::vec2(width, height), egui::Sense::hover());
    let radius = Rounding::same(height * 0.5);
    ui.painter().rect_filled(rect, radius, pal.surface_alt);
    if frac > 0.005 {
        let fill_w = (rect.width() * frac).max(height);
        let fill_rect = egui::Rect::from_min_size(rect.min, egui::vec2(fill_w.min(rect.width()), height));
        ui.painter().rect_filled(fill_rect, radius, pal.accent);
    }
}

/// Custom-drawn status indicator dot + label.
fn ui_status_dot(ui: &mut egui::Ui, pal: &Palette, color: Color32, label: &str) {
    ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = 6.0;
        let (dot_rect, _) = ui.allocate_exact_size(egui::vec2(8.0, 14.0), egui::Sense::hover());
        ui.painter().circle_filled(dot_rect.center(), 3.5, color);
        ui.label(RichText::new(label).size(12.0).color(pal.text_muted));
    });
}

/// Key-value diagnostic row with optional status dot.
fn ui_diagnostic_kv_row(
    ui: &mut egui::Ui,
    pal: &Palette,
    key: &str,
    value: &str,
    status_color: Option<Color32>,
) {
    ui.horizontal(|ui| {
        ui.label(
            RichText::new(key)
                .size(12.5)
                .color(pal.text_muted),
        );
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            ui.label(
                RichText::new(value)
                    .size(12.5)
                    .strong()
                    .color(pal.text),
            );
            if let Some(c) = status_color {
                let (dot_rect, _) =
                    ui.allocate_exact_size(egui::vec2(10.0, 14.0), egui::Sense::hover());
                ui.painter().circle_filled(dot_rect.center(), 3.5, c);
            }
        });
    });
}

/// Reader focus/progress header showing position in library and section completeness.
fn ui_reading_progress_bar(
    ui: &mut egui::Ui,
    pal: &Palette,
    current_idx: usize,
    total_count: usize,
    filled_sections: usize,
) {
    ui_card_frame(pal).show(ui, |ui| {
        ui.horizontal(|ui| {
            let pos_text = if total_count > 0 {
                format!("Dua {} of {}", current_idx + 1, total_count)
            } else {
                "Reader".to_string()
            };
            ui_metadata_badge(ui, pal, &pos_text, pal.accent_soft, pal.accent);
            ui_metadata_badge(
                ui,
                pal,
                &format!("{filled_sections}/3 sections"),
                pal.surface_alt,
                pal.text_muted,
            );
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let pct = if total_count > 0 {
                    ((current_idx + 1) as f32 / total_count as f32 * 100.0).round() as usize
                } else {
                    100
                };
                ui.label(
                    RichText::new(format!("{pct}%"))
                        .size(11.5)
                        .color(pal.text_muted),
                );
            });
        });
        ui.add_space(6.0);
        let frac = if total_count > 0 {
            (current_idx + 1) as f32 / total_count as f32
        } else {
            1.0
        };
        ui_progress_bar(ui, pal, frac, 5.0);
    });
}

/// Guided section-by-section header for the 3-section Dua editor.
fn ui_editor_section_card_header(
    ui: &mut egui::Ui,
    pal: &Palette,
    step_num: usize,
    title: &str,
    subtitle: &str,
    has_content: bool,
    image_count: usize,
) {
    ui.horizontal(|ui| {
        let (badge_rect, _) =
            ui.allocate_exact_size(egui::vec2(24.0, 24.0), egui::Sense::hover());
        let bg = if has_content { pal.accent } else { pal.surface_alt };
        let fg = if has_content { pal.accent_text } else { pal.text_muted };
        ui.painter().circle_filled(badge_rect.center(), 12.0, bg);
        let galley = ui.painter().layout_no_wrap(
            step_num.to_string(),
            egui::FontId::proportional(12.0),
            fg,
        );
        ui.painter()
            .galley(badge_rect.center() - galley.size() * 0.5, galley, fg);

        ui.add_space(6.0);
        ui.vertical(|ui| {
            ui.spacing_mut().item_spacing.y = 1.0;
            ui.label(RichText::new(title).size(14.5).strong().color(pal.text));
            ui.label(RichText::new(subtitle).size(11.5).color(pal.text_muted));
        });

        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if image_count > 0 {
                ui_metadata_badge(
                    ui,
                    pal,
                    &format!("{image_count} img"),
                    pal.accent_soft,
                    pal.accent,
                );
            }
            if has_content {
                ui_status_dot(ui, pal, pal.accent, "Ready");
            } else {
                ui_status_dot(ui, pal, pal.text_muted, "Optional");
            }
        });
    });
    ui.add_space(6.0);
}

/// Renders a compact metadata badge strip for a Dua card (sections, images, category).
fn ui_dua_card_metadata_strip(ui: &mut egui::Ui, pal: &Palette, dua: &Dua) {
    ui.horizontal_wrapped(|ui| {
        ui.spacing_mut().item_spacing = egui::vec2(6.0, 4.0);
        let img_count = dua.dua_section.images.len()
            + dua.meaning_section.images.len()
            + dua.benefits_section.images.len();
        if !dua.dua_section.images.is_empty() {
            ui_metadata_badge(ui, pal, "Dua", pal.accent_soft, pal.accent);
        }
        if !dua.meaning_section.text.trim().is_empty() || !dua.meaning_section.images.is_empty() {
            ui_metadata_badge(ui, pal, "Meaning", pal.surface_alt, pal.text_muted);
        }
        if !dua.benefits_section.text.trim().is_empty() || !dua.benefits_section.images.is_empty() {
            ui_metadata_badge(ui, pal, "Benefits", pal.surface_alt, pal.text_muted);
        }
        if img_count > 0 {
            ui_metadata_badge(
                ui,
                pal,
                &format!("{img_count} img"),
                pal.surface_alt,
                pal.text_muted,
            );
        }
        if dua.is_favorite {
            ui_metadata_badge(ui, pal, "Favorite", pal.accent_soft, pal.accent);
        }
    });
}

/// Custom-drawn category/tag chip with an embedded count pill.
fn ui_category_chip_with_count(
    ui: &mut egui::Ui,
    pal: &Palette,
    id_salt: impl std::hash::Hash,
    name: &str,
    count: usize,
    selected: bool,
) -> egui::Response {
    let label = format!("{name}  ({count})");
    ui_pill_button(ui, pal, id_salt, &label, selected)
}

/// Backup & storage health card showing library readiness and WebP cache status.
fn ui_backup_health_card(
    ui: &mut egui::Ui,
    pal: &Palette,
    total_duas: usize,
    total_imgs: usize,
    auto_cache_webp: bool,
) {
    ui_card_frame(pal).show(ui, |ui| {
        ui_section_header(
            ui,
            pal,
            "Library Health & Storage",
            Some("Offline-first local SQLite + WebP asset cache"),
            Some(if auto_cache_webp { "WebP Active" } else { "Standard" }),
        );
        ui.add_space(6.0);
        ui_diagnostic_kv_row(
            ui,
            pal,
            "Total Duas Indexed",
            &format!("{total_duas}"),
            Some(pal.accent),
        );
        ui_diagnostic_kv_row(
            ui,
            pal,
            "Cached Media Assets",
            &format!("{total_imgs}"),
            None,
        );
        ui_diagnostic_kv_row(
            ui,
            pal,
            "WebP Auto-Optimization",
            if auto_cache_webp { "Enabled" } else { "Disabled" },
            Some(if auto_cache_webp { pal.accent } else { pal.text_muted }),
        );
    });
}

/// Polished command palette row with hover/selected highlight, title, subtitle, and keycap.
fn ui_command_palette_row(
    ui: &mut egui::Ui,
    pal: &Palette,
    id_salt: impl std::hash::Hash,
    title: &str,
    subtitle: Option<&str>,
    shortcut: Option<&str>,
    selected: bool,
) -> egui::Response {
    let row_height = if subtitle.is_some() { 46.0 } else { 34.0 };
    let desired = egui::vec2(ui.available_width(), row_height);
    let (rect, response) = ui.allocate_exact_size(desired, egui::Sense::click());
    let anim_id = ui.make_persistent_id(&id_salt);
    let hover_t = ui
        .ctx()
        .animate_bool(anim_id.with("cmd_hover"), response.hovered() || selected);

    let bg = lerp_color32(pal.surface, pal.accent_soft, hover_t);
    ui.painter().rect_filled(rect, Rounding::same(8.0), bg);
    if selected {
        ui.painter().rect_stroke(
            rect,
            Rounding::same(8.0),
            Stroke::new(1.0_f32, pal.accent),
        );
    }

    let inner = rect.shrink2(egui::vec2(12.0, 6.0));
    let title_galley = ui.painter().layout_no_wrap(
        title.to_string(),
        egui::FontId::proportional(13.5),
        pal.text,
    );
    let title_pos = if subtitle.is_some() {
        inner.left_top()
    } else {
        egui::pos2(inner.left(), inner.center().y - title_galley.size().y * 0.5)
    };
    ui.painter().galley(title_pos, title_galley, pal.text);

    if let Some(sub) = subtitle {
        let sub_galley = ui.painter().layout_no_wrap(
            sub.to_string(),
            egui::FontId::proportional(11.5),
            pal.text_muted,
        );
        let sub_pos = egui::pos2(inner.left(), inner.bottom() - sub_galley.size().y);
        ui.painter().galley(sub_pos, sub_galley, pal.text_muted);
    }

    if let Some(keys) = shortcut {
        let key_galley = ui.painter().layout_no_wrap(
            keys.to_string(),
            egui::FontId::monospace(11.0),
            pal.text_muted,
        );
        let key_pos = egui::pos2(
            inner.right() - key_galley.size().x,
            inner.center().y - key_galley.size().y * 0.5,
        );
        ui.painter().galley(key_pos, key_galley, pal.text_muted);
    }

    response
}
