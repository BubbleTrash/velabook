# Publishing VelaBook to Your Personal Google Play Account

VelaBook is already configured as a Google Play–ready **Trusted Web Activity (TWA)** Progressive Web App with:
- Full Web App Manifest + Android maskable 512×512 icon + home-screen shortcuts (`vite.config.ts`)
- Offline Service Worker caching (`vite-plugin-pwa`)
- Public Privacy Policy (`/?page=privacy`) and Terms of Service (`/?page=terms`)
- Android Digital Asset Links file (`public/.well-known/assetlinks.json`)
- Pre-configured Bubblewrap manifest (`twa-manifest.json`)

> **Important Note on Hosting URL**: `twa-manifest.json` currently points to your AI Studio shared Cloud Run URL (`ais-pre-xzrom5ghgfidypecor6lfj-57433620868.us-east1.run.app`). If you deploy to your own custom domain later (recommended, e.g. via Firebase Hosting or Cloud Run), update `"host"`, `"iconUrl"`, `"maskableIconUrl"`, `"webManifestUrl"`, `"fullScopeUrl"`, and shortcut URLs in `twa-manifest.json` before building your `.aab`.

---

## Step 1: Generate the Signed Android App Bundle (`.aab`)

### Option A — Bubblewrap CLI (Recommended)
1. Install Node.js 18+ and Bubblewrap globally on your computer:
   ```bash
   npm install -g @bubblewrap/cli
   ```
2. Export/download this project folder, open a terminal inside it, and run:
   ```bash
   bubblewrap update
   bubblewrap build
   ```
   - On the first run, Bubblewrap will offer to install the Android SDK & JDK automatically and create your upload keystore (`android.keystore`). **Keep `android.keystore` and its password backed up safely.**
   - Output: `app-release-bundle.aab` (ready to upload to Google Play Console) and `app-release-signed.apk` (for direct Android sideloading/testing).

### Option B — PWABuilder Web UI (Zero Local SDK Setup)
1. Open [pwabuilder.com](https://www.pwabuilder.com/) and paste your deployed HTTPS URL.
2. Click **Package for Stores → Android → Generate Package**.
3. Set Package ID to `com.velabook.studio`, download the zip, and extract the `.aab` file.

---

## Step 2: Create the App in Google Play Console

1. Sign in to [Google Play Console](https://play.google.com/console) with your personal developer account.
2. Click **Create app**:
   - **App name**: `VelaBook` (or your mom's studio name, e.g., `Maeve & Co. Studio`)
   - **Default language**: English (United States)
   - **App or game**: App
   - **Free or paid**: Free
3. Complete the **App content** checklist:
   - **Privacy policy URL**: `https://<YOUR-DEPLOYED-DOMAIN>/?page=privacy`
   - **Data safety**:
     - Collects data? **Yes** (Name, Email address, optional Phone number, User IDs, App interactions/bookings)
     - Shared with third parties? **No**
     - Data encrypted in transit? **Yes** (HTTPS)
     - Users can request data deletion? **Yes** — link to `https://<YOUR-DEPLOYED-DOMAIN>/?page=privacy`
   - **App access**: Mention Google Sign-In is optional for browsing services and required for booking; provide a test Google account if reviewers request one.
   - **Ads**: No ads.
   - **Content rating**: Complete the IARC questionnaire (All Ages / Everyone).
   - **Target audience**: 18+ (or 13+ depending on your studio's preference; avoid selecting under-13 children to keep compliance simple).

---

## Step 3: Link Digital Asset Links (Removes the Browser Address Bar)

Once you upload `app-release-bundle.aab` to a **Closed Testing** track in Play Console:
1. In Play Console, go to **Test and release → Setup → App signing**.
2. Copy the **SHA-256 certificate fingerprint** under **App signing key certificate**.
3. Open `public/.well-known/assetlinks.json` in this project and replace `REPLACE_WITH_YOUR_GOOGLE_PLAY_APP_SIGNING_SHA256_FINGERPRINT` with that exact fingerprint.
4. Rebuild and redeploy the web app so `https://<YOUR-DEPLOYED-DOMAIN>/.well-known/assetlinks.json` returns your fingerprint with HTTP `200`.
   - Also add your production domain to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works seamlessly inside Android Custom Tabs / TWA.

---

## Step 4: Personal Google Play Account Testing Requirement

For **personal** Google Play developer accounts created after Nov 2023, Google requires:
1. Upload `app-release-bundle.aab` to a **Closed Testing** track first.
2. Invite at least **12 opted-in testers** (friends, family, or loyal salon clients) using their Gmail addresses and keep them opted in for **14 consecutive days**.
3. After 14 days, click **Apply for Production** in Play Console, answer the brief production-readiness questions, and roll out to **Production**!

> **Bonus**: Your mom and her clients can install VelaBook on Android *today* before Play Store review finishes by opening the app link in Chrome and tapping **Install App** (Add to Home Screen).
