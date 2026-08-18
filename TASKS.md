# Tasks

## Objetivo General

Crear un programa Node.js que monitoree imagenes nuevas, las suba por FTPS a los servidores configurados y permita editar/subir `style-games.css` manualmente sin tocar CMS.

## Criterios de Aceptacion - Imagenes

- [x] Detecta imagenes nuevas en la carpeta configurada.
- [x] Usa `awaitWriteFinish` para esperar a que termine la escritura del archivo.
- [x] Excluye `Thumbs.db`, `desktop.ini`, `.DS_Store`, `.tmp` y `.crdownload`.
- [x] Obtiene la brand desde la carpeta padre directa del archivo.
- [x] Construye correctamente la ruta remota con separadores FTP.
- [x] Pide confirmacion antes de ejecutar FTP1.
- [x] Si el usuario aprueba, sube el archivo a FTP1 y luego FTP2.
- [x] Si FTP1 falla, no continua con FTP2.
- [x] Usa FTPS/TLS con `secure: true`.
- [x] No elimina archivos locales.
- [x] Registra exitos y errores.
- [x] Mantiene el proceso en ejecucion.

## Criterios de Aceptacion - CSS Manual

- [x] Descarga `style-games.css` desde FTP1 despues de subir imagen a FTP1 y FTP2.
- [x] Descarga `style-games.css` desde FTP2 despues de subir imagen a FTP1 y FTP2.
- [x] Guarda los CSS en `downloads/ftp1-style-games.css` y `downloads/ftp2-style-games.css`.
- [x] Crea `downloads/` si no existe.
- [x] Abre ambos CSS en VS Code usando el comando `code`.
- [x] Monitorea `downloads/`.
- [x] Detecta cambios guardados en `ftp1-style-games.css` y `ftp2-style-games.css`.
- [x] Pregunta `Subir los cambios de CSS? (s/n)` antes de subir CSS editado.
- [x] Si responde `s`, sube cada CSS editado a su servidor.
- [x] Si responde `n`, no sube nada.
- [x] Usa `cssRemotePath` desde `config/servers.json`.
- [x] No toca CMS.
- [x] No modifica CSS automaticamente.
- [x] Ignora cambios internos generados por la descarga automatica de CSS.

## Criterios de Aceptacion - Consola

- [x] Centraliza el banner y la salida inicial en `src/ui/banner.js`.
- [x] Muestra carpetas monitoreadas, servidores, estado `Observando...` y salida con Ctrl+C.
- [x] Usa una cola centralizada para preguntas de consola.
- [x] Evita que dos `rl.question` se crucen.
- [x] Usa prompts ASCII para evitar mojibake.
- [x] Mantiene el resumen visual de cargas en `src/ui/progress.js`.

## Archivos

- [x] `src/watchers/watch-images.js`
- [x] `src/watchers/watch-css.js`
- [x] `src/ftp/ftp.js`
- [x] `src/ftp/download-css.js`
- [x] `src/ftp/upload-css.js`
- [x] `src/ui/banner.js`
- [x] `src/ui/prompts.js`
- [x] `src/ui/progress.js`
- [x] `src/index.js`
- [x] `config/servers.json`
- [x] `downloads/`

## Ejemplo

Archivo local:

```text
C:\example\game-assets\sample-brand\sample-game.jpg
```

Resultado esperado:

```text
brand = sample-brand
remotePath = /public/assets/games/sample-brand/sample-game.jpg
```

CSS local:

```text
downloads/ftp1-style-games.css
downloads/ftp2-style-games.css
```

CSS remoto:

```text
/public/css/style-games.css
```

## Comandos

```bash
npm start
npm run dev
```
