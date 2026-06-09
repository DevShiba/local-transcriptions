use chrono::{SecondsFormat, Utc};

pub fn utc_now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Secs, true)
}

pub fn job_timestamp() -> String {
    Utc::now().format("%Y%m%dT%H%M%SZ").to_string()
}

pub fn format_time(milliseconds: u64) -> String {
    let mut total_ms = milliseconds;
    let hours = total_ms / 3_600_000;
    total_ms %= 3_600_000;
    let minutes = total_ms / 60_000;
    total_ms %= 60_000;
    let seconds = total_ms / 1_000;
    let millis = total_ms % 1_000;

    format!("{hours:02}:{minutes:02}:{seconds:02}.{millis:03}")
}

#[cfg(test)]
mod tests {
    use super::format_time;

    #[test]
    fn formats_milliseconds() {
        assert_eq!(format_time(3_723_045), "01:02:03.045");
    }
}
