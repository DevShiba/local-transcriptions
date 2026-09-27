//! The Hugging Face token lives in the OS credential store (Windows Credential Manager, the
//! macOS Keychain, the Secret Service on Linux), never in app files, the settings store or the
//! webview. The frontend can save or remove it but never read it back.

use keyring::{Entry, Error};
use transcription_core::SecretString;

const SERVICE: &str = "com.miguel.transcription-desktop";
const HF_TOKEN_ACCOUNT: &str = "huggingface-token";
const MAX_TOKEN_LEN: usize = 512;

pub const STORE_NAME: &str = if cfg!(windows) {
    "Windows Credential Manager"
} else if cfg!(target_os = "macos") {
    "the macOS Keychain"
} else {
    "the Secret Service keyring"
};

// Error messages are fixed text on purpose: nothing derived from the token may reach the UI.
fn hf_token_entry() -> Result<Entry, String> {
    Entry::new(SERVICE, HF_TOKEN_ACCOUNT).map_err(|error| match error {
        Error::NoDefaultStore => "No OS credential store is available on this system".to_owned(),
        _ => format!("Could not open {STORE_NAME}"),
    })
}

pub fn read_hf_token() -> Result<Option<SecretString>, String> {
    match hf_token_entry()?.get_password() {
        Ok(token) => Ok(Some(SecretString::new(token))),
        Err(Error::NoEntry) => Ok(None),
        Err(_) => Err(format!("Could not read the token from {STORE_NAME}")),
    }
}

pub fn store_hf_token(token: &str) -> Result<(), String> {
    let token = validate_hf_token(token)?;
    hf_token_entry()?
        .set_password(token)
        .map_err(|_| format!("Could not save the token to {STORE_NAME}"))
}

pub fn delete_hf_token() -> Result<(), String> {
    match hf_token_entry()?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(_) => Err(format!("Could not remove the token from {STORE_NAME}")),
    }
}

/// Hugging Face user access tokens are `hf_` followed by letters and digits.
fn validate_hf_token(token: &str) -> Result<&str, String> {
    let token = token.trim();
    let well_formed = token.len() <= MAX_TOKEN_LEN
        && token.strip_prefix("hf_").is_some_and(|rest| {
            !rest.is_empty() && rest.chars().all(|c| c.is_ascii_alphanumeric())
        });
    if well_formed {
        Ok(token)
    } else {
        Err("That does not look like a Hugging Face token (it starts with hf_)".to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::validate_hf_token;

    #[test]
    fn accepts_a_token_and_trims_pasted_whitespace() {
        assert_eq!(
            validate_hf_token("  hf_AbCdEf0123456789\n").unwrap(),
            "hf_AbCdEf0123456789"
        );
    }

    #[test]
    fn rejects_anything_that_is_not_a_hugging_face_token() {
        for input in [
            "",
            "hf_",
            "sk-abcdef",
            "hf_abc def",
            "hf_abc\"; rm -rf",
            &format!("hf_{}", "a".repeat(600)),
        ] {
            let error = validate_hf_token(input).unwrap_err();
            assert!(!error.contains("abc"), "error must not echo the input");
        }
    }
}
