import sharp from 'sharp';
import { mkdir, readFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const pathFromUrl = (url) => fileURLToPath(url);
const svg = await readFile(pathFromUrl(new URL('./assets/logo.svg', root)), 'utf8');
await mkdir(pathFromUrl(new URL('./assets/icons/', root)), { recursive: true });
await mkdir(pathFromUrl(new URL('./assets/splash/', root)), { recursive: true });
await mkdir(pathFromUrl(new URL('./public/assets/icons/', root)), { recursive: true });
await mkdir(pathFromUrl(new URL('./public/assets/splash/', root)), { recursive: true });

const png = (size, name, options = {}) =>
  sharp(Buffer.from(svg), { density: 384 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png(options)
    .toFile(pathFromUrl(new URL(`./assets/icons/${name}`, root)));

const iconNames = [
  'icon-192.png',
  'icon-512.png',
  'maskable-icon-512.png',
  'apple-touch-icon.png',
  'icon.png',
];
await Promise.all(iconNames.map(name => png(name.includes('icon-512') ? 512 : name.includes('icon-192') ? 192 : name.includes('apple-touch-icon') ? 180 : 1024, name)));
await Promise.all(iconNames.map(name => copyFile(
  pathFromUrl(new URL(`./assets/icons/${name}`, root)),
  pathFromUrl(new URL(`./public/assets/icons/${name}`, root))
)));

// Splash screens usadas pelo iOS quando o PWA é instalado pela tela de início.
const splashSizes = [
  [1170, 2532],
  [1179, 2556],
  [1290, 2796],
];

for (const [width, height] of splashSizes) {
  const iconSize = Math.round(Math.min(width, height) * 0.18);
  const icon = await sharp(Buffer.from(svg), { density: 384 })
    .resize(iconSize, iconSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const left = Math.round((width - iconSize) / 2);
  const top = Math.round((height - iconSize) / 2);
  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 130, g: 10, b: 209, alpha: 1 },
    },
  })
    .composite([{ input: icon, left, top }])
    .png()
    .toFile(pathFromUrl(new URL(`./assets/splash/splash-${width}x${height}.png`, root)));
  await copyFile(
    pathFromUrl(new URL(`./assets/splash/splash-${width}x${height}.png`, root)),
    pathFromUrl(new URL(`./public/assets/splash/splash-${width}x${height}.png`, root))
  );
}

// Arquivos usados pelo @capacitor/assets para gerar ícone adaptativo e splash nativo.
const nativeIconSize = 1024;
const nativeIcon = await sharp(Buffer.from(svg), { density: 384 })
  .resize(nativeIconSize, nativeIconSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

const nativeSplashSize = 2732;
const nativeSplashIconSize = Math.round(nativeSplashSize * 0.18);
const nativeSplashIcon = await sharp(Buffer.from(svg), { density: 384 })
  .resize(nativeSplashIconSize, nativeSplashIconSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

await sharp({
  create: {
    width: nativeSplashSize,
    height: nativeSplashSize,
    channels: 4,
    background: { r: 130, g: 10, b: 209, alpha: 1 },
  },
})
  .composite([{ input: nativeSplashIcon, left: Math.round((nativeSplashSize - nativeSplashIconSize) / 2), top: Math.round((nativeSplashSize - nativeSplashIconSize) / 2) }])
  .png()
  .toFile(pathFromUrl(new URL('./assets/splash.png', root)));

await sharp({
  create: {
    width: nativeSplashSize,
    height: nativeSplashSize,
    channels: 4,
    background: { r: 15, g: 23, b: 42, alpha: 1 },
  },
})
  .composite([{ input: nativeSplashIcon, left: Math.round((nativeSplashSize - nativeSplashIconSize) / 2), top: Math.round((nativeSplashSize - nativeSplashIconSize) / 2) }])
  .png()
  .toFile(pathFromUrl(new URL('./assets/splash-dark.png', root)));

console.log('Ícones e telas de splash gerados com sucesso.');
