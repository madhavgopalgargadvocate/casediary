// Draws the app icons (an advocate's bands) into public/. Run again only when the design changes.
import sharp from 'sharp';

const svg = (inset) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
  <rect width="300" height="300" fill="#000"/>
  <g transform="translate(150 150) scale(${inset}) translate(-150 -150)">
    <circle cx="150" cy="150" r="137" fill="none" stroke="#fff" stroke-width="5"/>
    <g fill="#fff">
      <path d="M110 47Q150 34 190 47Q186 62 150 80Q114 62 110 47Z"/>
      <path d="M134 96H166L206 218L175 224L156 124Q150 108 144 124L125 224L94 218Z"/>
      <g stroke="#000" stroke-width="5" stroke-linejoin="round">
        <path d="M103 44L86 74L134 105L152 80Q120 68 103 44Z"/>
        <path d="M197 44L214 74L166 105L148 80Q180 68 197 44Z"/>
      </g>
      <text x="152" y="253" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="25" letter-spacing="3.5">ADVOCATE</text>
    </g>
  </g>
</svg>`;

for (const [file, size, inset] of [
  ['apple-touch-icon.png', 180, 0.96],
  ['icon-192.png', 192, 0.96],
  ['icon-512.png', 512, 0.96],
  ['icon-maskable.png', 512, 0.8],
])
  await sharp(Buffer.from(svg(inset)), { density: 72 * (size / 300) * 2 }).resize(size).png().toFile(`public/${file}`);
