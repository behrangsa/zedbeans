//! ZedBeans: Java formatting with google-java-format.
//!
//! Zed extensions can only add formatters by providing a language server. This
//! extension starts a tiny LSP shim (`lsp/gjf-lsp.js`, run with Zed's bundled
//! Node.js) that formats documents by piping them through google-java-format.
//!
//! The google-java-format binary is resolved in this order:
//! 1. `lsp.google-java-format.binary.path` from the user's settings (a native
//!    binary or an `-all-deps.jar`).
//! 2. The latest GitHub release of google/google-java-format, downloaded into
//!    the extension's work directory. A GraalVM native binary is used where
//!    one is published; otherwise the `-all-deps.jar` plus a JDK 21+ `java`.
//! 3. If GitHub can't be reached, the newest version downloaded earlier.

use std::fs;
use std::path::{Path, PathBuf};

use zed_extension_api::{
    self as zed, settings::LspSettings, Architecture, DownloadedFileType, GithubReleaseOptions,
    LanguageServerId, LanguageServerInstallationStatus, Os, Result, Worktree,
};

const SERVER_NAME: &str = "google-java-format";
const GJF_REPO: &str = "google/google-java-format";
const VERSION_DIR_PREFIX: &str = "google-java-format-";
const SHIM_FILE: &str = "gjf-lsp.js";
const SHIM_SOURCE: &str = include_str!("../lsp/gjf-lsp.js");

/// How to run google-java-format.
#[derive(Clone, Debug)]
enum Formatter {
    /// A self-contained native executable.
    Native(String),
    /// `java -jar <jar>`; `java` is looked up when the server starts.
    Jar(String),
}

struct ZedBeans {
    /// Formatter downloaded during this session (avoids hitting GitHub on
    /// every language server restart).
    cached: Option<Formatter>,
}

impl ZedBeans {
    fn work_dir() -> Result<PathBuf> {
        std::env::current_dir().map_err(|e| format!("cannot determine extension work directory: {e}"))
    }

    fn absolute(relative: &str) -> Result<String> {
        Ok(Self::work_dir()?.join(relative).to_string_lossy().into_owned())
    }

    /// Release asset to download for the current platform.
    fn asset_name(version: &str) -> (String, bool) {
        let (os, arch) = zed::current_platform();
        let native = match (os, arch) {
            (Os::Linux, Architecture::X8664) => Some("google-java-format_linux-x86-64"),
            (Os::Linux, Architecture::Aarch64) => Some("google-java-format_linux-arm64"),
            (Os::Mac, Architecture::Aarch64) => Some("google-java-format_darwin-arm64"),
            (Os::Windows, Architecture::X8664) => Some("google-java-format_windows-x86-64.exe"),
            _ => None,
        };
        match native {
            Some(name) => (name.to_string(), true),
            None => (format!("google-java-format-{version}-all-deps.jar"), false),
        }
    }

    fn formatter_from_path(path: String) -> Formatter {
        if path.ends_with(".jar") {
            Formatter::Jar(path)
        } else {
            Formatter::Native(path)
        }
    }

    /// The newest previously downloaded formatter, if any (used when offline).
    fn newest_downloaded() -> Option<Formatter> {
        let mut dirs: Vec<(Vec<u64>, PathBuf)> = fs::read_dir(".")
            .ok()?
            .flatten()
            .filter_map(|entry| {
                let name = entry.file_name().to_string_lossy().into_owned();
                let version = name.strip_prefix(VERSION_DIR_PREFIX)?.to_string();
                let key = version.split('.').map(|p| p.parse().unwrap_or(0)).collect();
                Some((key, entry.path()))
            })
            .collect();
        dirs.sort();
        let (_, dir) = dirs.pop()?;
        let file = fs::read_dir(&dir).ok()?.flatten().next()?.path();
        let relative = file.to_string_lossy().trim_start_matches("./").to_string();
        Some(Self::formatter_from_path(Self::absolute(&relative).ok()?))
    }

    fn download_latest(&self, id: &LanguageServerId) -> Result<Formatter> {
        zed::set_language_server_installation_status(
            id,
            &LanguageServerInstallationStatus::CheckingForUpdate,
        );
        let release = zed::latest_github_release(
            GJF_REPO,
            GithubReleaseOptions { require_assets: true, pre_release: false },
        )?;
        let version = release.version.trim_start_matches('v').to_string();
        let (asset_name, is_native) = Self::asset_name(&version);
        let asset = release
            .assets
            .iter()
            .find(|a| a.name == asset_name)
            .ok_or_else(|| format!("google-java-format {version} has no asset named {asset_name}"))?;

        let version_dir = format!("{VERSION_DIR_PREFIX}{version}");
        let relative = format!("{version_dir}/{asset_name}");
        let exists = fs::metadata(&relative).map(|m| m.is_file() && m.len() > 0).unwrap_or(false);

        if !exists {
            zed::set_language_server_installation_status(
                id,
                &LanguageServerInstallationStatus::Downloading,
            );
            fs::create_dir_all(&version_dir)
                .map_err(|e| format!("failed to create {version_dir}: {e}"))?;
            zed::download_file(&asset.download_url, &relative, DownloadedFileType::Uncompressed)
                .map_err(|e| format!("failed to download {asset_name}: {e}"))?;
            if is_native {
                zed::make_file_executable(&relative)?;
            }
            // Remove older versions.
            if let Ok(entries) = fs::read_dir(".") {
                for entry in entries.flatten() {
                    let name = entry.file_name().to_string_lossy().into_owned();
                    if name.starts_with(VERSION_DIR_PREFIX) && name != version_dir {
                        fs::remove_dir_all(entry.path()).ok();
                    }
                }
            }
        }

        let path = Self::absolute(&relative)?;
        Ok(if is_native { Formatter::Native(path) } else { Formatter::Jar(path) })
    }

    fn resolve_formatter(&mut self, id: &LanguageServerId, settings: &LspSettings) -> Result<Formatter> {
        if let Some(path) = settings.binary.as_ref().and_then(|b| b.path.clone()) {
            return Ok(Self::formatter_from_path(path));
        }
        if let Some(formatter) = &self.cached {
            return Ok(formatter.clone());
        }
        let formatter = match self.download_latest(id) {
            Ok(formatter) => formatter,
            Err(err) => match Self::newest_downloaded() {
                Some(formatter) => formatter,
                None => {
                    zed::set_language_server_installation_status(
                        id,
                        &LanguageServerInstallationStatus::Failed(err.clone()),
                    );
                    return Err(err);
                }
            },
        };
        zed::set_language_server_installation_status(id, &LanguageServerInstallationStatus::None);
        self.cached = Some(formatter.clone());
        Ok(formatter)
    }

    fn find_java(worktree: &Worktree) -> Result<String> {
        let java_home = worktree
            .shell_env()
            .into_iter()
            .find(|(k, _)| k == "JAVA_HOME")
            .map(|(_, v)| v);
        if let Some(home) = java_home {
            let exe = if zed::current_platform().0 == Os::Windows { "java.exe" } else { "java" };
            let candidate = Path::new(&home).join("bin").join(exe);
            // The extension sandbox can't stat arbitrary host paths, so trust JAVA_HOME.
            return Ok(candidate.to_string_lossy().into_owned());
        }
        worktree.which("java").ok_or_else(|| {
            "google-java-format has no native binary for this platform and needs a JDK 21+: \
             set JAVA_HOME or put `java` on PATH (or set lsp.google-java-format.binary.path)"
                .to_string()
        })
    }

    fn write_shim() -> Result<String> {
        fs::write(SHIM_FILE, SHIM_SOURCE).map_err(|e| format!("failed to write {SHIM_FILE}: {e}"))?;
        Self::absolute(SHIM_FILE)
    }

    /// Settings forwarded to the shim (style, maxLineLength, skip* flags, extraArgs).
    fn shim_settings(worktree: &Worktree) -> Option<zed::serde_json::Value> {
        LspSettings::for_worktree(SERVER_NAME, worktree).ok().and_then(|s| s.settings)
    }
}

impl zed::Extension for ZedBeans {
    fn new() -> Self {
        Self { cached: None }
    }

    fn language_server_command(
        &mut self,
        id: &LanguageServerId,
        worktree: &Worktree,
    ) -> Result<zed::Command> {
        let settings = LspSettings::for_worktree(SERVER_NAME, worktree).unwrap_or_default();
        let formatter = self.resolve_formatter(id, &settings)?;
        let shim = Self::write_shim()?;

        let mut args = vec![shim];
        match formatter {
            Formatter::Native(path) => args.extend(["--gjf".to_string(), path]),
            Formatter::Jar(jar) => {
                args.extend(["--java".to_string(), Self::find_java(worktree)?, "--jar".to_string(), jar])
            }
        }

        let env = settings
            .binary
            .and_then(|b| b.env)
            .map(|env| env.into_iter().collect())
            .unwrap_or_default();

        Ok(zed::Command { command: zed::node_binary_path()?, args, env })
    }

    fn language_server_initialization_options(
        &mut self,
        _id: &LanguageServerId,
        worktree: &Worktree,
    ) -> Result<Option<zed::serde_json::Value>> {
        Ok(Self::shim_settings(worktree))
    }

    fn language_server_workspace_configuration(
        &mut self,
        _id: &LanguageServerId,
        worktree: &Worktree,
    ) -> Result<Option<zed::serde_json::Value>> {
        Ok(Self::shim_settings(worktree))
    }
}

zed::register_extension!(ZedBeans);
