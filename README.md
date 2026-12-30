# ADWaypoint — Your Timeline Viewer

A static, browser-based viewer for Google Maps Timeline exports. Timeline files are parsed locally and are never uploaded. The app loads its map library and fonts from public CDNs and fetches map data from [OpenFreeMap](https://openfreemap.org/), using OpenStreetMap data; these services receive ordinary asset and map requests from your browser, but not the uploaded timeline file.

## Run locally

Open `index.html` in a modern browser, or serve this directory with any static web server.

## Publish with GitHub Pages

1. Push these files to a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose your branch and `/ (root)`, then save.

The app uses relative asset paths and can be hosted at a project-page URL.

## Supported exports

- Google Takeout `Records.json` with E7 coordinates and timestamps.
- Semantic Location History `timelineObjects` with `placeVisit` and `activitySegment`.
- Newer Google Maps timeline JSON files with `semanticSegments`, visits, activities, and timeline paths.
- Multiple JSON files can be loaded and combined. Duplicate items are removed.

Use the upload button or drop JSON files onto the page. Pick a date in the calendar to view places, movement, and recorded locations. Nothing is saved after closing the tab or refreshing.
