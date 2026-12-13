# Fotky pro web

Skutečné fotky z výroby se generují z `podklady/fotky/` skriptem `python3 tools/fotky.py` (poté `python3 tools/build.py`,
který doplní AVIF). Seznam, odkud se která fotka bere a kam se na webu vkládá, je v `tools/fotky.py` a `podklady/fotky/README.md`.
**Fotky zaměstnanců se smí zveřejnit jen s jejich souhlasem.**

## Skutečné fotky (z focení, září 2026)

| Soubory v `img/` | Kde je na webu |
|---|---|
| `uvod-900/1536`, `uvod.jpg`, `uvod-m-600` | velká úvodní fotka (rozmazání pod textem je přímo ve fotce) |
| `hlavicka-*` | záhlaví všech podstránek (bez lidí) |
| `pilir-prumysl-*`, `pilir-vyvoj-*` | karty Průmysl a Vývoj na míru, stránky Průmysl, Výzkum a vývoj |
| `produkt-hotgo-*`, `hotgo-1..3-*` | karta Vlastní produkty, stránka Hotová jídla |
| `budova-*` | budova firmy v Kontaktu |
| `kvalita-sledovatelnost-*` | stránka Kvalita a bezpečnost |
| `obor-privatni-znacka-*`, `obor-gastro-a-jidelny-*` | stránky Private label a OEM, Gastro a jídelny |
| `kariera-1..3-*` | pás fotek na stránce Kariéra |

## Zatím ilustrační (generované) fotky

`obor-masny-prumysl`, `obor-pekarstvi`, `obor-snacky-a-pochutiny` (stránky oborů), `pilir-produkty` a `hero-2`
(sortiment). Až budou skutečné fotky, nahraďte je (stejné názvy a rozměry, WebP kvalita ~70).

Popisky obrázků (`alt`) jsou v `tools/build.py` a `tools/i18n_en.py`.
