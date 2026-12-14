use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DuaSectionType {
    Dua,
    Meaning,
    Benefits,
}

impl DuaSectionType {
    pub fn as_str(&self) -> &'static str {
        match self {
            DuaSectionType::Dua => "dua",
            DuaSectionType::Meaning => "meaning",
            DuaSectionType::Benefits => "benefits",
        }
    }

    pub fn from_str(s: &str) -> Result<Self, String> {
        match s {
            "dua" => Ok(DuaSectionType::Dua),
            "meaning" => Ok(DuaSectionType::Meaning),
            "benefits" => Ok(DuaSectionType::Benefits),
            _ => Err(format!("Invalid section type: {s}")),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuaImage {
    pub id: String,
    pub dua_id: String,
    pub section: DuaSectionType,
    pub original_uri: String,
    pub thumbnail_uri: Option<String>,
    pub display_order: i64,
    pub mime_type: String,
    pub file_size_bytes: i64,
    pub width: Option<i64>,
    pub height: Option<i64>,
    pub checksum_sha256: String,
    pub created_at: String,
}

/// Section 1: The Dua (Images ONLY — never typed text).
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DuaImageSection {
    pub images: Vec<DuaImage>,
}

/// Section 2 (The Meaning) & Section 3 (The Benefits).
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DuaMixedSection {
    pub text: String,
    pub images: Vec<DuaImage>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DuaReference {
    pub source: Option<String>,
    pub reference: Option<String>,
    pub collection: Option<String>,
    pub authenticity_info: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: String,
    pub name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Dua {
    pub id: String,
    pub title: String,
    pub notes: Option<String>,
    pub category: Option<Category>,
    pub tags: Vec<Tag>,
    pub is_favorite: bool,
    pub dua_section: DuaImageSection,
    pub meaning_section: DuaMixedSection,
    pub benefits_section: DuaMixedSection,
    pub reference: Option<DuaReference>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DuaFilter {
    pub search_query: Option<String>,
    pub category_id: Option<String>,
    pub tag_ids: Option<Vec<String>>,
    pub favorites_only: Option<bool>,
    pub sort_order: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupPreview {
    pub format_version: i64,
    pub created_at: String,
    pub dua_count: usize,
    pub category_count: usize,
    pub tag_count: usize,
    pub image_count: usize,
    pub duplicate_dua_count: usize,
    pub is_compatible: bool,
    pub incompatibility_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupResult {
    pub success: bool,
    pub message: String,
    pub archive_path: Option<String>,
    pub duas_processed: usize,
    pub images_processed: usize,
    pub duas_skipped: usize,
}
