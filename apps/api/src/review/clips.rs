//! The clip files of the audio sets, in the folder that `OT_AUDIO_DIR` names:
//! the host mirror of ADR-0017 section 6, mounted read-only
//! (ADR-0019 section 3; `docs/specs/review-portal.md` section 13.7).

use std::fs::File;
use std::io::Read;
use std::path::Path;

use sha2::{Digest, Sha256};

/// The largest rendition (ADR-0009 section 7.4, step 1), as the content tools
/// have it.
pub const MAX_CLIP_BYTES: u64 = 2_000_000;

/// Why a clip cannot play. No text names the SHA-256.
#[derive(Debug, thiserror::Error)]
pub enum ClipError {
    #[error("the file is not in the folder")]
    Missing,
    #[error("it is not a regular file")]
    NotAFile,
    #[error("the file is larger than the limit of a rendition")]
    TooLarge,
    #[error("the file does not have the SHA-256 of its batch row")]
    WrongHash,
    #[error("the file cannot be read: {0}")]
    Io(std::io::ErrorKind),
}

impl From<std::io::Error> for ClipError {
    fn from(error: std::io::Error) -> Self {
        match error.kind() {
            std::io::ErrorKind::NotFound => Self::Missing,
            kind => Self::Io(kind),
        }
    }
}

/// Read the whole clip and check its SHA-256. The caller gives the values that
/// the database holds, which its constraints keep to 64 hexadecimal digits and
/// a fixed extension. So no request value goes into the path.
///
/// This blocks. In a handler, call it on a blocking thread.
pub fn read(dir: &Path, sha256: &str, extension: &str) -> Result<Vec<u8>, ClipError> {
    let path = dir.join(format!("{sha256}.{extension}"));
    // Before the open: a pipe would block it.
    if !std::fs::metadata(&path)?.is_file() {
        return Err(ClipError::NotAFile);
    }
    let mut bytes = Vec::new();
    // One byte more than the limit, so a longer file shows.
    File::open(&path)?
        .take(MAX_CLIP_BYTES + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() as u64 > MAX_CLIP_BYTES {
        return Err(ClipError::TooLarge);
    }
    if data_encoding::HEXLOWER.encode(&Sha256::digest(&bytes)) != sha256 {
        return Err(ClipError::WrongHash);
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clip_is_read_only_with_its_size_and_hash() {
        let dir = std::env::temp_dir().join(format!("ot-clips-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let hash = |bytes: &[u8]| data_encoding::HEXLOWER.encode(&Sha256::digest(bytes));
        let put = |name: &str, bytes: &[u8]| {
            std::fs::write(dir.join(format!("{name}.webm")), bytes).unwrap();
        };

        let good = b"a clip".to_vec();
        put(&hash(&good), &good);
        assert_eq!(read(&dir, &hash(&good), "webm").unwrap(), good);

        let at_limit = vec![1; usize::try_from(MAX_CLIP_BYTES).unwrap()];
        put(&hash(&at_limit), &at_limit);
        assert_eq!(read(&dir, &hash(&at_limit), "webm").unwrap(), at_limit);

        let over = vec![2; usize::try_from(MAX_CLIP_BYTES).unwrap() + 1];
        put(&hash(&over), &over);
        assert!(matches!(
            read(&dir, &hash(&over), "webm"),
            Err(ClipError::TooLarge)
        ));

        let other = hash(b"other bytes");
        put(&other, b"changed");
        assert!(matches!(
            read(&dir, &other, "webm"),
            Err(ClipError::WrongHash)
        ));
        assert!(matches!(
            read(&dir, &hash(b"absent"), "webm"),
            Err(ClipError::Missing)
        ));
        let folder = hash(b"folder");
        std::fs::create_dir_all(dir.join(format!("{folder}.webm"))).unwrap();
        assert!(matches!(
            read(&dir, &folder, "webm"),
            Err(ClipError::NotAFile)
        ));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
