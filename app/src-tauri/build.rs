fn main() {
    updates();
    tauri_build::build()
}

/// Where new versions come from and who may sign them, built in for good: a finished app takes neither from anywhere
/// else. Only a build that is told so has them (.github/actions/build), so one somebody makes for themselves stays as it is.
fn updates() {
    println!("cargo:rerun-if-env-changed=SEEDEE_UPDATES");
    let Some(file) = std::env::var_os("SEEDEE_UPDATES").filter(|f| !f.is_empty()) else { return };
    let file = std::path::PathBuf::from(file);
    println!("cargo:rerun-if-changed={}", file.display());
    let text = std::fs::read_to_string(&file).unwrap_or_else(|e| panic!("{}: {e}", file.display()));
    assert!(!text.contains("STAND-IN"), "{} still has the stand-in for the public key. docs/development.md says how the real one is made.", file.display());
    println!("cargo:rustc-env=SEEDEE_UPDATES_BUILT_IN={}", text.split_whitespace().collect::<Vec<_>>().join(" "));
}
