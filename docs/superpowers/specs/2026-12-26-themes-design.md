# Themes, fonts and settings

**Status:** built on 27 December 2026, in 4.1.0. The owner kept Painted, Round and Clean, dropped Poster and Chalk for Arial, Segoe and Easy to read, and wanted the box or list button on Home. Slate's font became Clean.

Why: some players find the matchbox colours too bold, and don't like the lettering. The owner likes the colours, so every player chooses. Three themes in total, done as carefully as the redesign.

## A material for each theme (4.12.0)

On 30 December 2026 the owner said Slate and Kulfi lacked the polish and wow of the default. They were right: both were Matchbox with other colours. A theme is now a material, with its own corners, edges, light, page and ornament. The colours below are the old ones; `web/app/themes.css` has today's.

- **Matchbox:** printed card. Ink outlines, a double line, flat colour. Unchanged, to the pixel.
- **Kulfi:** ice cream. Rose, mango, pista, mint, blueberry and jamun, a glossy light from the top left, cream dripping over the label, sprinkles on the page, white edges with a soft shadow in place of outlines, plump raspberry buttons.
- **Slate:** Bidri, the metalwork of Bidar: brass laid into black. Jewel enamel labels lit from the middle, brass frames with leaves in the corners, a faint inlay pattern on the page, a glow around whoever's turn it is.

## Themes

- **Matchbox:** today's colours, unchanged.
- **Kulfi:** soft and light. Plum ink `#40365a` on pale pages, paper `#fffefb`, main button `#55467e`, outlines `#6d6190`. In play the page is the pale field, not the label.
- **Slate:** dark and quiet. Chalk `#ece6d8` on `#2f363d`, main button `#e3bd68` with dark text `#1d2227`, outlines `#7b838b`. Surfaces go dark; drawings, cards and pieces stay light objects lying on them.

| Kulfi | Label | Page |
| --- | --- | --- |
| red | `#f4c3c4` | `#fbe9e8` |
| gold | `#f8dc9c` | `#fdf3da` |
| teal | `#b9dfd4` | `#e5f4ef` |
| navy | `#c3d2ef` | `#e8eef9` |
| rani | `#e2c8ea` | `#f5eaf8` |
| leaf | `#cde0b0` | `#eef5e2` |

| Slate | Label | Page |
| --- | --- | --- |
| red | `#5b3535` | `#2b2122` |
| gold | `#584a2c` | `#28251d` |
| teal | `#2f4f50` | `#1c2627` |
| navy | `#363c5c` | `#1f2230` |
| rani | `#54354b` | `#2a2028` |
| leaf | `#384c37` | `#1f271f` |

Colours written out in files today, and what they become. Kulfi: `#1c1336` to `#40365a`, `#fffdf5` to `#fffefb`, `#ffb81c` to `#f3c45f`, `#cf2a1a` to `#b8485a`, `#1f7a35` to `#3f7d52`, `#23236b` to `#4a5a94`, `#00706d` to `#3b7f7c`, `#c4156b` to `#a8517f`, `#e9c78f` to `#f3e2c6`, `#c99c5b` to `#dcc49b`, `#f3ead6` to `#f7f2ea`, `#efe3cb` to `#f3ecdf`, `#ddd2bd` to `#e6ded1`, `#a89f93` to `#b3aabb`, `#5d5470` to `#6a6080`, `#5b5268` to `#6a6080`, `#6b6179` to `#756b88`, `#cfc4ae` to `#d8d0c4`, `#ffe7ac` to `#fbecc6`, `#e03a3e` to `#dd6b72`, `#1e9e57` to `#56ab7f`, `#f5b800` to `#efc04c`, `#2563e0` to `#6590dc`, `#8b45c7` to `#a27fd0`, `#f0781e` to `#ea9a63`, `#d6467f` to `#dc82a8`, `#0b7285` to `#4f97a3`, `#5c940d` to `#8aac55`, `#8d5a3b` to `#a98268`.

Slate: `#1c1336` to `#ece6d8`, `#fffdf5` to `#2f363d`, `#ffb81c` to `#e3bd68`, `#cf2a1a` to `#e0897e`, `#1f7a35` to `#6fae7e`, `#23236b` to `#8c9ad6`, `#00706d` to `#6fb3ae`, `#c4156b` to `#d07aa6`, `#e9c78f` to `#262c32`, `#c99c5b` to `#3b434b`, `#f3ead6` to `#383f47`, `#efe3cb` to `#3a4149`, `#ddd2bd` to `#4a515a`, `#a89f93` to `#6d747c`, `#5d5470` to `#b3b0a8`, `#5b5268` to `#b3b0a8`, `#6b6179` to `#a5a39c`, `#cfc4ae` to `#565d66`, `#ffe7ac` to `#5a5038`, `#e03a3e` to `#d0605f`, `#1e9e57` to `#5ba97a`, `#f5b800` to `#dcb557`, `#2563e0` to `#6b93dc`, `#8b45c7` to `#a083cc`, `#f0781e` to `#d98a55`, `#d6467f` to `#cf7da0`, `#0b7285` to `#5a9caa`, `#5c940d` to `#88a65a`, `#8d5a3b` to `#a5826a`, `#ffffff` to `#ece6d8`, `#fdecb3` to `#4b4530`, `#fbd5d4` to `#4d3737`, `#d4e1fa` to `#34405a`, `#cfeedb` to `#334a3e`.

## Fonts

Each theme has its own, and a player can pick another: Painted (Shrikhand, today), Round (Baloo 2, for Kulfi), Poster (Rozha One), Chalk (Kalam, for Slate), Clean (Poppins). The files must be hosted here, like today's.

## Settings page

A button next to the sound switch on Home; "Join a game" becomes "Join" to make room. Theme, font, colours (each game its own, or one for all), Home as a box or a list (phones only), sound. It changes this device only, at once, and there is no save button. Each big screen has its own look.

## What the mockups taught

- More than 450 colours are written straight into files. They must become names first (text on page, text on gold, outline), or a theme will miss some.
- A QR code always stays dark on light, in every theme.
- Text on gold is always dark. In Slate, `--ink` is light, so gold needs a text colour of its own.
- The phone's bars and the opening screen must follow the theme from the first moment.
- Main text pairs measure 5.6 to 12.7 against their background.
