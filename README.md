# ADWaypoint — Your Timeline Viewer

A static, browser-based viewer for Google Maps Timeline exports. Timeline files are parsed locally and are never uploaded. The app loads its map library and fonts from public CDNs and fetches map data from [OpenFreeMap](https://openfreemap.org/), using OpenStreetMap data; these services receive ordinary asset and map requests from your browser, but not the uploaded timeline file.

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

Use the upload button or drop JSON files onto the page. Pick a date in the calendar to view that day, or select a start and end date to draw a multi-day route on the map. Timeline playback starts automatically, with a directional car marker following the route; pause, scrub, or change its speed with the controls on the map. Nothing is saved after closing the tab or refreshing.
