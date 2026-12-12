# Soubory ke stažení

Sem patří dokumenty, které se na webu nabízejí ke stažení (stránka Ke stažení): katalog, certifikáty, specifikace, alergenová tabulka.

1. Nahrajte soubor sem (např. `katalog-produktu.pdf`).
2. V `assets/ke-stazeni.json` doplňte u příslušné položky název souboru do pole `"soubor"`.
3. Spusťte `python3 tools/build.py` – na stránce se objeví tlačítko Stáhnout s typem a velikostí souboru.

Dokud je pole `"soubor"` prázdné, stránka ukazuje „Připravujeme“ a tlačítko pro vyžádání dokumentu e-mailem.
