use std::{fs, path::Path};

use crate::{PipelineError, Result, TranscriptSegment};

pub fn parse_srt_file(path: &Path) -> Result<Vec<TranscriptSegment>> {
    parse_srt(&fs::read_to_string(path)?)
}

fn parse_srt(content: &str) -> Result<Vec<TranscriptSegment>> {
    let normalized = content.replace("\r\n", "\n");
    let mut segments = Vec::new();

    for block in normalized.split("\n\n") {
        let lines = block
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>();

        if lines.len() < 3 || !lines[1].contains("-->") {
            continue;
        }

        let (start_raw, end_raw) = lines[1]
            .split_once("-->")
            .ok_or_else(|| PipelineError::InvalidSrtTimestamp(lines[1].to_owned()))?;

        segments.push(TranscriptSegment {
            start_ms: parse_srt_timestamp(start_raw.trim())?,
            end_ms: parse_srt_timestamp(end_raw.trim())?,
            text: lines[2..].join(" ").trim().to_owned(),
            speaker: None,
        });
    }

    Ok(segments)
}

fn parse_srt_timestamp(value: &str) -> Result<u64> {
    let err = || PipelineError::InvalidSrtTimestamp(value.to_owned());
    let mut parts = value.split(':');
    let hours = parts
        .next()
        .and_then(|p| p.parse::<u64>().ok())
        .ok_or_else(err)?;
    let minutes = parts
        .next()
        .and_then(|p| p.parse::<u64>().ok())
        .ok_or_else(err)?;
    let rest = parts.next().ok_or_else(err)?;
    if parts.next().is_some() {
        return Err(err());
    }
    let (seconds, millis) = rest.split_once(',').ok_or_else(err)?;
    Ok(hours * 3_600_000
        + minutes * 60_000
        + seconds.parse::<u64>().map_err(|_| err())? * 1_000
        + millis.parse::<u64>().map_err(|_| err())?)
}

#[cfg(test)]
mod tests {
    use super::parse_srt;

    #[test]
    fn parses_multiline_srt_segments() {
        let segments = parse_srt(
            "1\n00:00:01,500 --> 00:00:03,000\nHello\nworld.\n\n\
             2\n00:00:04,000 --> 00:00:05,250\nNext line.\n",
        )
        .unwrap();

        assert_eq!(segments.len(), 2);
        assert_eq!(segments[0].start_ms, 1_500);
        assert_eq!(segments[0].end_ms, 3_000);
        assert_eq!(segments[0].text, "Hello world.");
    }
}
