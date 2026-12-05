# PRISMEX — Prism Core brand kit

The symbol is the geometric Prism Core mark from the approved first UI prototype. Flat fills only. Wordmark is uppercase Inter ExtraBold converted to vector paths, with tracking. No font installation is needed.

## Colors

- Olive Charcoal: #2B2D21
- Silver Grey: #D9DADC
- Golden Yellow: #FFC93C
- Supporting facet: #92948C (dark), #6B6E62 (light)
- Soft White: #F8F8F5

Use `*-dark` variants on dark surfaces and `*-light` variants on light surfaces. All logo SVGs and PNGs have transparent backgrounds. App icons use an olive background for consistent visibility.

## Integration (Vite / React)

Copy `logos/` and `icons/` into `public/`, and copy `manifest.webmanifest` to `public/manifest.webmanifest`. Add these tags to the document head:

```html
<link rel="icon" type="image/svg+xml" href="/icons/favicon.svg" />
<link rel="alternate icon" href="/icons/favicon.ico" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
<link rel="manifest" href="/manifest.webmanifest" />
<meta name="theme-color" content="#2B2D21" />
```

Use `/logos/logo-horizontal-dark.svg` in the dark header and `/logos/logo-horizontal-light.svg` in the light header. The stacked lockup is suitable for branding pages. Avoid stretching, adding gradients, shadows or glow. Keep clear space around the mark. Manifest metadata is a starter, not an offline/PWA implementation; add a service worker and test installability later. If deployed to a non-root URL, adjust paths.

This kit retains the approved UI symbol; typography and light-theme facet colors are implementation choices. Trademark and domain availability are not verified.
