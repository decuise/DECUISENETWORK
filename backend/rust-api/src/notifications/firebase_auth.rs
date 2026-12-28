use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rsa::pkcs1v15::SigningKey;
use rsa::pkcs8::DecodePrivateKey;
use rsa::signature::{SignatureEncoding, Signer};
use rsa::RsaPrivateKey;
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use worker::*;

pub const FCM_MESSAGING_SCOPE: &str = "https://www.googleapis.com/auth/firebase.messaging";
pub const DEFAULT_TOKEN_URI: &str = "https://oauth2.googleapis.com/token";
const TOKEN_CACHE_URL: &str = "https://decuise-internal.cache/fcm-oauth-token";

#[derive(Debug, Clone, Deserialize)]
pub struct ServiceAccountCredentials {
    pub project_id: String,
    pub client_email: String,
    pub private_key: String,
    #[serde(default = "default_token_uri")]
    pub token_uri: String,
}

fn default_token_uri() -> String {
    DEFAULT_TOKEN_URI.to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CachedAccessToken {
    pub access_token: String,
    pub expires_at_epoch_secs: i64,
}

#[derive(Debug, Deserialize)]
struct GoogleTokenResponse {
    access_token: String,
    expires_in: i64,
}

impl ServiceAccountCredentials {
    pub fn parse_and_validate(raw_json: &str) -> std::result::Result<Self, String> {
        let creds: Self = serde_json::from_str(raw_json)
            .map_err(|_| "Invalid FIREBASE_SERVICE_ACCOUNT_JSON format".to_string())?;
        if creds.project_id.trim().is_empty() {
            return Err("Service account missing project_id".to_string());
        }
        if creds.client_email.trim().is_empty() || !creds.client_email.contains('@') {
            return Err("Service account missing valid client_email".to_string());
        }
        if !creds.private_key.contains("BEGIN PRIVATE KEY") {
            return Err("Service account private_key must be PKCS#8 PEM".to_string());
        }
        Ok(creds)
    }

    /// Builds and RS256-signs a Google OAuth 2.0 JWT assertion purely in Rust/WASM.
    pub fn sign_jwt_assertion(&self, now_epoch_secs: i64) -> std::result::Result<String, String> {
        let normalized_pem = self.private_key.replace("\\n", "\n");
        let private_key = RsaPrivateKey::from_pkcs8_pem(&normalized_pem)
            .map_err(|_| "Unable to parse service-account PKCS#8 private key".to_string())?;
        let signing_key = SigningKey::<Sha256>::new(private_key);

        let header = serde_json::json!({ "alg": "RS256", "typ": "JWT" });
        let claims = serde_json::json!({
            "iss": self.client_email,
            "scope": FCM_MESSAGING_SCOPE,
            "aud": self.token_uri,
            "iat": now_epoch_secs,
            "exp": now_epoch_secs + 3600,
        });

        let header_b64 = URL_SAFE_NO_PAD.encode(serde_json::to_vec(&header).map_err(|e| e.to_string())?);
        let claims_b64 = URL_SAFE_NO_PAD.encode(serde_json::to_vec(&claims).map_err(|e| e.to_string())?);
        let signing_input = format!("{header_b64}.{claims_b64}");

        let signature = signing_key.sign(signing_input.as_bytes());
        let sig_b64 = URL_SAFE_NO_PAD.encode(signature.to_bytes());
        Ok(format!("{signing_input}.{sig_b64}"))
    }
}

pub fn is_token_fresh(cached: &CachedAccessToken, now_epoch_secs: i64) -> bool {
    // Refresh 120 seconds before actual expiry
    cached.expires_at_epoch_secs > now_epoch_secs + 120
}

pub fn load_service_account(env: &Env) -> Option<ServiceAccountCredentials> {
    let raw = env.var("FIREBASE_SERVICE_ACCOUNT_JSON").ok()?.to_string();
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    ServiceAccountCredentials::parse_and_validate(trimmed).ok()
}

/// Fetches a cached or freshly exchanged Google OAuth 2.0 access token for FCM HTTP v1.
/// Never logs credentials or OAuth tokens.
pub async fn get_access_token(creds: &ServiceAccountCredentials) -> std::result::Result<String, String> {
    let now = (js_sys::Date::now() / 1000.0) as i64;
    let cache = Cache::default();

    if let Ok(Some(mut resp)) = cache.get(TOKEN_CACHE_URL, false).await {
        if let Ok(cached) = resp.json::<CachedAccessToken>().await {
            if is_token_fresh(&cached, now) {
                return Ok(cached.access_token);
            }
        }
    }

    let assertion = creds.sign_jwt_assertion(now)?;
    let form_body = format!(
        "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion={assertion}"
    );

    let headers = Headers::new();
    let _ = headers.set("Content-Type", "application/x-www-form-urlencoded");
    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(form_body.into()));
    let req = Request::new_with_init(&creds.token_uri, &init).map_err(|e| e.to_string())?;
    let mut resp = Fetch::Request(req).send().await.map_err(|e| e.to_string())?;

    if resp.status_code() != 200 {
        return Err(format!("OAuth token exchange failed with status {}", resp.status_code()));
    }

    let parsed: GoogleTokenResponse = resp
        .json()
        .await
        .map_err(|_| "Invalid OAuth token response JSON".to_string())?;

    let cached = CachedAccessToken {
        access_token: parsed.access_token.clone(),
        expires_at_epoch_secs: now + parsed.expires_in.max(60),
    };
    if let Ok(body_str) = serde_json::to_string(&cached) {
        let ch = Headers::new();
        let _ = ch.set("Content-Type", "application/json");
        let _ = ch.set("Cache-Control", &format!("private, max-age={}", parsed.expires_in.saturating_sub(120).max(60)));
        if let Ok(cache_resp) = Response::ok(body_str).map(|r| r.with_headers(ch)) {
            let _ = cache.put(TOKEN_CACHE_URL, cache_resp).await;
        }
    }

    Ok(parsed.access_token)
}

/// Fetches an OAuth 2.0 access token for a specific Google API scope using the service account.
/// Never logs credentials or OAuth tokens.
pub async fn get_access_token_for_scope(
    creds: &ServiceAccountCredentials,
    scope: &str,
) -> std::result::Result<String, String> {
    let now = (js_sys::Date::now() / 1000.0) as i64;
    let normalized_pem = creds.private_key.replace("\\n", "\n");
    let private_key = RsaPrivateKey::from_pkcs8_pem(&normalized_pem)
        .map_err(|_| "Unable to parse service-account PKCS#8 private key".to_string())?;
    let signing_key = SigningKey::<Sha256>::new(private_key);

    let header = serde_json::json!({ "alg": "RS256", "typ": "JWT" });
    let claims = serde_json::json!({
        "iss": creds.client_email,
        "scope": scope,
        "aud": creds.token_uri,
        "iat": now,
        "exp": now + 3600,
    });
    let header_b64 =
        URL_SAFE_NO_PAD.encode(serde_json::to_vec(&header).map_err(|e| e.to_string())?);
    let claims_b64 =
        URL_SAFE_NO_PAD.encode(serde_json::to_vec(&claims).map_err(|e| e.to_string())?);
    let signing_input = format!("{header_b64}.{claims_b64}");
    let signature = signing_key.sign(signing_input.as_bytes());
    let sig_b64 = URL_SAFE_NO_PAD.encode(signature.to_bytes());
    let assertion = format!("{signing_input}.{sig_b64}");

    let form_body = format!(
        "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion={assertion}"
    );
    let headers = Headers::new();
    let _ = headers.set("Content-Type", "application/x-www-form-urlencoded");
    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(form_body.into()));
    let req = Request::new_with_init(&creds.token_uri, &init).map_err(|e| e.to_string())?;
    let mut resp = Fetch::Request(req).send().await.map_err(|e| e.to_string())?;
    if resp.status_code() != 200 {
        return Err(format!("OAuth token exchange failed with status {}", resp.status_code()));
    }
    let parsed: GoogleTokenResponse = resp
        .json()
        .await
        .map_err(|_| "Invalid OAuth token response JSON".to_string())?;
    Ok(parsed.access_token)
}

/// Deletes a Firebase Authentication user by `localId` (`firebase_uid`) using the
/// Firebase Admin service account. Best-effort; never logs tokens or credentials.
pub async fn delete_firebase_auth_user(env: &Env, firebase_uid: &str) -> bool {
    if firebase_uid.trim().is_empty() || firebase_uid.starts_with("deleted_") {
        return false;
    }
    let Some(creds) = load_service_account(env) else {
        return false;
    };
    let Ok(token) =
        get_access_token_for_scope(&creds, "https://www.googleapis.com/auth/identitytoolkit").await
    else {
        return false;
    };
    let url = format!(
        "https://identitytoolkit.googleapis.com/v1/projects/{}/accounts:delete",
        creds.project_id
    );
    let headers = Headers::new();
    let _ = headers.set("Authorization", &format!("Bearer {token}"));
    let _ = headers.set("Content-Type", "application/json");
    let body = serde_json::json!({ "localId": firebase_uid }).to_string();
    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(body.into()));
    let Ok(req) = Request::new_with_init(&url, &init) else {
        return false;
    };
    match Fetch::Request(req).send().await {
        Ok(resp) => (200..300).contains(&resp.status_code()),
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_service_account_validation_rejects_bad_input() {
        assert!(ServiceAccountCredentials::parse_and_validate("not json").is_err());
        assert!(ServiceAccountCredentials::parse_and_validate(r#"{"project_id":"","client_email":"a@b","private_key":"BEGIN PRIVATE KEY"}"#).is_err());
        assert!(ServiceAccountCredentials::parse_and_validate(r#"{"project_id":"p","client_email":"invalid","private_key":"BEGIN PRIVATE KEY"}"#).is_err());
        assert!(ServiceAccountCredentials::parse_and_validate(r#"{"project_id":"p","client_email":"a@b.iam.gserviceaccount.com","private_key":"nope"}"#).is_err());
    }

    #[test]
    fn test_token_cache_expiry_buffer() {
        let cached = CachedAccessToken {
            access_token: "tok".into(),
            expires_at_epoch_secs: 1000,
        };
        assert!(is_token_fresh(&cached, 800));
        assert!(!is_token_fresh(&cached, 880));
        assert!(!is_token_fresh(&cached, 950));
    }
}
