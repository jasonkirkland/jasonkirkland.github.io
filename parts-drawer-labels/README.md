# Parts Drawer Labels

A browser app for making 2-color 3D-printed labels for clear plastic parts drawers.

## Run it

```bash
cd ~/Parts-Drawer-Labels && python3 -m http.server 8765
```

Then open http://localhost:8765. It loads its libraries from a CDN (three.js, manifold-3d, opentype.js, fflate) and fonts from Fontsource, so it needs internet access.

## The two parts

- **Hanger.** Clips over the 1.15 mm front wall of the drawer's pull lip. The 3MF puts it on its side so the hook and rails print with no supports. Print one per drawer. They're all the same.
- **Label.** A flat plate with the text inlaid flush (or raised). It prints text-up, so the text is only the top 3 layers in the second color. It slides into the hanger's channel from the side and clicks onto a center detent.

## Downloads

- **3MF** (recommended). Each label is one object with a `body` part on filament 1 and a `text` part on filament 2. Tested by round-tripping through the Bambu Studio 2.06 and Snapmaker Orca CLIs.
- **STL zip**. Contains body, text and hanger as separate files. Load body and text together and answer "Yes" to *load as a single object with multiple parts*.
- **Fit-test set**. One label and 3 hangers with slot gaps of -0.15, 0 and +0.15 mm, so you can find the right fit on your printer.
- **Multi-label sheet** (off by default; tick *Print several labels on one plate*). Add labels one at a time or paste a list (one per row, `|` between line 1 and line 2). Pick your printer bed (default Bambu P1S; also A1, A1 mini, H2D, Snapmaker U1, J1, Artisan or custom) and the app shows how many fit, draws the plate layout and stops you adding more than fit. You can optionally add 1 hanger per label. The layout leaves the prime tower's corner empty (back-left by default, where Bambu Studio and Orca put it at x 15, y 220) and skips each printer's no-print zones, such as the P1S/X1C front-left 18×28 mm corner. The download is one 3MF laid out for that bed.

Settings are saved in the browser (localStorage).

## Files

- `index.html`: UI, 3D preview and downloads
- `geometry.js`: parametric hanger and label geometry (manifold-3d CSG + opentype.js text)
- `export.js`: 3MF writer (Bambu/Orca `model_settings.config` with filament per part) and binary STL
