// Builds the website, puts it in the Android app and makes release/BuyThis.apk:  npm run apk
// Needs JDK 17-21 (JAVA_HOME) and an Android SDK with platform 35 (ANDROID_HOME, or android/local.properties).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit' });

if (!process.env.JAVA_HOME || !fs.existsSync(process.env.JAVA_HOME)) {
  const base = 'C:/Program Files/Eclipse Adoptium';
  const jdk = fs.existsSync(base) && fs.readdirSync(base).find((d) => /^jdk-(17|21)/.test(d));
  if (jdk) process.env.JAVA_HOME = path.join(base, jdk);
}
if (!process.env.ANDROID_HOME && !fs.existsSync(path.join(root, 'android/local.properties'))) {
  console.error('No Android SDK: set ANDROID_HOME, or put  sdk.dir=C:/path/to/sdk  in android/local.properties');
  process.exit(1);
}
run('npx vite build');
run('npx cap sync android');
run(`${process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'} assembleRelease --console=plain -q`, path.join(root, 'android'));
fs.mkdirSync(path.join(root, 'release'), { recursive: true });
fs.copyFileSync(path.join(root, 'android/app/build/outputs/apk/release/app-release.apk'), path.join(root, 'release/BuyThis.apk'));
console.log(`\nrelease/BuyThis.apk  ${(fs.statSync(path.join(root, 'release/BuyThis.apk')).size / 1e6).toFixed(1)} MB`);
