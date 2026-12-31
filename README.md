# ADWaypoint — Your Timeline Viewer

A static, browser-based viewer for Google Maps Timeline exports. Timeline files are parsed locally and are never uploaded. The app loads its map library and fonts from public CDNs and fetches map data from [OpenFreeMap](https://openfreemap.org/), using OpenStreetMap data. If you explicitly choose to find missing place names or add city labels, selected visit coordinates or up to 30 sampled route coordinates are sent to [Photon](https://photon.komoot.io/) for reverse geocoding; results are cached in your browser.

The app's **Privacy & terms** notice is also available in the page footer. In brief, timeline files and headshots are processed in the browser, while map/font/library providers receive ordinary network requests and Photon receives coordinates only when a user explicitly starts a lookup. The app is provided free and “as is,” is not a backup service, and does not limit rights or liabilities that cannot legally be excluded.

Photon's server software is licensed under Apache-2.0 (not MIT); the public API has separate fair-use terms and no availability guarantee. Photon uses OpenStreetMap data, which is licensed under ODbL. The app limits lookups to 50 unique places per click and sends no more than one request per second.


## Run locally

Open `index.html` in a modern browser, or serve this directory with any static web server.

## Publish with GitHub Pages

This project uses GitHub Actions to publish only `index.html`, `app.js`, and `styles.css`. Timeline JSON files are ignored by Git and are not included in the Pages artifact.

1. Push the app files to the repository's `main` branch. Do not force-add or commit your personal Timeline exports.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. The workflow deploys on each push to `main`. If your default branch has another name, update the branch in `.github/workflows/pages.yml`.
5. Once the **Deploy ADWaypoint to GitHub Pages** workflow succeeds, open the URL shown under **Settings → Pages**.

The workflow deliberately stages only the app assets, and the app uses relative paths so it works at a project-page URL.

## Supported exports

- Google Takeout `Records.json` with E7 coordinates and timestamps.
- Semantic Location History `timelineObjects` with `placeVisit` and `activitySegment`.
- Newer Google Maps timeline JSON files with `semanticSegments`, visits, activities, and timeline paths.
- Multiple JSON files can be loaded and combined. Duplicate items are removed.

Use the upload button or drop JSON files onto the page. Pick a date in the calendar to view that day, or select a start and end date to draw a multi-day route on the map. Choose a playback animation from the map toolbar: **Full route** fits the whole selected range before playback and keeps the map fixed while the car moves; **Follow car** uses dynamic zoom, and **Regional view** keeps multiple states visible. Full route is the default. Activity lines draw progressively, and place/location dots appear as playback reaches them. The first two camera modes zoom out to the full route when playback ends; use **Fit all locations** for that view at any time. The basemap shows city names as the zoom allows; choose **Find city names** to add labels along the route at any zoom. This opt-in sends up to 30 sampled route coordinates to Photon, one per second; results remain cached in this browser until you use **Clear data**. Pause, scrub, or change playback speed with the controls on the map. Imported timeline data is cleared when you close or refresh the tab.

Use **Map format** to preview a phone (9:16), square (1:1), or laptop (16:9) map. Phone browsers default to Phone, and desktop browsers default to Laptop; changing the browser window size does not override your selection. **Download PNG** exports a still image at 1080×1920, 1080×1080, or 1920×1080. **Record WebM** and **Record MP4** record the selected day or range from the beginning through the final route overview when supported by the browser's native recorder; unsupported formats are hidden. **Include date card in video** is on by default and adds the date card with live days, places, movements, and points counts to the recording; uncheck it to omit the card. **Add driver avatar** crops a selected headshot into a circle on the playback car; the photo stays in this tab and is included in PNG/video exports. Use **Use default car** to remove it. No format conversion is used. Exports are composed in your browser and are not uploaded; they include the map, route, and markers, but not the app controls.
