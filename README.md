# Forwarder Maker for RetroArch (Nintendo Switch)

A homebrew app that makes home screen shortcuts which open a game directly in RetroArch.
It runs on the console, with no PC needed. A shortcut holds only the core and ROM paths, never the game.

## Features
- Scans any folder for games and picks an installed core
- Creates one shortcut or many at once, after a review screen
- Custom art from your SD card, RetroArch box art, or SteamGridDB
- Touch and button controls

## Warning
Installing forwarders can get your console banned. Use an emuMMC with Nintendo's servers blocked.
You use this at your own risk. No games, keys or Nintendo files are included.

## Requirements
- Atmosphere with signature patches
- RetroArch cores in `sdmc:/retroarch/cores/`
- Your own games, ideally in folders named per system (`gba`, `snes`, `psx`, ...)

## Install
1. [Download `forwarder-maker.nro`](https://github.com/Zain-Abbar/retroarch-forwarder-maker/releases/latest/download/forwarder-maker.nro) and copy it to `sdmc:/switch/`.
2. Open the Homebrew Menu by holding R while starting a game (not from the Album).
3. Tap games to tick them, press R to review, then X to install.

Press L to choose your games folder and ZR to change a game's picture.
SteamGridDB needs your own API key; press ZR on a game to add it.

To remove a shortcut, delete it from the home screen. Moving or renaming a ROM or core breaks its shortcut.

## Build
    npm install
    npm test
    npm run nro

## Credits and licence
GPL-2.0, see `LICENSE`.
- [switch-nsp-forwarder](https://github.com/TooTallNate/switch-nsp-forwarder) by TooTallNate (MIT): forwarder stub, packaging and key handling
- [hacBrewPack](https://github.com/TooTallNate/hacBrewPack) (GPL-2.0): `romfs/hacbrewpack.wasm` is this, compiled to WebAssembly
- [nx.js](https://github.com/TooTallNate/nx.js) by TooTallNate (MIT): runtime and title installer

Not affiliated with Nintendo, Libretro/RetroArch or SteamGridDB.
