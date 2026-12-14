# Dérivation initiale du terrain (jalon 1, décembre 2026)

Scripts Python de recherche, **exécutés une seule fois** pour produire la première version de
`data/scenarios/prokhorovka-1943/terrain.geojson`. Ils ne font pas partie de la chaîne de construction :
depuis, `terrain.geojson` est la source éditable (QGIS, geojson.io), cuite par `npm run bake`.

| Script | Rôle |
|---|---|
| `ov_extract.py`, `ov_places.py` | Extraction Overture Maps 2026-11-18 (données OSM) sur l'emprise, via le miroir S3 officiel (Overpass inaccessible depuis l'environnement) |
| `dem.py` | Mosaïque d'altitude terrarium z13 |
| `tpi.py` | Indice de position topographique : repérage des ravins (balki) |
| `geo_common.py` | Projection équirectangulaire locale et échantillonnage du relief |
| `derive_terrain.py` | Psel, plaine inondable (relief), ruisseaux, voies ferrées, routes, trois balki (fond de vallée et bords à +5 m) |
| `derive_terrain2.py` | Lieux, emprises bâties, bois (brise-vent exclus), cotes, fossé antichar (carte jointe géoréférencée sur la cote 252.2) |
| `derive_terrain3.py` | Ponts, gués, ponts flottants, passages à niveau ; écriture du GeoJSON |
| `plot_terrain.py` | Vérification visuelle |

Dépendances : `pyarrow shapely numpy scipy scikit-image pillow matplotlib`. Le géoréférencement de la carte jointe
(`georef.json`, transformation affine sur six villages, résidus de 60 à 590 m : la carte est schématique) a été fait
de façon interactive ; seule la forme du fossé antichar en a été tirée, recalée sur la position réelle de la cote 252.2.
