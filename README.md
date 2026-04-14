# The Maintenance Clock

**MBTA Infrastructure Accountability Tracker**

A web dashboard that tracks aging MBTA infrastructure components, flagging overdue maintenance and measuring how many daily riders are affected. Designed to make deferred maintenance visible and accountable.

> This is a demo using simulated data for design critique purposes.

## Features

- **Dashboard** -- KPI summary, interactive map of all issues, risk distribution chart, and top current issues ranked by severity
- **All Issues** -- Filterable and sortable grid of all 50 tracked infrastructure components, with line and risk-level filters
- **Recent MBTA Activity** -- Chronological feed of work orders across all components
- **Data** -- Full data table with CSV and JSON export
- **Detail Drawer** -- Click any component to view its status, location map, work order timeline, and downstream rider impact

## Tech Stack

- Vanilla HTML / CSS / JavaScript (no build step)
- [Leaflet](https://leafletjs.com/) for interactive maps
- [Chart.js](https://www.chartjs.org/) for the risk distribution chart
- [Tailwind CSS](https://tailwindcss.com/) (CDN) for utility classes

## Getting Started

1. Clone the repository:
   ```
   git clone https://github.com/YOUR_USERNAME/maintenance-clock.git
   cd maintenance-clock
   ```
2. Serve the files with any static server:
   ```
   python3 -m http.server 8080
   ```
3. Open `http://localhost:8080` in your browser.

No dependencies to install -- everything loads from CDNs.

## Project Structure

```
index.html    -- Page layout and all tab sections
app.js        -- Application logic, rendering, map, chart, modal
style.css     -- Custom styles and layout rules
data.json     -- Simulated MBTA component dataset (50 items)
```

## Data

The dataset in `data.json` contains 50 simulated MBTA infrastructure components across the Red, Orange, Green, and Blue lines. Each entry includes:

- Component name, type, station, and line
- Risk level (critical / high / medium / low)
- Install year and last action date
- Daily riders affected
- Work order history
- Downstream component dependencies

## License

This project was created for academic and design critique purposes.
