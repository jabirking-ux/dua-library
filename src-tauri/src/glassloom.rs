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
        if is_dark {
            Color32::from_rgb(24, 30, 28)
        } else {
            Color32::WHITE
        }
    }

    pub fn rim_stroke(self, is_dark: bool) -> Stroke {
        let color = if is_dark {
            Color32::from_rgb(44, 54, 50)
        } else {
            Color32::from_rgb(220, 226, 223)
        };
        Stroke::new(1.0_f32, color)
    }
}

/// Renders a solid, opaque, crisp surface with a 1.0px border.
pub fn glass_surface<R>(
    ui: &mut egui::Ui,
    is_dark: bool,
    strength: GlassStrength,
    rounding: f32,
    padding: Margin,
    add_contents: impl FnOnce(&mut egui::Ui) -> R,
) -> egui::InnerResponse<R> {
    egui::Frame::none()
        .fill(strength.fill(is_dark))
        .stroke(strength.rim_stroke(is_dark))
        .rounding(Rounding::same(rounding))
        .inner_margin(padding)
        .show(ui, add_contents)
}
