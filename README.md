# TrackWatch

**MBTA Infrastructure Tracker**

A dashboard concept for tracking aging MBTA infrastructure, built as a school design project. All data is simulated.

## What It Does

TrackWatch visualizes 50 fictional MBTA components across the Red, Orange, Green, and Blue lines. It shows which infrastructure is overdue for maintenance, how many riders are affected, and how issues connect to downstream systems.

## Pages

- **Dashboard** -- Map, KPIs, risk chart, and priority issues at a glance
- **All Issues** -- Filterable grid of every tracked component
- **Recent MBTA Activity** -- Work order feed sorted by date
- **Data** -- Full table with CSV/JSON export
- **About** -- Project description

Clicking any component opens a detail panel with a location map, work order timeline, and downstream impact chain.

## Running Locally

Open `index.html` with any static server:

```
python3 -m http.server 8080
```

No install needed -- Tailwind, Leaflet, and Chart.js load from CDNs.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Page structure and all tab sections |
| `app.js` | Rendering, map, chart, filters, modal logic |
| `style.css` | Layout and custom styles |
| `data.json` | 50 simulated MBTA components |

## Built With

Vanilla HTML/CSS/JS, Leaflet, Chart.js, Tailwind CSS (CDN)

## Note

This is a school project using demo data. It is not affiliated with the MBTA.
