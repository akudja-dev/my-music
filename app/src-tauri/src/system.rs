//! Системные сведения Windows: акцентный цвет, поддержка блюра.

/// DWORD AccentColor из реестра DWM хранится как 0xAABBGGRR.
pub fn accent_from_abgr(value: u32) -> String {
    let red = value & 0xff;
    let green = (value >> 8) & 0xff;
    let blue = (value >> 16) & 0xff;
    format!("#{red:02x}{green:02x}{blue:02x}")
}

#[cfg(windows)]
mod imp {
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;

    pub fn accent() -> Option<String> {
        let key = RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey(r"Software\Microsoft\Windows\DWM")
            .ok()?;
        let value: u32 = key.get_value("AccentColor").ok()?;
        Some(super::accent_from_abgr(value))
    }

    pub fn transparency() -> bool {
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")
            .and_then(|key| key.get_value::<u32, _>("EnableTransparency"))
            .map(|value| value != 0)
            .unwrap_or(true)
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn accent() -> Option<String> {
        None
    }

    pub fn transparency() -> bool {
        false
    }
}

pub fn system_accent() -> Option<String> {
    imp::accent()
}

/// Блюр за окном (acrylic) виден только при включённой в Windows прозрачности.
pub fn supports_blur() -> bool {
    imp::transparency()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accent_converts_abgr_to_rgb_hex() {
        assert_eq!(accent_from_abgr(0xffd4_7800), "#0078d4");
        assert_eq!(accent_from_abgr(0xff00_ff00), "#00ff00");
        assert_eq!(accent_from_abgr(0), "#000000");
    }

    #[cfg(not(windows))]
    #[test]
    fn blur_needs_transparency_support() {
        assert!(!supports_blur());
    }

    #[cfg(windows)]
    #[test]
    fn blur_follows_the_windows_transparency_setting() {
        assert_eq!(supports_blur(), imp::transparency());
    }
}
