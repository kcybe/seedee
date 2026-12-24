//! Stands in for yt-dlp in the Windows check, as a real console program: it writes down that it was asked,
//! starts a program of its own as yt-dlp.exe does, takes its time, and prints an address. A file `hold` beside it
//! says for how many seconds.
use std::{env, fs, io::Write, process::Command, thread, time::{Duration, SystemTime, UNIX_EPOCH}};

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let here = env::current_exe().expect("its own path");
    let beside = here.parent().expect("a folder");
    if args.first().map(String::as_str) == Some("inner") { return thread::sleep(Duration::from_secs(600)); }
    let hold = fs::read_to_string(beside.join("hold")).ok().and_then(|s| s.trim().parse().ok()).unwrap_or(6);
    let mut inner = Command::new(&here).arg("inner").spawn().expect("a program of its own");
    let mut log = fs::OpenOptions::new().create(true).append(true).open(beside.join("asked")).expect("its note");
    writeln!(log, "{} {} {}", std::process::id(), inner.id(), args.join(" ")).expect("its note");
    thread::sleep(Duration::from_secs(hold));
    let _ = inner.kill();
    let ends = SystemTime::now().duration_since(UNIX_EPOCH).expect("a clock").as_secs() + 6 * 3600;
    println!("https://rr1.googlevideo.com/videoplayback/stand-in?expire={ends}");
}
