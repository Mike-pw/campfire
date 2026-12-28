# Link preview image

`og.html` lays out the README screenshots as a 1200×630 Open Graph image. To rebuild `public/og.png`
after the screenshots change (run from the repo root):

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --allow-file-access-from-files --force-device-scale-factor=1 --window-size=1200,630 \
  --screenshot="$PWD/public/og.png" "file://$PWD/tools/og/og.html"
```
