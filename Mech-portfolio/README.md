# Hydro-mechanical portfolio

Interactive portfolio for an engineer at Aquagreen: a working pumped storage project you can run, zoom into and trip, three live design calculators, and work experience. Plain HTML, CSS and JavaScript, with no build step.

## Run

Open `index.html` in a browser, or:

```bash
npx serve Mech-portfolio
```

## Make it yours

Edit `js/content.js`:

- `PROFILE`: name, period, summary, email, LinkedIn, résumé. Empty fields are hidden.
- `PROJECTS`: your real projects. The Projects section appears once it has an entry. Share only what your employer and clients allow.
- `PARTS`: text for each component of the scheme.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page and the PSP drawing |
| `js/psp.js` | Zoom, controls, reservoir and surge model |
| `js/design.js` | Trash rack, wheel gate and steel liner calculators |
| `js/main.js` | Fills in personal content |

The scheme (4 × 250 MW) is a reference example, not a client project. The calculators are first-pass checks for demonstration, not for construction.
