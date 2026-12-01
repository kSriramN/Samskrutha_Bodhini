# Sanskritam · संस्कृतम्

Personal Sanskrit learning library for Android, iPhone and desktop. No account, paid API, framework, server database or developer membership required.

## Run on Windows

Extract the ZIP. Open the `sanskritam` folder in VS Code. In the terminal, with Python 3 and Node.js 20+ installed:

```sh
npm test
npm run release
python -m http.server 8000
```

Open http://localhost:8000 in Chrome or Edge. Do not double-click index.html; modules and service workers need a web server. There are no npm dependencies to install. The ZIP already contains generated release files, so `npm run release` is only necessary after source changes.

## Deploy to GitHub Pages

1. Create an empty public GitHub repository called `sanskritam` (do not initialize with a README if you want to use the commands below).
2. In the extracted project folder, run:

```sh
git init
git add .
git commit -m "Initial Sanskritam release"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/sanskritam.git
git push -u origin main
```

3. In GitHub, open Settings > Pages. Under Build and deployment, select **GitHub Actions**. The included workflow runs tests, generates a versioned service worker and deploys static files. If the initial workflow failed before Pages was enabled, rerun it from Actions.
4. Once the deployment succeeds, use the URL shown in Settings > Pages (usually `https://YOUR_USERNAME.github.io/sanskritam/`). Keep using the same URL: local data is bound to the browser and origin. Different repositories under the same hostname share the browser origin; avoid hosting untrusted pages on that origin.

### Install on iPhone 13

Open the deployed HTTPS URL in Safari. Tap Share (or open the Share menu), Add to Home Screen, then Add; enable Open as Web App if offered. Launch the icon while online once and allow the offline app shell to finish caching. Test with Airplane Mode. On Android, open Chrome and use Install app or Add to Home screen from the menu. Actual labels depend on browser/OS version.

## Daily use

- All / Words / Notes / Images / Favourites tabs and searchable category/tag capsules.
- Add words or phrases, grammar notes and image references. Meanings accept any Unicode language; choose or type the language and add multiple meanings. Default language on new words is Telugu.
- Custom categories are created simply by typing a new category into an entry. Categories are derived from entries plus built-in categories; empty custom categories are not stored separately.
- Tap an image-reference title to see the stored original; Zoom, Edit and Delete are available. You can attach one image per entry. No OCR, auto-translation or online dictionary. Standard image formats only: JPEG, PNG, WebP, GIF, AVIF, up to 8 MB. Convert HEIC to JPEG or PNG if the phone supplies an unsupported file.
- Star an ordinary word/note in its detail view to add it to Favourites.
- Search includes titles, meanings, languages, tags, notes and categories. Search does not perform Sanskrit morphological analysis or transliteration.
- Quick backup icon is next to the settings gear. Every ten successful database mutations (add, edit, delete, favourite change or restore) since the last confirmed backup, show a reminder. Dismissing it suppresses the banner for ten additional mutations in the current session; the backup indicator remains visible. Confirm a backup only after the file has actually been saved. No system push notification is used.
- Backups are plain JSON with embedded images; store them privately in Files, Downloads or a trusted external location. Restore replaces the entire current library, after validation and confirmation. Back up first if necessary. Import/export supports files up to 150 MB; large libraries may exceed that limit. Images increase JSON size by about one third. No automatic cloud sync.

## Updating without clearing history

After changing source files, increment the version in `package.json` for a meaningful release. `npm run release` produces `src/version.js` and `sw.js`; run tests and commit the changes. GitHub Actions regenerates them at deployment. Each build gets a content hash, so even an unchanged semantic version gets a distinct cache when source changes.

```sh
npm test
npm run release
git add .
git commit -m "Describe enhancement"
git push
```

After GitHub Pages has deployed successfully, open Settings > Check for updates. The service worker checks the deployed `sw.js`, downloads the new app shell, and asks before activating an available update. The app reloads; IndexedDB is separate from the application cache and is not cleared. This checks the latest **deployed** build, not unpublished commits or releases. A first-time visitor gets the current deployed build. If deployment or caching fails, keep using the previous version and retry online.

## Architecture and extension points

```
index.html                  Semantic UI and inline icon symbols
styles.css                  Responsive design tokens, mobile layout
src/app.js                  UI orchestration and event handling
src/domain.js               Pure validation, filters, normalization, reminder policy
src/db.js                   IndexedDB repository and atomic mutations
src/backup.js               Versioned portable backup codec and export
src/updates.js              Service worker update coordination
src/version.js              Generated release metadata
scripts/release.mjs         Content-hash versioning and service worker generation
sw.js                       Generated offline app shell
manifest.webmanifest        Install metadata
icons/                      App icons
.github/workflows/pages.yml Automated deployment
tests/domain.test.js        Unit tests
```

Separation of concerns: pure domain functions do not access DOM or IndexedDB; database and backup logic do not render UI; service worker does not touch user records. A future UI can reuse the repository and domain functions. The IndexedDB schema and backup schema are versioned independently of the application build. When adding fields, implement backward-compatible defaults or explicit migrations; never delete the database as an upgrade strategy. Add tests for new logic. For future Capacitor integration, use the same web assets, adapt the file export and update mechanisms, and consider a native database adapter if appropriate. Native packaging is not included.

## Validation checklist

`npm test` covers multilingual search, tag normalization, validation, backup codec and reminder thresholds. Browser automation was blocked by the build environment's managed Chromium policy, so the following manual smoke tests remain necessary:

1. Save a Sanskrit word with Telugu, Hindi and English meanings; edit it, search each meaning, select a category and tag; star and unstar it.
2. Save an image reference; confirm the library shows the title (not a thumbnail). Tap title, zoom, replace, reopen, delete test item.
3. Add/edit/delete ten entries in total; verify reminder. Export, save the JSON file, confirm backup; verify the counter resets. Restore a test backup and confirm all fields and image data return. Reject an invalid file without changing existing entries.
4. Once the service worker has installed, turn on Airplane Mode and reopen the app, add and edit an entry. Turn networking on again.
5. Deploy a new version, open Settings > Check for updates, confirm update. Verify the displayed version changes and existing entries remain intact.
6. Verify installation, downloads and restore on actual iPhone 13 and Android hardware; verify portrait layout and keyboard interaction.

Local browser storage is not guaranteed permanent. iOS and Android may purge website data, especially under storage pressure or when users clear website data. Request persistent storage from Settings where available, but always retain backups outside the app. The repository is a first implementation, not a guarantee of compatibility for a particular duration. Use HTTPS and keep the OS/browser updated.
