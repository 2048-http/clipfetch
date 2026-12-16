use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
fn hide_console(command: &mut Command) {
    command.creation_flags(0x08000000);
}

#[cfg(not(target_os = "windows"))]
fn hide_console(_command: &mut Command) {}

#[cfg(target_os = "windows")]
fn shell_open_directory(directory: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "shell32")]
    extern "system" {
        #[link_name = "ShellExecuteW"]
        fn shell_execute_w(
            hwnd: *mut std::ffi::c_void,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show_command: i32,
        ) -> isize;
    }

    let operation: Vec<u16> = std::ffi::OsStr::new("open")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let target: Vec<u16> = directory
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let result = unsafe {
        shell_execute_w(
            std::ptr::null_mut(),
            operation.as_ptr(),
            target.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        )
    };
    if result <= 32 {
        Err(format!("Windows 无法打开目录（ShellExecute 错误码：{result}）"))
    } else {
        Ok(())
    }
}

#[cfg(target_os = "windows")]
fn shell_open_url(url: &str) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "shell32")]
    extern "system" {
        #[link_name = "ShellExecuteW"]
        fn shell_execute_w(
            hwnd: *mut std::ffi::c_void,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show_command: i32,
        ) -> isize;
    }

    let operation: Vec<u16> = std::ffi::OsStr::new("open")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let target: Vec<u16> = std::ffi::OsStr::new(url)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let result = unsafe {
        shell_execute_w(
            std::ptr::null_mut(),
            operation.as_ptr(),
            target.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        )
    };
    if result <= 32 {
        Err(format!("Windows 无法打开更新地址（ShellExecute 错误码：{result}）"))
    } else {
        Ok(())
    }
}

#[cfg(not(target_os = "windows"))]
fn shell_open_url(url: &str) -> Result<(), String> {
    let mut command = Command::new("xdg-open");
    command.arg(url);
    command
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("无法打开更新地址：{error}"))
}

#[cfg(not(target_os = "windows"))]
fn shell_open_directory(directory: &Path) -> Result<(), String> {
    let mut command = Command::new("xdg-open");
    command.arg(directory);
    command
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("无法打开下载目录：{error}"))
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadProgress {
    phase: String,
    current: usize,
    total: usize,
    percent: Option<f64>,
    file_name: Option<String>,
}

fn emit_download_progress(
    app: &tauri::AppHandle,
    phase: &str,
    current: usize,
    total: usize,
    percent: Option<f64>,
    file_name: Option<String>,
) {
    use tauri::Emitter;
    let _ = app.emit("download-progress", DownloadProgress {
        phase: phase.to_string(),
        current,
        total: total.max(1),
        percent,
        file_name,
    });
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct VideoInfo {
    title: String,
    platform: String,
    duration: String,
    thumbnail: Option<String>,
}

#[derive(Deserialize)]
struct DownloadFile {
    url: String,
    label: Option<String>,
    #[serde(default)]
    kind: Option<String>,
    #[serde(default)]
    poster: Option<String>,
}

fn validate_url(url: &str) -> Result<(), String> {
    if url.starts_with("https://") || url.starts_with("http://") {
        Ok(())
    } else {
        Err("请输入有效的 http(s) 视频链接".into())
    }
}

#[derive(Serialize)]
struct ParseApiResponse {
    status: u16,
    body: String,
}

#[tauri::command]
async fn request_parse_api(
    url: String,
    method: String,
    body: Option<String>,
) -> Result<ParseApiResponse, String> {
    validate_url(&url)?;
    if !matches!(method.as_str(), "GET" | "POST")
        || !url.split('?').next().unwrap_or_default().ends_with(".php") {
        return Err("不支持的解析服务请求".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        // Configuration goes through stdin so login passwords and bearer tokens
        // never appear in the process command line. Do not follow redirects.
        let quote = |value: &str| serde_json::to_string(value).map_err(|_| "请求编码失败".to_string());
        let mut config = format!("url = {}\nheader = \"Accept: application/json\"\nheader = \"Content-Type: application/json\"\nheader = \"X-CS-Encrypted: 1\"\n", quote(&url)?);
        if let Some(value) = body {
            config.push_str(&format!("data = {}\n", quote(&value)?));
        }
        let mut curl = Command::new("curl.exe");
        curl.args(["--disable", "--config", "-", "--silent", "--show-error", "--request", &method,
            "--connect-timeout", "15", "--max-time", "180", "--max-filesize", "16777216",
            "--write-out", "\n%{http_code}"])
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        hide_console(&mut curl);
        let mut child = curl.spawn().map_err(|_| "无法启动解析服务请求".to_string())?;
        let write_result = child.stdin.take().ok_or_else(|| "无法写入解析请求".to_string())?
            .write_all(config.as_bytes());
        if write_result.is_err() {
            let _ = child.kill();
            let _ = child.wait();
            return Err("无法写入解析请求".into());
        }
        let output = child.wait_with_output().map_err(|_| "解析服务请求失败".to_string())?;
        if !output.status.success() { return Err("无法连接解析服务，请检查网络后重试".into()); }
        let text = String::from_utf8(output.stdout).map_err(|_| "解析服务返回数据编码无效".to_string())?;
        let (body, status) = text.rsplit_once('\n').ok_or_else(|| "解析服务响应无效".to_string())?;
        let status = status.trim().parse::<u16>().map_err(|_| "解析服务状态码无效".to_string())?;
        Ok(ParseApiResponse { status, body: body.to_string() })
    }).await.map_err(|_| "解析服务请求失败".to_string())?
}

fn format_duration(seconds: f64) -> String {
    let total = seconds.max(0.0).round() as u64;
    format!("{:02}:{:02}", total / 60, total % 60)
}

fn safe_file_name(value: &str) -> String {
    let value: String = value
        .chars()
        .filter(|character| !character.is_control() && !r#"<>:"/\|?*"#.contains(*character))
        .take(60)
        .collect();
    let value = value.trim().trim_end_matches(['.', ' ']);
    if value.is_empty() { "解析图片".into() } else { value.into() }
}

fn image_extension(url: &str) -> &'static str {
    let path = url.split('?').next().unwrap_or_default().to_ascii_lowercase();
    if path.ends_with(".mp4") { "mp4" }
    else if path.ends_with(".m4v") { "mp4" }
    else if path.ends_with(".mov") { "mov" }
    else if path.ends_with(".webm") { "webm" }
    else if path.ends_with(".png") { "png" }
    else if path.ends_with(".webp") { "webp" }
    else if path.ends_with(".gif") { "gif" }
    else if path.ends_with(".avif") { "avif" }
    else { "jpg" }
}

fn media_referer(url: &str) -> Option<&'static str> {
    let normalized = url.to_ascii_lowercase();
    if normalized.contains("xhscdn.com") || normalized.contains("xiaohongshu.com") {
        Some("https://www.xiaohongshu.com/")
    } else if normalized.contains("douyin.com")
        || normalized.contains("iesdouyin.com")
        || normalized.contains("douyinvod.com")
        || normalized.contains("byteimg.com")
        || normalized.contains("bytedance.com") {
        Some("https://www.douyin.com/")
    } else if normalized.contains("kuaishou.com") || normalized.contains("kwimgs.com") {
        Some("https://www.kuaishou.com/")
    } else if normalized.contains("bilibili.com") || normalized.contains("bilivideo.com") {
        Some("https://www.bilibili.com/")
    } else {
        None
    }
}

fn friendly_download_error(message: &str) -> String {
    let normalized = message.to_ascii_lowercase();
    if normalized.contains("schannel") || normalized.contains("initializesecuritycontext") {
        "Windows 安全连接建立失败，请确认系统时间正确，并暂时关闭 HTTPS 代理后重试".into()
    } else if normalized.contains("timed out") || normalized.contains("timeout") {
        "连接媒体服务器超时，请检查网络后重试".into()
    } else if normalized.contains("403") {
        "媒体地址已失效或来源平台拒绝访问，请重新解析后再下载".into()
    } else if message.trim().is_empty() {
        "媒体服务器连接失败，请稍后重试".into()
    } else {
        message.trim().to_string()
    }
}

fn download_remote_file(url: &str, file_path: &Path, error_label: &str) -> Result<(), String> {
    let mut last_error = String::new();
    for attempt in 0..3 {
        let _ = fs::remove_file(file_path);
        let mut curl = Command::new("curl.exe");
        curl.args([
            "--location",
            "--fail",
            "--silent",
            "--show-error",
            "--http1.1",
            "--connect-timeout",
            "20",
            "--max-time",
            "300",
            "--user-agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36",
            "--header",
            "Accept: */*",
        ]);
        #[cfg(target_os = "windows")]
        curl.arg("--ssl-no-revoke");
        if let Some(referer) = media_referer(url) {
            curl.args(["--referer", referer]);
        }
        curl.arg("--output").arg(file_path).arg(url);
        hide_console(&mut curl);

        let output = curl
            .output()
            .map_err(|_| format!("系统未找到 curl.exe，无法下载{error_label}"))?;
        let has_content = fs::metadata(file_path).map(|value| value.len() > 0).unwrap_or(false);
        if output.status.success() && has_content {
            return Ok(());
        }
        last_error = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if attempt < 2 {
            std::thread::sleep(Duration::from_millis(700 * (attempt + 1) as u64));
        }
    }

    let _ = fs::remove_file(file_path);
    Err(format!(
        "{error_label}下载失败：{}",
        friendly_download_error(&last_error)
    ))
}

fn download_live_gif(url: &str, poster_url: Option<&str>, file_path: &Path) -> Result<(), String> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_nanos())
        .unwrap_or_default();
    let temporary_path = std::env::temp_dir().join(format!(
        "clipfetch-live-{}-{stamp}.mp4",
        std::process::id()
    ));
    if let Err(error) = download_remote_file(url, &temporary_path, "动图片段") {
        let _ = fs::remove_file(&temporary_path);
        return Err(error);
    }

    let poster_path = poster_url.map(|poster| {
        std::env::temp_dir().join(format!(
            "clipfetch-live-{}-{stamp}-poster.{}",
            std::process::id(),
            image_extension(poster)
        ))
    });
    if let (Some(poster), Some(path)) = (poster_url, poster_path.as_ref()) {
        if download_remote_file(poster, path, "动图封面").is_err() {
            let _ = fs::remove_file(path);
        }
    }
    let has_poster = poster_path.as_ref().is_some_and(|path| path.exists());

    let mut ffmpeg = Command::new("ffmpeg");
    ffmpeg.args(["-y", "-hide_banner", "-loglevel", "error"]);
    if has_poster {
        ffmpeg.args(["-loop", "1", "-t", "0.08", "-i"]).arg(poster_path.as_ref().unwrap());
    }
    ffmpeg.args(["-i"]).arg(&temporary_path);
    if has_poster {
        ffmpeg.args([
            "-filter_complex",
            "[0:v]fps=15,scale=720:-2,trim=duration=0.08,setpts=PTS-STARTPTS[still];[1:v]fps=15,scale=720:-2,setpts=PTS-STARTPTS[motion];[still][motion]concat=n=2:v=1:a=0,fps=15,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=sierra2_4a[gifv]",
            "-map",
            "[gifv]",
        ]);
    } else {
        ffmpeg.args([
            "-vf",
            "fps=15,scale=w='min(720,iw)':h=-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=sierra2_4a",
        ]);
    }
    ffmpeg.args(["-an", "-loop", "0", "-f", "gif"]).arg(file_path);
    hide_console(&mut ffmpeg);
    let ffmpeg_output = ffmpeg
        .output()
        .map_err(|_| "未找到 ffmpeg，无法合成 GIF 动图，请先安装并加入 PATH".to_string());
    let _ = fs::remove_file(&temporary_path);
    if let Some(path) = poster_path {
        let _ = fs::remove_file(path);
    }
    let ffmpeg_output = ffmpeg_output?;
    if !ffmpeg_output.status.success() {
        let _ = fs::remove_file(file_path);
        return Err(format!(
            "GIF 动图合成失败：{}",
            String::from_utf8_lossy(&ffmpeg_output.stderr).trim()
        ));
    }
    Ok(())
}

fn available_file_path(directory: &Path, stem: &str, extension: &str) -> PathBuf {
    let initial = directory.join(format!("{stem}.{extension}"));
    if !initial.exists() {
        return initial;
    }
    for suffix in 2..10_000 {
        let candidate = directory.join(format!("{stem} ({suffix}).{extension}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    directory.join(format!("{stem} copy.{extension}"))
}

fn default_download_directory() -> PathBuf {
    dirs::video_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("ClipFetch")
}

fn resolve_download_directory(directory: Option<String>, fallback: PathBuf) -> Result<PathBuf, String> {
    let selected = directory
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .unwrap_or(fallback);
    if !selected.is_absolute() {
        return Err("下载目录必须使用完整路径".into());
    }
    fs::create_dir_all(&selected).map_err(|error| format!("创建下载目录失败：{error}"))?;
    Ok(selected)
}

fn quality_format(quality: Option<&str>) -> &'static str {
    match quality.unwrap_or("best") {
        "1080" => "bv*[height<=1080]+ba/b[height<=1080]/b",
        "720" => "bv*[height<=720]+ba/b[height<=720]/b",
        "480" => "bv*[height<=480]+ba/b[height<=480]/b",
        _ => "bv*+ba/b",
    }
}

#[tauri::command]
fn get_download_directory() -> Result<String, String> {
    let directory = resolve_download_directory(None, default_download_directory())?;
    Ok(directory.to_string_lossy().into_owned())
}

#[tauri::command]
async fn choose_download_directory(current: Option<String>) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let script = r#"
Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = '选择 ClipFetch 下载文件夹'
$dialog.ShowNewFolderButton = $true
if ($env:CLIPFETCH_CURRENT_DIRECTORY -and (Test-Path -LiteralPath $env:CLIPFETCH_CURRENT_DIRECTORY)) {
  $dialog.SelectedPath = $env:CLIPFETCH_CURRENT_DIRECTORY
}
if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::Write($dialog.SelectedPath)
}
"#;
        let mut command = Command::new("powershell.exe");
        command.args(["-NoProfile", "-STA", "-Command", script]);
        if let Some(path) = current.filter(|value| !value.trim().is_empty()) {
            command.env("CLIPFETCH_CURRENT_DIRECTORY", path);
        }
        hide_console(&mut command);
        let output = command.output().map_err(|error| format!("无法打开目录选择器：{error}"))?;
        if !output.status.success() {
            return Err("目录选择器启动失败".into());
        }
        let selected = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if selected.is_empty() { Ok(None) } else { Ok(Some(selected)) }
    })
    .await
    .map_err(|error| format!("目录选择任务失败：{error}"))?
}

#[tauri::command]
fn open_directory(path: Option<String>) -> Result<String, String> {
    let directory = resolve_download_directory(path, default_download_directory())?;
    shell_open_directory(&directory)?;
    Ok(directory.to_string_lossy().into_owned())
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let normalized = url.trim();
    if !(normalized.starts_with("https://") || normalized.starts_with("http://")) {
        return Err("更新地址必须是有效的 http(s) 地址".into());
    }
    shell_open_url(normalized)?;
    Ok(())
}

#[tauri::command]
async fn download_update(
    app: tauri::AppHandle,
    url: String,
    version: Option<String>,
) -> Result<String, String> {
    let normalized = url.trim();
    if !(normalized.starts_with("https://") || normalized.starts_with("http://")) {
        return Err("更新地址必须是有效的 http(s) 地址".into());
    }

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis())
        .unwrap_or_default();
    let version = version
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "latest".into());
    let version: String = version
        .chars()
        .filter(|character| character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_'))
        .take(32)
        .collect();
    let version = if version.is_empty() { "latest" } else { &version };
    let installer_path = std::env::temp_dir().join(format!(
        "ClipFetch-update-{version}-{stamp}.exe"
    ));

    emit_download_progress(&app, "starting", 0, 1, None, Some("更新安装包".into()));

    let mut command = Command::new("curl.exe");
    command.args([
        "--location",
        "--fail",
        "--silent",
        "--show-error",
        "--retry",
        "2",
        "--retry-delay",
        "1",
        "--connect-timeout",
        "15",
        "--user-agent",
        "ClipFetch Updater",
        "--output",
    ])
    .arg(&installer_path)
    .arg(normalized);
    hide_console(&mut command);

    emit_download_progress(&app, "downloading", 0, 1, None, Some("更新安装包".into()));
    let output = command
        .output()
        .map_err(|_| "系统未找到 curl.exe，无法下载更新安装包".to_string())?;
    if !output.status.success() {
        let _ = fs::remove_file(&installer_path);
        return Err(format!(
            "更新安装包下载失败：{}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }

    emit_download_progress(&app, "installing", 1, 1, Some(100.0), Some("更新安装包".into()));
    let mut installer = Command::new(&installer_path);
    #[cfg(target_os = "windows")]
    installer.arg("/CLOSEAPPLICATIONS");
    installer
        .spawn()
        .map_err(|error| format!("无法启动更新安装程序：{error}"))?;

    emit_download_progress(&app, "completed", 1, 1, Some(100.0), Some("更新安装包".into()));
    Ok(installer_path.to_string_lossy().into_owned())
}

#[tauri::command]
async fn parse_video(url: String) -> Result<VideoInfo, String> {
    validate_url(&url)?;
    let mut command = Command::new("yt-dlp");
    command.args(["--dump-single-json", "--no-playlist", "--skip-download", &url]);
    hide_console(&mut command);
    let output = command
        .output()
        .map_err(|_| "未找到 yt-dlp，请先安装并将它加入 PATH".to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let data: serde_json::Value = serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("解析返回数据失败：{error}"))?;
    Ok(VideoInfo {
        title: data["title"].as_str().unwrap_or("未命名视频").to_string(),
        platform: data["extractor_key"]
            .as_str()
            .or_else(|| data["extractor"].as_str())
            .unwrap_or("未知平台")
            .to_string(),
        duration: format_duration(data["duration"].as_f64().unwrap_or(0.0)),
        thumbnail: data["thumbnail"].as_str().map(ToString::to_string),
    })
}

#[tauri::command]
async fn download_video(
    app: tauri::AppHandle,
    url: String,
    title: Option<String>,
    directory: Option<String>,
    quality: Option<String>,
) -> Result<String, String> {
    validate_url(&url)?;
    let directory = resolve_download_directory(directory, default_download_directory())?;
    emit_download_progress(&app, "starting", 0, 1, None, Some("视频文件".into()));
    let template = title
        .filter(|value| !value.trim().is_empty())
        .map(|value| directory.join(format!("{} [%(id)s].%(ext)s", safe_file_name(&value))))
        .unwrap_or_else(|| directory.join("%(title).120B [%(id)s].%(ext)s"));
    let mut command = Command::new("yt-dlp");
    command
        .args(["--no-playlist", "--windows-filenames", "-f", quality_format(quality.as_deref()), "--merge-output-format", "mp4", "-o"])
        .arg(&template)
        .arg(&url);
    hide_console(&mut command);
    let output = command
        .output()
        .map_err(|_| "未找到 yt-dlp，请先安装并将它加入 PATH".to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    emit_download_progress(&app, "completed", 1, 1, Some(100.0), Some("视频文件".into()));
    Ok(directory.to_string_lossy().into_owned())
}

#[tauri::command]
async fn download_record_video(
    app: tauri::AppHandle,
    url: String,
    title: String,
    directory: Option<String>,
) -> Result<String, String> {
    validate_url(&url)?;
    let directory = resolve_download_directory(directory, default_download_directory())?;
    emit_download_progress(&app, "starting", 0, 1, None, Some("视频文件".into()));
    let extension = if url.split('?').next().unwrap_or_default().to_ascii_lowercase().ends_with(".mov") {
        "mov"
    } else {
        "mp4"
    };
    let file_path = available_file_path(&directory, &safe_file_name(&title), extension);
    download_remote_file(&url, &file_path, "视频")?;
    emit_download_progress(&app, "completed", 1, 1, Some(100.0), Some("视频文件".into()));
    Ok(directory.to_string_lossy().into_owned())
}

#[tauri::command]
async fn download_files(
    app: tauri::AppHandle,
    files: Vec<DownloadFile>,
    title: String,
    directory: Option<String>,
) -> Result<String, String> {
    if files.is_empty() {
        return Err("没有可下载的媒体文件".into());
    }
    if files.len() > 100 {
        return Err("单次最多下载 100 个媒体文件".into());
    }
    for file in &files {
        validate_url(&file.url)?;
    }

    let root_directory = resolve_download_directory(
        directory,
        dirs::picture_dir().unwrap_or_else(std::env::temp_dir).join("ClipFetch"),
    )?;
    let directory = root_directory.join(safe_file_name(&title));
    fs::create_dir_all(&directory).map_err(|error| format!("创建图片目录失败：{error}"))?;
    emit_download_progress(&app, "starting", 0, files.len(), None, None);

    for (index, file) in files.iter().enumerate() {
        let animated = file.kind.as_deref() == Some("gif");
        let extension = if animated { "gif" } else { image_extension(&file.url) };
        let default_label = format!("{:02}", index + 1);
        let label = file.label.as_deref().unwrap_or(&default_label);
        let file_path = available_file_path(&directory, &safe_file_name(label), extension);
        if animated {
            download_live_gif(&file.url, file.poster.as_deref(), &file_path).map_err(|error| {
                format!("第 {} 个动图保存失败：{error}", index + 1)
            })?;
        } else {
            let error_label = format!("第 {} 个媒体文件", index + 1);
            download_remote_file(&file.url, &file_path, &error_label)?;
        }
        emit_download_progress(
            &app,
            "downloading",
            index + 1,
            files.len(),
            Some(100.0),
            Some(label.to_string()),
        );
    }

    emit_download_progress(&app, "completed", files.len(), files.len(), Some(100.0), None);
    Ok(directory.to_string_lossy().into_owned())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            request_parse_api,
            parse_video,
            download_video,
            download_record_video,
            download_files,
            get_download_directory,
            choose_download_directory,
            open_directory,
            open_url,
            download_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ClipFetch");
}
