# Banco Vorcaro

Simulação educacional de banco digital, com PWA instalável e APK Android via Capacitor.

> **Importante:** o app é uma simulação. Nenhum valor, saldo, Pix, boleto, empréstimo ou seguro é real.

## Arquivos principais

- `index.html`: interface única do app.
- `js/app.js`: lógica de todas as telas.
- `js/utils.js`: regras puras de valores, validações e formatação.
- `css/tailwind.css`: CSS fonte. `css/style.css` é gerado pelo Tailwind.
- `public/`: manifest, service worker, ícones e telas de splash.
- `vercel.json`: configuração de build e cache para publicar na Vercel.
- `android/`: projeto nativo Android gerado pelo Capacitor (opcional, para APK).

## Comandos

```bash
npm install
npm run dev
```

Build web/PWA:

```bash
npm run build
npm run preview
```

Sincronizar e gerar APK:

```bash
npm run build
npx cap sync android
npm run apk:debug
```

Gerar recursos nativos Android:

```bash
npm run assets:android
```

O APK debug fica em `dist/BancoVorcaro-debug.apk`.

## Testes

```bash
npm test
```

## Publicar o PWA

1. Envie o código para o GitHub (sem `node_modules`, `dist` e `.env`).
2. Na Vercel, importe o repositório: o `vercel.json` já define o build (`npm run build`) e a pasta de saída (`dist`).
3. No iPhone, abra no Safari e use **Compartilhar > Adicionar à Tela de Início**.
4. No Android, use o botão **Instalar app** ou o banner do app.

## Gerar APK no Windows

É necessário instalar:

1. **JDK 17** — por exemplo, Eclipse Temurin 17 ou Microsoft OpenJDK 17.
2. **Android Studio** — durante a instalação, mantenha **Android SDK** e **Platform-Tools** marcados.
3. Criar a variável `ANDROID_HOME` apontando para o SDK, normalmente:
   `%LOCALAPPDATA%\Android\Sdk`.
4. Adicionar ao PATH:
   `%ANDROID_HOME%\platform-tools`
   `%ANDROID_HOME%\cmdline-tools\latest\bin`

Depois reinicie o terminal e rode:

```bash
npm run apk:debug
```

Sem Android Studio, é possível usar o workflow `.github/workflows/build-apk.yml` para compilar o APK automaticamente no GitHub Actions.

## Versão release assinada

Crie uma keystore fora do repositório:

```bash
keytool -genkeypair -v -keystore C:\caminho\vorcaro.keystore -alias vorcaro -keyalg RSA -keysize 2048 -validity 10000
```

No PowerShell:

```powershell
$env:VORCARO_KEYSTORE_PATH="C:\caminho\vorcaro.keystore"
$env:VORCARO_KEYSTORE_PASSWORD="sua-senha"
$env:VORCARO_KEY_ALIAS="vorcaro"
$env:VORCARO_KEY_PASSWORD="sua-senha"
npm run apk:release
```

Não coloque senhas nem o arquivo `.keystore` no repositório.

## IA opcional

O app funciona offline com respostas locais. Para usar um assistente por backend, defina `VITE_AI_PROXY_URL` no arquivo `.env`.

Não coloque chaves de API dentro do app.

## Limitações conhecidas

- Os dados ficam apenas no `localStorage` do dispositivo.
- A senha é salva como hash SHA-256 com salt. Isso é suficiente para a demonstração, mas não substitui autenticação real.
- A versão iPhone nativa exige Mac, Xcode e conta Apple Developer. O caminho recomendado é o PWA.
