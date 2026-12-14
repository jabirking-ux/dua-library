use eframe::egui::{self, Color32, Margin, Rounding, Stroke};

/// Glassloom material strength presets ported to egui.
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GlassStrength {
    Clear,
    Regular,
    Frosted,
}

impl GlassStrength {
    pub fn fill(self, is_dark: bool) -> Color32 {
        match (self, is_dark) {
            (GlassStrength::Clear, false) => Color32::from_rgba_unmultiplied(255, 255, 255, 190),
            (GlassStrength::Clear, true) => Color32::from_rgba_unmultiplied(22, 30, 28, 185),
            (GlassStrength::Regular, false) => Color32::from_rgba_unmultiplied(255, 255, 255, 226),
            (GlassStrength::Regular, true) => Color32::from_rgba_unmultiplied(22, 30, 28, 218),
            (GlassStrength::Frosted, false) => Color32::from_rgba_unmultiplied(248, 251, 250, 242),
            (GlassStrength::Frosted, true) => Color32::from_rgba_unmultiplied(28, 38, 35, 236),
        }
    }

    pub fn rim_stroke(self, is_dark: bool) -> Stroke {
        let color = if is_dark {
            Color32::from_rgba_unmultiplied(255, 255, 255, 34)
        } else {
            Color32::from_rgba_unmultiplied(194, 206, 201, 175)
        };
        Stroke::new(1.0_f32, color)
    }

    pub fn inner_highlight(self, is_dark: bool) -> Color32 {
        if is_dark {
            Color32::from_rgba_unmultiplied(255, 255, 255, 18)
        } else {
            Color32::from_rgba_unmultiplied(255, 255, 255, 190)
        }
    }
}

/// Renders a Glassloom-style Liquid Glass surface with translucent fill,
/// outer rim border, and subtle inner specular highlight.
pub fn glass_surface<R>(
    ui: &mut egui::Ui,
    is_dark: bool,
    strength: GlassStrength,
    rounding: f32,
    padding: Margin,
    add_contents: impl FnOnce(&mut egui::Ui) -> R,
) -> egui::InnerResponse<R> {
    let resp = egui::Frame::none()
        .fill(strength.fill(is_dark))
        .stroke(strength.rim_stroke(is_dark))
        .rounding(Rounding::same(rounding))
        .inner_margin(padding)
        .show(ui, add_contents);

    let inner_rect = resp.response.rect.shrink(1.0);
    if inner_rect.is_positive() {
        ui.painter().rect_stroke(
            inner_rect,
            Rounding::same((rounding - 1.0).max(0.0)),
            Stroke::new(0.75_f32, strength.inner_highlight(is_dark)),
        );
    }
    resp
}
