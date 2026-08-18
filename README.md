# Game Publisher

Game Publisher is an interactive Node.js tool that watches a local asset folder, uploads new files to multiple FTPS servers, and coordinates a safe download-edit-upload workflow for `style-games.css`.

## Features

- Watches for new assets with `chokidar` and waits until file copies finish.
- Preserves each asset's relative directory structure on the remote servers.
- Requests confirmation before any upload.
- Uploads to servers sequentially and stops if one fails.
- Downloads and validates each server's CSS after successful asset publishing.
- Creates timestamped CSS backups before replacing local copies.
- Opens downloaded CSS files in VS Code for manual editing.
- Detects CSS edits and asks before uploading them atomically.
- Writes structured console and file logs with Winston.

## Requirements

- Node.js 20 or newer
- npm
- Access to one or more FTPS servers
- Optional: VS Code's `code` command available on `PATH`

## Installation

```bash
git clone <your-repository-url>
cd game-publisher
npm ci
```

Copy the environment template and enter the FTPS credentials:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env` instead. The `.env` file is ignored by Git and must never be committed.

## Configuration

Edit [`config/servers.json`](config/servers.json) to define the watched directory, server names, remote asset directories, and remote CSS files. Credentials are referenced by environment-variable name and stay in `.env`.

```json
{
  "watchFolder": "./casino-games",
  "servers": [
    {
      "name": "FTP1",
      "hostEnv": "FTP1_HOST",
      "userEnv": "FTP1_USER",
      "passwordEnv": "FTP1_PASSWORD",
      "remotePath": "/path/to/images/",
      "cssRemotePath": "/path/to/style-games.css"
    }
  ]
}
```

Set `WATCH_FOLDER` in `.env` to override `watchFolder` without changing committed configuration. Relative paths are resolved from the project directory.

The checked-in configuration contains two sample server entries. Remove unused entries or add credentials for every configured server before starting the app.

## Usage

```bash
npm start
```

For development with automatic restarts:

```bash
npm run dev
```

Given this local file:

```text
casino-games/
└── bgaming/
    └── Yokai.jpg
```

the uploaded relative path is `bgaming/Yokai.jpg`. Once all asset uploads succeed, the app downloads each server's CSS into `downloads/`, creates backups under `downloads/backups/`, and opens the successful downloads in VS Code. Saving either managed CSS file triggers a confirmation prompt before both server copies are uploaded.

## Commands

| Command | Description |
| --- | --- |
| `npm start` | Start the interactive watchers |
| `npm run dev` | Start with Nodemon |
| `npm run check` | Check JavaScript syntax |
| `npm test` | Run the current validation suite |

## Project structure

```text
config/                 Server and remote-path configuration
src/index.js            Application entry point and workflow coordination
src/ftp/                FTPS upload/download operations
src/watchers/           Asset and CSS filesystem watchers
src/ui/                 Console prompts, banner, and status output
downloads/              Runtime CSS files and backups (ignored by Git)
logs/                   Runtime logs (ignored by Git)
```

## Security notes

- Never commit `.env`, logs, downloaded production CSS, or backups.
- The current FTPS client sets `rejectUnauthorized: false` to support self-signed certificates. This disables certificate verification and can expose connections to man-in-the-middle attacks. Use trusted certificates and enable verification before using the tool in an untrusted network.
- Uploads modify remote production files. Review the console prompt and CSS backups before approving them.

## Troubleshooting

- **Watched folder not found:** create it or set `WATCH_FOLDER` to an existing absolute path.
- **Missing FTP credentials:** make sure every configured server has matching host, user, and password variables in `.env`.
- **FTPS connection failure:** verify credentials, firewall rules, passive-mode support, and TLS support.
- **VS Code does not open:** install the `code` shell command or open the files in `downloads/` manually.
- **A later server is skipped:** uploads are intentionally sequential; a failure stops the remaining servers.

Logs are written to `logs/combined.log` and `logs/error.log` and are also shown in the console outside production mode.

## License

Licensed under the [ISC License](LICENSE).
