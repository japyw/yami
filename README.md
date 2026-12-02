# yami

A dark mode Chrome extension with a single toolbar toggle.

Click the icon to turn dark mode on or off (moon = on, sun = off). To toggle it for a specific site, right-click anywhere on the page and choose **Toggle Dark Mode for this site**.

## How it works

Instead of inverting the whole page with CSS filters, yami rewrites stylesheet colors in Oklch space, aims for readable text contrast, leaves most images and videos alone, and tries to skip pages that already have a dark theme. Because detection and contrast checks are heuristic, some sites may still need a manual toggle.

## Build & Load

Requires Node.js 18+.

```bash
npm install
npm run build
```

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** in the top right.
3. Click **Load unpacked** and select the `dist/` folder.

Run `npm test` for unit tests.

## License

[MIT](LICENSE)
