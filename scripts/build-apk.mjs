import { existsSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const buildType = process.argv[2] || 'debug';
const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const distDir = path.join(rootDir, 'dist');
const isWindows = process.platform === 'win32';
const gradleCommand = isWindows ? '.\\gradlew.bat' : './gradlew';

function printAndroidSetup() {
  console.log(`
Para gerar o APK no Windows você precisa de duas ferramentas:

1) JDK 21 (exigido pelo Capacitor 7)
   - Baixe o "Eclipse Temurin 21" (MSI).
   - Instale e marque a opção para definir JAVA_HOME.
   - No PowerShell, teste com: java -version

2) Android SDK
   - Instale o Android Studio.
   - No instalador, deixe marcado "Android SDK" e "Android SDK Platform-Tools".
   - Abra o Android Studio uma vez e aceite as licenças.
   - No Windows, o SDK normalmente fica em:
     %LOCALAPPDATA%\\Android\\Sdk

3) Variáveis de ambiente
   - Crie a variável ANDROID_HOME apontando para a pasta do SDK.
   - Adicione ao PATH:
     %ANDROID_HOME%\\platform-tools
     %ANDROID_HOME%\\cmdline-tools\\latest\\bin

Depois reinicie o terminal e rode:
   npm run apk:debug
`);
}

function hasJava() {
  const javaHome = process.env.JAVA_HOME;
  const candidates = javaHome ? [path.join(javaHome, 'bin', isWindows ? 'java.exe' : 'java')] : [];
  return candidates.some(existsSync) || spawnSync('java', ['-version'], { shell: true }).status === 0;
}

function getAndroidSdkPath() {
  return process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '';
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: isWindows, ...options });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(androidDir)) {
  console.error('Pasta android/ não encontrada. Rode "npx cap add android" primeiro.');
  process.exit(1);
}

if (!hasJava()) {
  console.error('JDK 17 não encontrado.');
  printAndroidSetup();
  process.exit(1);
}

const androidSdk = getAndroidSdkPath();
if (!androidSdk || !existsSync(androidSdk)) {
  console.error('Android SDK não encontrado em ANDROID_HOME/ANDROID_SDK_ROOT.');
  printAndroidSetup();
  process.exit(1);
}

const localProperties = path.join(androidDir, 'local.properties');
if (!existsSync(localProperties)) {
  writeFileSync(localProperties, `sdk.dir=${androidSdk.replace(/\\/g, '/')}\n`);
}

console.log('Gerando build web...');
run('npm', ['run', 'build'], { cwd: rootDir });
console.log('Sincronizando Capacitor...');
run('npx', ['cap', 'sync', 'android'], { cwd: rootDir });

if (buildType === 'release') {
  const keystorePath = process.env.VORCARO_KEYSTORE_PATH;
  const keystorePassword = process.env.VORCARO_KEYSTORE_PASSWORD;
  const keyAlias = process.env.VORCARO_KEY_ALIAS;
  const keyPassword = process.env.VORCARO_KEY_PASSWORD;

  if (!keystorePath || !keystorePassword || !keyAlias || !keyPassword) {
    console.error(`
Para gerar o APK release assinado, defina estas variáveis no terminal:

  $env:VORCARO_KEYSTORE_PATH="C:\\caminho\\vorcaro.keystore"
  $env:VORCARO_KEYSTORE_PASSWORD="..."
  $env:VORCARO_KEY_ALIAS="..."
  $env:VORCARO_KEY_PASSWORD="..."

Não coloque esses valores em arquivo versionado.
`);
    process.exit(1);
  }

  console.log('Gerando APK release...');
  run(gradleCommand, ['assembleRelease'], { cwd: androidDir });

  mkdirSync(distDir, { recursive: true });
  copyFileSync(
    path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
    path.join(distDir, 'BancoVorcaro-release.apk')
  );
  console.log('APK release gerado em dist/BancoVorcaro-release.apk');
} else {
  console.log('Gerando APK debug...');
  run(gradleCommand, ['assembleDebug'], { cwd: androidDir });

  mkdirSync(distDir, { recursive: true });
  copyFileSync(
    path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
    path.join(distDir, 'BancoVorcaro-debug.apk')
  );
  console.log('APK debug gerado em dist/BancoVorcaro-debug.apk');
}
