use std::collections::HashSet;
use std::fmt;
use std::io::{self, Read, Write};
use std::process::ExitCode;
use std::thread;
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;
use serde::Deserialize;
use serde::de::{DeserializeSeed, Error as _, SeqAccess, Visitor};
use wl_clipboard_rs::copy::{self, ClipboardType, MimeSource, MimeType, Options, Seat, Source};
use wl_clipboard_rs::paste;
use wl_clipboard_rs::watch::{ClipboardEvent, ClipboardType as WatchedClipboard, Watcher};

const MAX_DECODED_BYTES: usize = 256 * 1024 * 1024;
const MAX_FORMATS: usize = 32;
const MAX_MIME_BYTES: usize = 256;
const MAX_REQUEST_BYTES: u64 = (MAX_DECODED_BYTES.div_ceil(3) * 4 + MAX_FORMATS * 1024) as u64;

#[derive(Clone, Copy)]
struct Limits {
    formats: usize,
    decoded_bytes: usize,
    mime_bytes: usize,
}

const LIMITS: Limits = Limits {
    formats: MAX_FORMATS,
    decoded_bytes: MAX_DECODED_BYTES,
    mime_bytes: MAX_MIME_BYTES,
};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct InputFormat {
    #[serde(rename = "type")]
    mime_type: String,
    data: String,
}

struct SourcesSeed(Limits);

impl<'de> DeserializeSeed<'de> for SourcesSeed {
    type Value = Vec<MimeSource>;

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        deserializer.deserialize_seq(self)
    }
}

impl<'de> Visitor<'de> for SourcesSeed {
    type Value = Vec<MimeSource>;

    fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
        formatter.write_str("a nonempty array of clipboard formats")
    }

    fn visit_seq<A>(self, mut sequence: A) -> Result<Self::Value, A::Error>
    where
        A: SeqAccess<'de>,
    {
        let mut sources = Vec::new();
        let mut mime_types = HashSet::new();
        let mut decoded_bytes = 0usize;

        while let Some(format) = sequence.next_element::<InputFormat>()? {
            if sources.len() >= self.0.formats {
                return Err(A::Error::custom("too many clipboard formats"));
            }
            if format.mime_type.len() > self.0.mime_bytes {
                return Err(A::Error::custom("clipboard MIME type is too long"));
            }
            let mime_type = format
                .mime_type
                .parse::<mime::Mime>()
                .map_err(|_| A::Error::custom("invalid clipboard MIME type"))?;
            if mime_type.type_() == mime::STAR || mime_type.subtype() == mime::STAR {
                return Err(A::Error::custom("clipboard MIME type cannot be a wildcard"));
            }
            if !mime_types.insert(mime_type) {
                return Err(A::Error::custom("duplicate clipboard MIME type"));
            }

            let remaining = self.0.decoded_bytes - decoded_bytes;
            // Reject an oversized field before allocating its decoded buffer.
            if format.data.len() > remaining.div_ceil(3) * 4 {
                return Err(A::Error::custom("clipboard data exceeds the size limit"));
            }
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(format.data)
                .map_err(|_| A::Error::custom("invalid clipboard base64 data"))?;
            if bytes.len() > remaining {
                return Err(A::Error::custom("clipboard data exceeds the size limit"));
            }
            decoded_bytes += bytes.len();
            sources.push(MimeSource {
                source: Source::Bytes(bytes.into_boxed_slice()),
                mime_type: MimeType::Specific(format.mime_type),
            });
        }

        if sources.is_empty() {
            return Err(A::Error::custom("clipboard formats cannot be empty"));
        }
        Ok(sources)
    }
}

fn read_sources(
    reader: impl Read,
    limits: Limits,
    request_limit: u64,
) -> Result<Vec<MimeSource>, String> {
    let mut reader = reader.take(request_limit + 1);
    let mut deserializer = serde_json::Deserializer::from_reader(&mut reader);
    let sources = SourcesSeed(limits)
        .deserialize(&mut deserializer)
        .map_err(|_| "invalid clipboard request".to_owned())?;
    deserializer
        .end()
        .map_err(|_| "invalid clipboard request".to_owned())?;
    if reader.limit() == 0 {
        return Err("clipboard request exceeds the size limit".to_owned());
    }
    Ok(sources)
}

fn acknowledge() -> Result<(), String> {
    let mut stdout = io::stdout().lock();
    writeln!(stdout, "ready")
        .and_then(|()| stdout.flush())
        .map_err(|_| "could not acknowledge clipboard publication".to_owned())
}

fn publish(mut sources: Vec<MimeSource>) -> Result<(), String> {
    let marker = format!(
        "application/x-vesktop-clipboard-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| "could not identify clipboard publication".to_owned())?
            .as_nanos(),
    );
    sources.push(MimeSource {
        source: Source::Bytes(Box::default()),
        mime_type: MimeType::Specific(marker.clone()),
    });

    // Preparation queues set_selection without flushing it. Observe the compositor
    // on a second connection so readiness means this particular copy was published.
    let mut watcher = Watcher::new(WatchedClipboard::Regular, paste::Seat::Unspecified)
        .map_err(|_| "could not observe the Wayland clipboard".to_owned())?;
    let cancel = watcher.cancel_handle();
    let owner = thread::spawn(move || {
        let mut options = Options::new();
        options
            .foreground(true)
            .omit_additional_text_mime_types(true);
        let result = options
            .prepare_copy_multi(sources)
            .and_then(|prepared| prepared.serve());
        // Successful cancellation can race the observer reading our already queued
        // publication event (for example, a clipboard manager takes ownership).
        // Preserve that event; only preparation/serving failures abort observation.
        if result.is_err() {
            cancel.cancel();
        }
        result.map_err(|_| "could not serve the Wayland clipboard".to_owned())
    });

    let mut published = false;
    while let Some(event) = watcher
        .next_event()
        .map_err(|_| "could not observe clipboard publication".to_owned())?
    {
        if matches!(event, ClipboardEvent::Changed { mime_types, .. } if mime_types.contains(&marker))
        {
            published = true;
            break;
        }
    }
    drop(watcher);
    if published {
        acknowledge()?;
    }
    let result = owner
        .join()
        .map_err(|_| "clipboard owner stopped unexpectedly".to_owned())?;
    result?;
    if !published {
        return Err("clipboard copy ended before publication was confirmed".to_owned());
    }
    Ok(())
}

fn run() -> Result<(), String> {
    let mut args = std::env::args_os().skip(1);
    if let Some(arg) = args.next() {
        if arg == "--clear" && args.next().is_none() {
            copy::clear(ClipboardType::Regular, Seat::All)
                .map_err(|_| "could not clear the Wayland clipboard".to_owned())?;
            return acknowledge();
        }
        return Err("this helper accepts only --clear or formats on standard input".to_owned());
    }
    publish(read_sources(io::stdin().lock(), LIMITS, MAX_REQUEST_BYTES)?)
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("vesktop-wayland-clipboard-owner: {error}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SMALL: Limits = Limits {
        formats: 2,
        decoded_bytes: 6,
        mime_bytes: 32,
    };

    fn parse(input: &str) -> Result<Vec<MimeSource>, String> {
        read_sources(input.as_bytes(), SMALL, 1024)
    }

    #[test]
    fn accepts_multiple_formats_and_binary_data() {
        let sources = parse(
            r#"[{"type":"text/plain;charset=utf-8","data":"aGk="},{"type":"image/png","data":"AP8="}]"#,
        )
        .unwrap();
        assert_eq!(sources.len(), 2);
        match &sources[1].source {
            Source::Bytes(bytes) => assert_eq!(&**bytes, &[0, 255]),
            _ => panic!("expected bytes"),
        }
    }

    #[test]
    fn accepts_empty_data_and_exact_size_limit() {
        assert!(parse(r#"[{"type":"text/plain","data":""}]"#).is_ok());
        assert!(parse(r#"[{"type":"text/plain","data":"YWJjZGVm"}]"#).is_ok());
    }

    #[test]
    fn rejects_malformed_and_unexpected_json() {
        for input in [
            "",
            "null",
            "{}",
            "[]",
            r#"[{"type":"text/plain"}]"#,
            r#"[{"type":"text/plain","data":"","extra":true}]"#,
            r#"[{"type":"text/plain","data":""}] {}"#,
        ] {
            assert!(parse(input).is_err(), "accepted malformed JSON");
        }
    }

    #[test]
    fn rejects_invalid_base64_mime_and_duplicate_types() {
        for input in [
            r#"[{"type":"text/plain","data":"%"}]"#,
            r#"[{"type":"invalid","data":""}]"#,
            r#"[{"type":"text/plain\n","data":""}]"#,
            r#"[{"type":"text/*","data":""}]"#,
            r#"[{"type":"text/plain","data":""},{"type":"TEXT/PLAIN","data":""}]"#,
        ] {
            assert!(parse(input).is_err(), "accepted invalid clipboard format");
        }
    }

    #[test]
    fn rejects_individual_and_combined_decoded_size_overflow() {
        assert!(parse(r#"[{"type":"text/plain","data":"YWJjZGVmZw=="}]"#).is_err());
        assert!(
            parse(
                r#"[{"type":"text/plain","data":"YWJjZA=="},{"type":"text/html","data":"ZWZn"}]"#,
            )
            .is_err()
        );
    }

    #[test]
    fn rejects_too_many_formats_and_oversized_requests() {
        assert!(
            parse(
                r#"[{"type":"a/b","data":""},{"type":"a/c","data":""},{"type":"a/d","data":""}]"#,
            )
            .is_err()
        );
        assert!(
            read_sources(r#"[{"type":"a/b","data":""}]      "#.as_bytes(), SMALL, 25,).is_err()
        );
    }
}
