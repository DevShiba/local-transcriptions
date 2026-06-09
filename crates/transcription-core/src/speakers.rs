use std::{collections::HashMap, fs, path::Path};

use crate::{Result, TranscriptSegment, time::format_time};

const MIN_SPEAKER_SEGMENT_SECONDS: f64 = 0.50;
const MAX_SAME_SPEAKER_GAP_SECONDS: f64 = 0.35;
const MAX_BRIEF_INTERRUPTION_SECONDS: f64 = 0.80;
const MAX_INTERRUPTION_NEIGHBOR_GAP_SECONDS: f64 = 0.60;
const AMBIGUOUS_SWITCH_MARGIN_SECONDS: f64 = 0.25;
const MAX_BRIEF_TRANSCRIPT_SWITCH_MS: u64 = 1_200;

#[derive(Debug, Clone, PartialEq)]
struct SpeakerSegment {
    start_seconds: f64,
    end_seconds: f64,
    speaker: String,
}

pub fn apply_speakers(
    transcript_segments: &mut [TranscriptSegment],
    speakers_path: &Path,
) -> Result<()> {
    let speaker_segments =
        smooth_speaker_segments(parse_speakers(speakers_path, MIN_SPEAKER_SEGMENT_SECONDS)?);
    assign_speakers(transcript_segments, &speaker_segments);
    smooth_transcript_speakers(transcript_segments);
    Ok(())
}

pub fn write_speaker_transcript(path: &Path, segments: &[TranscriptSegment]) -> Result<()> {
    let mut output = String::new();
    for segment in merge_consecutive_segments(segments, 1_250) {
        let speaker = segment.speaker.as_deref().unwrap_or("UNKNOWN");
        output.push_str(&format!(
            "{} [{} -> {}]: {}\n\n",
            speaker,
            format_time(segment.start_ms),
            format_time(segment.end_ms),
            segment.text
        ));
    }

    fs::write(path, output)?;
    Ok(())
}

fn parse_speakers(path: &Path, min_duration_seconds: f64) -> Result<Vec<SpeakerSegment>> {
    let mut speakers = Vec::new();
    for line in fs::read_to_string(path)?.lines() {
        let parts = line.split_whitespace().collect::<Vec<_>>();
        if parts.len() != 3 {
            continue;
        }

        let Ok(start_seconds) = parts[0].parse::<f64>() else {
            continue;
        };
        let Ok(end_seconds) = parts[1].parse::<f64>() else {
            continue;
        };

        if end_seconds <= start_seconds || (end_seconds - start_seconds) < min_duration_seconds {
            continue;
        }

        speakers.push(SpeakerSegment {
            start_seconds,
            end_seconds,
            speaker: parts[2].to_owned(),
        });
    }

    Ok(speakers)
}

fn smooth_speaker_segments(mut segments: Vec<SpeakerSegment>) -> Vec<SpeakerSegment> {
    segments.sort_by(|left, right| {
        left.start_seconds
            .total_cmp(&right.start_seconds)
            .then_with(|| left.end_seconds.total_cmp(&right.end_seconds))
    });

    let segments = merge_same_speaker_segments(segments, MAX_SAME_SPEAKER_GAP_SECONDS);
    let segments = suppress_brief_interruptions(segments);
    merge_same_speaker_segments(segments, MAX_SAME_SPEAKER_GAP_SECONDS)
}

fn merge_same_speaker_segments(
    segments: Vec<SpeakerSegment>,
    max_gap_seconds: f64,
) -> Vec<SpeakerSegment> {
    let mut merged = Vec::<SpeakerSegment>::new();

    for segment in segments {
        let Some(current) = merged.last_mut() else {
            merged.push(segment);
            continue;
        };

        let gap_seconds = segment.start_seconds - current.end_seconds;
        if current.speaker == segment.speaker && gap_seconds <= max_gap_seconds {
            current.end_seconds = current.end_seconds.max(segment.end_seconds);
        } else {
            merged.push(segment);
        }
    }

    merged
}

fn suppress_brief_interruptions(segments: Vec<SpeakerSegment>) -> Vec<SpeakerSegment> {
    let mut smoothed = Vec::new();
    let mut index = 0;

    while index < segments.len() {
        if let Some(merged) = merge_brief_interruption_at(&segments, index) {
            smoothed.push(merged);
            index += 3;
        } else {
            smoothed.push(segments[index].clone());
            index += 1;
        }
    }

    smoothed
}

fn merge_brief_interruption_at(
    segments: &[SpeakerSegment],
    index: usize,
) -> Option<SpeakerSegment> {
    let previous = segments.get(index)?;
    let interruption = segments.get(index + 1)?;
    let next = segments.get(index + 2)?;

    if previous.speaker != next.speaker || previous.speaker == interruption.speaker {
        return None;
    }

    let interruption_duration = interruption.end_seconds - interruption.start_seconds;
    let left_gap = interruption.start_seconds - previous.end_seconds;
    let right_gap = next.start_seconds - interruption.end_seconds;

    if interruption_duration > MAX_BRIEF_INTERRUPTION_SECONDS
        || left_gap > MAX_INTERRUPTION_NEIGHBOR_GAP_SECONDS
        || right_gap > MAX_INTERRUPTION_NEIGHBOR_GAP_SECONDS
    {
        return None;
    }

    Some(SpeakerSegment {
        start_seconds: previous.start_seconds,
        end_seconds: previous
            .end_seconds
            .max(interruption.end_seconds)
            .max(next.end_seconds),
        speaker: previous.speaker.clone(),
    })
}

fn assign_speakers(
    transcript_segments: &mut [TranscriptSegment],
    speaker_segments: &[SpeakerSegment],
) {
    let mut previous_speaker = None;

    for segment in transcript_segments {
        let mut scores: HashMap<&str, f64> = HashMap::new();
        for speaker in speaker_segments {
            let score = overlap_seconds(segment.start_ms, segment.end_ms, speaker);
            if score > 0.0 {
                *scores.entry(&speaker.speaker).or_default() += score;
            }
        }

        let speaker = select_speaker(&scores, previous_speaker.as_deref());

        previous_speaker = Some(speaker.clone());
        segment.speaker = Some(speaker);
    }
}

fn select_speaker(scores: &HashMap<&str, f64>, previous_speaker: Option<&str>) -> String {
    let Some((best_speaker, best_score)) = scores
        .iter()
        .max_by(|left, right| left.1.total_cmp(right.1))
    else {
        return previous_speaker.unwrap_or("UNKNOWN").to_owned();
    };

    if let Some(previous_speaker) = previous_speaker {
        if *best_speaker != previous_speaker {
            let previous_score = scores.get(previous_speaker).copied().unwrap_or_default();
            if *best_score - previous_score < AMBIGUOUS_SWITCH_MARGIN_SECONDS {
                return previous_speaker.to_owned();
            }
        }
    }

    (*best_speaker).to_owned()
}

fn smooth_transcript_speakers(segments: &mut [TranscriptSegment]) {
    let mut index = 0;

    while index < segments.len() {
        let Some(current_speaker) = segments[index].speaker.clone() else {
            index += 1;
            continue;
        };

        let run_start = index;
        let mut run_end = index + 1;
        while run_end < segments.len()
            && segments[run_end].speaker.as_ref() == Some(&current_speaker)
        {
            run_end += 1;
        }

        if run_start > 0 && run_end < segments.len() {
            let previous_speaker = segments[run_start - 1].speaker.clone();
            let next_speaker = segments[run_end].speaker.clone();
            let run_duration_ms = segments[run_end - 1]
                .end_ms
                .saturating_sub(segments[run_start].start_ms);

            if previous_speaker.is_some()
                && previous_speaker == next_speaker
                && previous_speaker.as_ref() != Some(&current_speaker)
                && run_duration_ms <= MAX_BRIEF_TRANSCRIPT_SWITCH_MS
            {
                for segment in &mut segments[run_start..run_end] {
                    segment.speaker = previous_speaker.clone();
                }
            }
        }

        index = run_end;
    }
}

fn overlap_seconds(start_ms: u64, end_ms: u64, speaker: &SpeakerSegment) -> f64 {
    let start = start_ms as f64 / 1_000.0;
    let end = end_ms as f64 / 1_000.0;
    0.0_f64.max(end.min(speaker.end_seconds) - start.max(speaker.start_seconds))
}

fn merge_consecutive_segments(
    segments: &[TranscriptSegment],
    max_gap_ms: u64,
) -> Vec<TranscriptSegment> {
    let Some(first) = segments.first() else {
        return Vec::new();
    };

    let mut merged = Vec::new();
    let mut current = first.clone();

    for segment in &segments[1..] {
        let same_speaker = segment.speaker == current.speaker;
        let close_enough = segment.start_ms.saturating_sub(current.end_ms) <= max_gap_ms;

        if same_speaker && close_enough {
            current.end_ms = segment.end_ms;
            current.text = format!("{} {}", current.text, segment.text);
        } else {
            merged.push(current);
            current = segment.clone();
        }
    }

    merged.push(current);
    merged
}

#[cfg(test)]
mod tests {
    use super::{
        SpeakerSegment, assign_speakers, smooth_speaker_segments, smooth_transcript_speakers,
    };
    use crate::TranscriptSegment;

    #[test]
    fn assigns_speaker_by_largest_overlap() {
        let mut transcript = vec![TranscriptSegment {
            start_ms: 1_000,
            end_ms: 4_000,
            text: "hello".to_owned(),
            speaker: None,
        }];
        let speakers = vec![
            SpeakerSegment {
                start_seconds: 0.0,
                end_seconds: 2.0,
                speaker: "SPEAKER_00".to_owned(),
            },
            SpeakerSegment {
                start_seconds: 2.0,
                end_seconds: 5.0,
                speaker: "SPEAKER_01".to_owned(),
            },
        ];

        assign_speakers(&mut transcript, &speakers);

        assert_eq!(transcript[0].speaker.as_deref(), Some("SPEAKER_01"));
    }

    #[test]
    fn suppresses_brief_speaker_interruptions_between_same_speaker() {
        let speakers = smooth_speaker_segments(vec![
            speaker_segment(0.0, 4.0, "SPEAKER_00"),
            speaker_segment(4.1, 4.6, "SPEAKER_01"),
            speaker_segment(4.7, 8.0, "SPEAKER_00"),
        ]);

        assert_eq!(speakers, vec![speaker_segment(0.0, 8.0, "SPEAKER_00")]);
    }

    #[test]
    fn keeps_real_speaker_turn_changes() {
        let speakers = smooth_speaker_segments(vec![
            speaker_segment(0.0, 4.0, "SPEAKER_00"),
            speaker_segment(4.1, 6.2, "SPEAKER_01"),
            speaker_segment(6.3, 8.0, "SPEAKER_00"),
        ]);

        assert_eq!(
            speakers,
            vec![
                speaker_segment(0.0, 4.0, "SPEAKER_00"),
                speaker_segment(4.1, 6.2, "SPEAKER_01"),
                speaker_segment(6.3, 8.0, "SPEAKER_00"),
            ]
        );
    }

    #[test]
    fn smooths_short_transcript_label_runs() {
        let mut transcript = vec![
            transcript_segment(0, 2_000, "SPEAKER_00"),
            transcript_segment(2_050, 3_000, "SPEAKER_01"),
            transcript_segment(3_050, 5_000, "SPEAKER_00"),
        ];

        smooth_transcript_speakers(&mut transcript);

        assert_eq!(transcript[1].speaker.as_deref(), Some("SPEAKER_00"));
    }

    #[test]
    fn keeps_long_transcript_label_runs() {
        let mut transcript = vec![
            transcript_segment(0, 2_000, "SPEAKER_00"),
            transcript_segment(2_050, 4_500, "SPEAKER_01"),
            transcript_segment(4_550, 6_000, "SPEAKER_00"),
        ];

        smooth_transcript_speakers(&mut transcript);

        assert_eq!(transcript[1].speaker.as_deref(), Some("SPEAKER_01"));
    }

    fn speaker_segment(start_seconds: f64, end_seconds: f64, speaker: &str) -> SpeakerSegment {
        SpeakerSegment {
            start_seconds,
            end_seconds,
            speaker: speaker.to_owned(),
        }
    }

    fn transcript_segment(start_ms: u64, end_ms: u64, speaker: &str) -> TranscriptSegment {
        TranscriptSegment {
            start_ms,
            end_ms,
            text: "text".to_owned(),
            speaker: Some(speaker.to_owned()),
        }
    }
}
