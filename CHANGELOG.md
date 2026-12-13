# Changelog

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [0.1.0] - 2026-12-13

Primeira versão instalável do **WaveGram** — gerador de audiogramas
(áudio + imagem + animação) para YouTube e TikTok, multiplataforma
(Windows, macOS ARM e Linux).

### Novidades

- Preview em tempo real com estilos de visualizador: barras, onda/circular,
  círculo, linha e pontos.
- Formatos de saída 16:9, 9:16 e 1:1, com ou sem blur de fundo.
- Texto sobre o vídeo, imagem de fundo e logo/marca d'água configuráveis.
- Corte de áudio, presets de estilo e barra de progresso.
- Exportação MP4 via FFmpeg embarcado (binário por plataforma), com
  aceleração por GPU quando disponível (NVENC/AMF/VideoToolbox) e fallback
  para software.
- Legendas: importação de arquivo `.srt`, transcrição via API
  (Whisper) ou via Whisper CLI local (`whisper`/`whisper-cli` no sistema).
- Projetos salvos em arquivo `.wavegram.json` (salvar/abrir, com reidratação
  da imagem/logo).
- Fila de exportação em lote para vários áudios.

### Instalação

- **Windows (x64):** `WaveGram-0.1.0-win-x64.exe` — instalador NSIS.
  Sem assinatura digital: o SmartScreen pode exibir um aviso ("Mais
  informações" → "Executar assim mesmo").
- **macOS (Apple Silicon/arm64):** `WaveGram-0.1.0-macos-arm64.dmg` —
  apenas para Macs com chip Apple (M1 ou superior); Macs Intel não são
  suportados nesta versão. Sem notarização: se o macOS bloquear com
  "app danificado", rode `xattr -cr /Applications/WaveGram.app` no Terminal
  e abra o app novamente.
- **Linux (x64):** `WaveGram-0.1.0-linux-x64.AppImage` (portável, só tornar
  executável), `WaveGram-0.1.0-linux-x64.deb` (Debian/Ubuntu e derivados) ou
  `WaveGram-0.1.0-linux-x64.rpm` (Fedora/RHEL e derivados).

### Notas

- Sem auto-update nesta versão: a atualização é manual, baixando o
  instalador da nova versão.
- A transcrição local de legendas exige o Whisper CLI instalado no sistema;
  sem ele, use a importação de `.srt` ou o modo API.
- Os checksums SHA-256 de todos os instaladores estão no arquivo
  `SHA256SUMS.txt` anexado à release.

[Não lançado]: https://github.com/heltonss/wavegram-app/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/heltonss/wavegram-app/releases/tag/v0.1.0
