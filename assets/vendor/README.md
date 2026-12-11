# Local fonts and libraries

These assets are served locally so page layout does not depend on a visitor
reaching Google Fonts or third-party CDNs. Chinese text uses the site's
existing system font fallbacks, and UI icons are rendered via inline SVGs.

- `fonts.css` and `fonts/`: Playfair Display (400, 600, 700) and Source Sans 3
  (400, 500, 600), obtained from the Google Fonts CSS API (`font-display: swap`).
- `Playfair-Display-OFL.txt` and `Source-Sans-3-OFL.txt` contain the
  corresponding license texts.
- `pinyin-pro.js` is the KTV pinyin-initials search dependency.

Sources:

- https://fonts.google.com/specimen/Playfair+Display
- https://fonts.google.com/specimen/Source+Sans+3
