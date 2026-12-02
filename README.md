# skovapps.dk

En simpel, statisk hjemmeside til skovapps.dk: forside med topbillede, 4–8 projekter, Lyd & Galleri og tekstsider (Om mig, Kontakt).
Ingen PHP, ingen database, ingen eksterne skrifttyper. Alt indhold ligger i **`site.json`** og rettes på redigeringssiden.

Bygget på guiderne fra `pelovskov/mguide` (uden kortet). Farverne er paletten **Vinter** fra byggerne i `pelovskov/clcode` (den frie udgave).

**Læsehjælp som i byggerne:** Øverst til højre er der knapperne **-A** / **+A** (skriftstørrelse 0,85–1,7 i trin af 0,1) og en måne/sol til lys og mørk baggrund.
Uden et valg følger siden computerens eller telefonens indstilling. Den besøgendes valg huskes i browseren.

## Mappestruktur

```
index.html            Forsiden – rør den ikke, indholdet ligger i site.json
site.json             Alt indhold: tekster, farver, projekter, links og sider
app/
  site.css, site.js     Forsiden
  markdown.js           Markdown → HTML
  editor.html/.js/.css  Redigeringssiden
projekter/            Projekternes sider, lavet i Sidebyggeren (og evt. Album, Mediekort …)
```

## Sådan lægges siden op

1. Upload `index.html`, `site.json`, `app/` og `projekter/` til roden af webhotellet.
2. Siden skal åbnes via webserveren (ikke ved at dobbeltklikke på filen), fordi den henter `site.json`.

## Projekterne

Hvert projekt vises som en flise med titel og **+**. Klikker man på **+** (eller titlen), foldes flisen ud med billede og beskrivelse,
og hele den udfoldede flise er et link til projektets side. Kun én flise er åben ad gangen.

Projektets side laves i **Sidebyggeren** fra den frie udgave (`clcode/fri/side-bygger.html`) med temaet **Vinter**, så den passer til forsiden.
Gem filen fra byggeren, læg den i `projekter/` (fx `projekter/fotosafari.html`), og skriv adressen i projektets felt *Link til projektets side*.

Links til sider på samme webhotel får automatisk `?hjem=…` på (byggerstandardens afsnit 5.3), så **Hjem**-knappen på projektets side fører tilbage til projekterne på forsiden.
Det kan slås fra for det enkelte projekt.

## Redigeringssiden

Åbn `https://skovapps.dk/app/editor.html`.

- Henter `site.json` fra serveren (eller **Åbn site.json fra computer**).
- Faner: Generelt (navn, logo, farver, footer), Forside (topbillede, genvejskort), Projekter, Menu & sider, Lyd & Galleri.
- **Forhåndsvis** viser siden med dine ændringer, før de er uploadet.
- **Gem site.json** henter filen ned – upload den derefter til roden af webhotellet. (Ctrl/Cmd+S gemmer også.)

Redigeringssiden skriver intet på serveren, og ugemte ændringer gemmes som kladde i browseren.
Den kræver derfor ikke login – men læg evt. `app/editor.*` bag en beskyttet mappe, hvis du ikke vil have den synlig.

Direkte links (fx til QR-koder): `…/#projekter`, `#medier`, `#om`, `#kontakt`.

## Formatering af tekst (Markdown)

Projekternes beskrivelse, projekt-introen og tekstsiderne skrives i Markdown. Redigeringssiden har knapper til det hele og viser løbende resultatet.

| Skriv | Bliver til |
|---|---|
| `**fed**` | **fed** |
| `*kursiv*` | *kursiv* |
| `## Overskrift` | Overskrift |
| `- punkt` | punktliste |
| `> tekst` | fremhævet boks |
| `[linktekst](https://...)` | link |
| `![billedtekst](https://...jpg)` | billede |

Links i en projektbeskrivelse vises som almindelig tekst, fordi hele flisen allerede er et link.

## site.json

| Felt | Indhold |
|---|---|
| `navn`, `sideTitel`, `beskrivelse` | Sitets navn, fanens titel og beskrivelsen til søgemaskiner |
| `logo` | `bogstav` i firkanten, `tekst` + `fremhaevet` (fx "skovapps" + ".dk") |
| `farver` | `primaer`, `primaerMoerk`, `is`, `moerk`, `info`, `medier`, `projekter` (standard: Vinter) |
| `menu` | `{ "tekst": "...", "aabn": "om" }` – `aabn` kan være `projekter`, `medier` eller id på en side |
| `hero` | `billede` (URL, valgfri), `overskrift`, `fremhaevet`, `tekst` |
| `genvej` | Valgfrit tredje kort: `titel`, `tekst`, `knap`, `aabn` |
| `projekter` | `titel`, `tekst`, `knap` (kortet), `sektionsTitel`, `intro` og `punkter` |
| `projekter.punkter` | `titel`, `undertitel`, `url`, `billede`, `billedtekst`, `beskrivelse` (Markdown), `knap`, `nyFane`, `hjem` (`false` = intet `?hjem=`) |
| `medier` | `titel`, `tekst`, `knap`, `vinduesTitel`, `links` (`type`, `titel`, `tekst`, `url`, `knap`, `farve`, `nyFane`) |
| `sider` | `{ "id", "titel", "indhold" }` – indhold i Markdown |
| `footer` | `linje1`, `linje2` |

## Sikkerhed

- Tekst vises som ren tekst; Markdown-felter må ikke indeholde HTML, og links tillades kun som `http(s)`, `mailto` og `tel`.
- Læg aldrig nøgler eller kodeord i repoet.
