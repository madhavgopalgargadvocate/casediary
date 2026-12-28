// Draws the app icons into public/. Run again only when the design changes.
import sharp from 'sharp';

const svg = (inset) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#6b1326"/>
  <g transform="translate(256 256) scale(${inset}) translate(-256 -256)">
    <path d="M118 0V512M136 0V512" stroke="#fff" stroke-opacity=".38" stroke-width="5" transform="translate(0 -128) scale(1 1.5)"/>
    <g fill="none" stroke="#fff" stroke-width="32" stroke-linecap="round" stroke-linejoin="round">
      <path d="M206 142H398M206 212H398M206 142H270C368 142 368 282 270 282H206L356 402"/>
    </g>
  </g>
</svg>`;

for (const [file, size, inset] of [
  ['apple-touch-icon.png', 180, 1],
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['icon-maskable.png', 512, 0.8],
])
  await sharp(Buffer.from(svg(inset))).resize(size).png().toFile(`public/${file}`);
