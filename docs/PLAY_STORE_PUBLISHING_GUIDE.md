# Google Play Store Publishing Guide — Decuise Apps

Both Android apps are configured as **Play Store-ready Capacitor Android projects** with:
- `minSdkVersion 26` (Android 8.0+), `compileSdkVersion 37`, `targetSdkVersion 37`
- `versionCode 1`, `versionName "1.0.0"`
- `minifyEnabled true` + `shrinkResources true` (R8 release shrinking)
- `android:allowBackup="false"` (protects auth/payment state)
- Release signing config reading from untracked `keystore.properties` or `DECUIS_KEYSTORE_*` env vars
- Matching warm background (`#FCFBF9`) and HTTPS hostnames (`decuise.in` / `rider.decuise.in`)

| App | Package ID | Folder |
| :--- | :--- | :--- |
| **Decuise (Customer)** | `com.decuise.customer` | `apps/customer/android` |
| **Decuise Rider** | `com.decuise.rider` | `apps/rider/android` |

---

## 1. Generate Upload Keystores (Run Once, Keep Safe!)

Do **not** commit `.jks` / `.keystore` / `keystore.properties` files to Git.

```powershell
# Customer upload keystore
keytool -genkey -v -keystore "apps\customer\android\upload-keystore.jks" `
  -keyalg RSA -keysize 2048 -validity 10000 -alias decuise-customer

# Rider upload keystore
keytool -genkey -v -keystore "apps\rider\android\upload-keystore.jks" `
  -keyalg RSA -keysize 2048 -validity 10000 -alias decuise-rider
```

Create `apps/customer/android/keystore.properties` (and `apps/rider/android/keystore.properties`):

```properties
storeFile=upload-keystore.jks
storePassword=YOUR_STRONG_STORE_PASSWORD
keyAlias=decuise-customer
keyPassword=YOUR_STRONG_KEY_PASSWORD
```

*(For Rider, set `keyAlias=decuise-rider`.)*

---

## 2. Build Web Assets, Sync Capacitor & Generate Signed `.aab` Bundles

Google Play requires **Android App Bundles (`.aab`)**, not `.apk`, for new apps.

### Customer App (`com.decuise.customer`)
```powershell
npm run build:customer
Push-Location "apps\customer"
npx cap sync android
Push-Location "android"
.\gradlew.bat bundleRelease
Pop-Location
Pop-Location
```
Output: `apps\customer\android\app\build\outputs\bundle\release\app-release.aab`

### Rider App (`com.decuise.rider`)
```powershell
npm run build:rider
Push-Location "apps\rider"
npx cap sync android
Push-Location "android"
.\gradlew.bat bundleRelease
Pop-Location
Pop-Location
```
Output: `apps\rider\android\app\build\outputs\bundle\release\app-release.aab`

*(Before each future Play Store update, increment `versionCode` by 1 and bump `versionName` in `android/app/build.gradle`.)*

---

## 3. Google Play Console Checklist (Required Before Review)

- **App Icon:** `512 × 512` PNG (32-bit, no transparency issues).
- **Feature Graphic:** `1024 × 500` PNG/JPG.
- **Phone Screenshots:** Minimum 2–8 screenshots (`1080 × 1920` or similar 9:16).
- **Privacy Policy URL:** Public HTTPS URL (e.g. `https://decuise.in/privacy`).
- **Account Deletion URL:** Required by Google Play for apps supporting account creation (public webpage + in-app option).
- **Data Safety Form:**
  - *Customer:* Name, Email, Phone, Precise & Approximate Location, Order History.
  - *Rider:* Name, Email, Phone, Precise & Approximate Location (for deliveries).
- **App Content Declarations:** Content rating questionnaire, Target Audience (18+ recommended for food delivery / rider), Ads (No).
- **Testing Track:** New personal Play Console accounts require a **Closed Test with 12+ opted-in testers for 14 continuous days** before Production access is unlocked.
