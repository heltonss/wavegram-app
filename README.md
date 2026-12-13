# WaveGram

Gerador de audiogramas (áudio + imagem + animação) para YouTube e TikTok.
App desktop multiplataforma (Windows, macOS e Linux) construído com
Electron + React + FFmpeg.

## Instalação

Baixe o instalador da sua plataforma na
[**página de releases**](https://github.com/heltonss/wavegram-app/releases)
e confira o checksum no `SHA256SUMS.txt` anexado:

| Plataforma | Arquivo | Observação |
|---|---|---|
| Windows (x64) | `WaveGram-<versão>-win-x64.exe` | Instalador NSIS. Sem assinatura: confirme "Mais informações → Executar assim mesmo" no SmartScreen |
| macOS (Apple Silicon) | `WaveGram-<versão>-macos-arm64.dmg` | Só chips Apple (M1+). Sem notarização: se bloquear, rode `xattr -cr /Applications/WaveGram.app` |
| Linux (x64) | `WaveGram-<versão>-linux-x64.AppImage` | Portável: `chmod +x` e executar |
| Linux (x64) | `WaveGram-<versão>-linux-x64.deb` | Debian/Ubuntu e derivados: `sudo apt install ./arquivo.deb` |
| Linux (x64) | `WaveGram-<versão>-linux-x64.rpm` | Fedora/RHEL e derivados: `sudo dnf install ./arquivo.rpm` |

> Versões sem auto-update: para atualizar, baixe o instalador da nova
> versão na página de releases.

## Funcionalidades

- Visualizadores animados: barras, onda, círculo, linha e pontos, com
  preview em tempo real.
- Formatos 16:9, 9:16 e 1:1 (com/sem blur), texto, logo/marca d'água e
  presets.
- Exportação MP4 via FFmpeg embarcado, com aceleração por GPU quando
  disponível (NVENC/AMF/VideoToolbox).
- Legendas via arquivo `.srt`, API Whisper ou Whisper CLI local (este
  último precisa estar instalado no sistema).
- Projetos salvos (`.wavegram.json`) e fila de exportação em lote.

## Desenvolvimento

Requisitos: Node.js 22+.

```bash
npm install
npm run dev        # Vite (5173) + Electron em modo dev
npm run build      # typecheck + build web (dist/)
npm run start      # build web + abre o Electron
```

### Gerar instaladores localmente

```bash
npm run dist:win    # Windows NSIS (.exe) — requer Windows/Wine
npm run dist:mac    # macOS DMG arm64 — requer macOS
npm run dist:linux  # Linux AppImage + .deb + .rpm
```

Os instaladores de todas as plataformas são gerados automaticamente pelo
GitHub Actions a partir da tag `v*` — veja `.github/workflows/release.yml`.

## Release

1. Atualize a versão no `package.json` e documente em `CHANGELOG.md`.
2. Commit: `chore(release): vX.Y.Z`.
3. Tag anotada: `git tag -a vX.Y.Z -m "Release X.Y.Z"` e `git push origin vX.Y.Z`.
4. O workflow constrói os instaladores e cria a release como **draft**;
   revise os assets e publique.

## Licença

Uso pessoal. (Defina a licença do projeto antes da primeira distribuição pública.)
