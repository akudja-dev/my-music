//! Системные сведения Windows: акцент, поддержка Mica.

/// DWORD AccentColor из реестра DWM хранится как 0xAABBGGRR.
pub fn accent_from_abgr(value: u32) -> String {
    let red = value & 0xff;
    let green = (value >> 8) & 0xff;
    let blue = (value >> 16) & 0xff;
    format!("#{red:02x}{green:02x}{blue:02x}")
}

/// Mica есть в Windows 11 (сборка 22000+) и видна при включённой прозрачности.
pub fn supports_mica(build: u32, transparency: bool) -> bool {
    build >= 22000 && transparency
}

#[cfg(windows)]
mod imp {
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

    pub fn accent() -> Option<String> {
        let key = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\Windows\DWM").ok()?;
        let value: u32 = key.get_value("AccentColor").ok()?;
        Some(super::accent_from_abgr(value))
    }

    pub fn build() -> u32 {
        RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion")
            .and_then(|key| key.get_value::<String, _>("CurrentBuildNumber"))
            .ok()
            .and_then(|value| value.trim().parse().ok())
            .unwrap_or(0)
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

    pub fn build() -> u32 {
        0
    }

    pub fn transparency() -> bool {
        false
    }
}

pub fn system_accent() -> Option<String> {
    imp::accent()
}

pub fn windows_build() -> u32 {
    imp::build()
}

pub fn transparency_enabled() -> bool {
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

    #[test]
    fn mica_needs_windows_11_and_transparency() {
        assert!(supports_mica(22621, true));
        assert!(!supports_mica(19045, true));
        assert!(!supports_mica(26100, false));
    }

    #[cfg(windows)]
    #[test]
    fn this_machine_reports_a_build() {
        assert!(windows_build() > 10000);
    }
}
