# Resource Reflector (v2.0)

A quiet, offline-first browser notebook for scattered thoughts, links, files, and quick sketches.

Built out of personal necessity using pure HTML, CSS, Vanilla JavaScript, and IndexedDB—with zero servers, no user accounts, no cloud middlemen, and no tracking. Everything stays directly inside your browser.

**Live App:** [itsnubaid07.github.io/ResourceReflector](https://itsnubaid07.github.io/ResourceReflector/)

---

## What's New in v2.0

* **Unified Auto-Detect Capture Zone:** Paste a link, write a thought, or drop a file into one single dotted box—the app automatically detects the format (`Link`, `Thought / Note`, or `File attachment`) without extra clicks.
* **Browser-Native Link Cleaner:** Automatically strips tracking parameters (`?utm_*`, `fbclid`, `gclid`, `ref`, `si`, etc.) and builds clean, readable titles offline right in the browser.
* **Touch & Stylus Sketch / Board:** Switch to `🎨 Sketch / Board` to draw quick math proofs, geometry figures, or logic diagrams using your mouse, finger, or stylus, and commit them straight to IndexedDB with inline preview and PNG download.
* **Inline `#tags` & `[[WikiLinks]]`:** Add `#tags` or `[[Note]]` mentions inside any thought to turn them into clickable filter chips in your Saved Stream.
* **Collapsible Saved Stream Drawer:** Keep the main screen distraction-free for capturing, and open `View Saved (N)` anytime to search, filter by type, or inspect attachments.
* **Two-Tier Light & Dark Mode:** Switch cleanly between warm cardstock paper (`#f5f4ef`) for daylight and layered charcoal (`#121212`) for night reading.
* **One-Line Data Vault:** Export or import your entire local IndexedDB ledger anytime as a portable `reflector_backup.json` snapshot.

---

## Desktop Power-User Bonus: `linkharvest.py`

Everyday visitors can use Resource Reflector directly in any browser with zero setup. If you work from a desktop terminal with Python installed and want real HTML `<title>` tags, offline paragraph summaries, bulk `.txt` importing, or dead-link auditing (things browsers block due to CORS), run the included zero-dependency companion script:

```bash
python linkharvest.py
```

* **Zero `pip install` Required:** Uses only Python's built-in standard library (`urllib`, `html.parser`, `json`, `subprocess`).
* **5 Interactive Modes:**
  1. **Harvest Clipboard Link:** Unrolls redirects, strips tracking junk, scrapes the real page title + summary, and copies the packet back to your clipboard for `Ctrl + V`.
  2. **Watch Clipboard Live:** Runs quietly in the background—every link you copy gets cleaned, summarized, and logged to `watch_session.json` automatically.
  3. **Batch `.txt` → JSON:** Converts a `.txt` list of URLs into `harvested_vault.json` ready for **Import JSON**.
  4. **Upgrade & Audit Backup JSON:** Replaces browser-guessed slug titles in an exported backup with real page titles/summaries and flags any dead `404` links.
  5. **Export Backup → Markdown:** Converts your JSON vault into a clean, printable `study_notes.md` study sheet.

---

## Project Structure

```text
ResourceReflector/
├── index.html       # Semantic layout, unified capture zone, and Saved Stream drawer
├── style.css        # Flat monospace typewriter styling + Light/Dark theme tokens
├── script.js        # IndexedDB store, URL sanitizer, touch canvas, and JSON vault
└── linkharvest.py   # Zero-dependency Python CLI companion for desktop power users
```

---

## Privacy Rule

* **100% Local:** All notes, links, files, and sketches live inside your browser's `IndexedDB`.
* **Zero Tracking:** No analytics, no cookies, and no external API calls.

---

Handcrafted out of personal necessity by [Nubaid](https://github.com/itsnubaid07/).
