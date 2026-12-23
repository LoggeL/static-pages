// Erzeugt von bauen.py, nicht von Hand ändern.
window.DATEN = {
 "modell_freigegeben": true,
 "aufbau": {
  "breite_heute": 320,
  "faecher": 6,
  "raster": 50.0,
  "licht": 43.2,
  "tiefe": 236.0,
  "auflage_z": 28.0,
  "geraet_vorn_y": -4.0,
  "faecher_je_segment": 3,
  "kabelreserve": 300.0,
  "zwischen": 38.4,
  "rand": 12.0
 },
 "geraete": [
  {
   "id": "x230",
   "name": "ThinkPad X230",
   "fach": 1,
   "lang": 305,
   "kurz": 230,
   "dicke": 31,
   "scharnier": "oben",
   "vorn": "linke Seite",
   "luft": "Auslass hinten und links, bei Scharnier oben frei",
   "messen": "Tiefe und Dicke mit 9-Zellen-Akku",
   "guete": "s",
   "gewicht_g": 1650,
   "portseite": "links",
   "lade": {
    "typ": "Rundstecker",
    "art": "Rundstecker 7,9 x 5,5 mm, 20 V, 65 W",
    "ort": "Scharnierkante, zeigt nach oben",
    "tol": 8,
    "kante": "scharnier",
    "ab_vorn": 64
   },
   "dock": null,
   "farbe": "#2b2c30",
   "akku": 23,
   "x": 25.0,
   "z": 29.5,
   "filz": 3.0,
   "adapter": null,
   "zuschlag": 0.0,
   "rest": 1.4
  },
  {
   "id": "e6510",
   "name": "Latitude E6510",
   "fach": 2,
   "lang": 374.3,
   "kurz": 253.3,
   "dicke": 33.3,
   "scharnier": "oben",
   "vorn": "linke Seite",
   "luft": "Auslass Mitte linke Seite, zeigt nach vorn, frei halten",
   "messen": "Akkutyp, Tiefe, dickste Stelle",
   "guete": "h",
   "gewicht_g": 2510,
   "portseite": "links",
   "lade": {
    "typ": "Rundstecker",
    "art": "Rundstecker 7,4 x 5,0 mm mit Dell-ID-Stift, 19,5 V, 90 W",
    "ort": "Scharnierkante, zeigt nach oben",
    "tol": 10,
    "kante": "scharnier",
    "ab_vorn": 10
   },
   "dock": null,
   "farbe": "#34363b",
   "deckel": "#8d9299",
   "x": 75.0,
   "z": 29.5,
   "filz": 1.0,
   "adapter": null,
   "zuschlag": 2.0,
   "rest": 1.1
  },
  {
   "id": "e15",
   "name": "ThinkPad E15 Gen 3",
   "fach": 3,
   "lang": 365,
   "kurz": 240,
   "dicke": 18.9,
   "scharnier": "unten",
   "vorn": "linke Seite",
   "luft": "vermutlich Auslass am Scharnier, unten freihalten",
   "messen": "Dicke über dem hinteren Fuß, evtl. 4 bis 6 mm mehr",
   "guete": "h",
   "gewicht_g": 1700,
   "portseite": "links",
   "lade": {
    "typ": "USB-C",
    "art": "USB-C PD, 65 W",
    "ort": "Portseite",
    "tol": 5,
    "abstand": 32
   },
   "dock": {
    "abstand": 32
   },
   "farbe": "#2b2c30",
   "rolle": "künftiger Server",
   "usbc": 1,
   "x": 125.0,
   "z": 31.9,
   "filz": 1.5,
   "adapter": "eigen",
   "zuschlag": 2.0,
   "rest": 1.5
  },
  {
   "id": "surface",
   "name": "Surface Pro 7",
   "fach": 4,
   "lang": 295,
   "kurz": 205,
   "dicke": 13.5,
   "scharnier": "unten",
   "vorn": "rechte Seite",
   "luft": "i3/i5 lüfterlos",
   "messen": "mit oder ohne Type Cover (ohne: 292 x 201 x 8,5)",
   "guete": "s",
   "gewicht_g": 1090,
   "portseite": "rechts",
   "lade": {
    "typ": "USB-C",
    "art": "USB-C PD, 60 W",
    "ort": "Portseite",
    "tol": 10,
    "abstand": 52
   },
   "dock": {
    "abstand": 52
   },
   "farbe": "#a9adb2",
   "rolle": "Server",
   "tablet": true,
   "usbc": 1,
   "tipp": "Soll der USB-C-Port frei bleiben, über Surface Connect laden.",
   "x": 167.1,
   "z": 31.9,
   "filz": 1.5,
   "adapter": "duo",
   "zuschlag": 0.0,
   "rest": 1.5
  },
  {
   "id": "ipad",
   "name": "iPad Pro 12,9 (2018)",
   "fach": 4,
   "lang": 280.6,
   "kurz": 214.9,
   "dicke": 5.9,
   "scharnier": "unten",
   "vorn": "Seite mit USB-C",
   "luft": "lüfterlos",
   "messen": "Hülle ja oder nein, Kamerabuckel",
   "guete": "h",
   "gewicht_g": 630,
   "portseite": "rechts",
   "lade": {
    "typ": "USB-C",
    "art": "USB-C, 18 W",
    "ort": "Mitte der kurzen Seite",
    "tol": 3,
    "abstand": 107
   },
   "dock": {
    "abstand": 107
   },
   "farbe": "#6f7378",
   "tablet": true,
   "usbc": 1,
   "x": 186.7,
   "z": 31.9,
   "filz": 1.5,
   "adapter": "duo",
   "zuschlag": 0.0,
   "rest": 1.5
  },
  {
   "id": "probook",
   "name": "ProBook 14 Zoll",
   "fach": 5,
   "lang": 321.9,
   "kurz": 224.4,
   "dicke": 19.9,
   "scharnier": "unten",
   "vorn": "rechte Seite",
   "luft": "nicht belegt, unten freihalten",
   "messen": "Generation: Rundbuchse vorhanden = G8 bis G10, keine = G11",
   "guete": "h",
   "gewicht_g": 1400,
   "portseite": "rechts",
   "lade": {
    "typ": "USB-C",
    "art": "USB-C PD, 65 W",
    "ort": "Portseite",
    "tol": 10,
    "abstand": 38
   },
   "dock": {
    "abstand": 38
   },
   "farbe": "#b9bdc1",
   "rolle": "Arbeit",
   "varianten": [
    {
     "id": "g8",
     "name": "G8/G9",
     "vorn": "rechte Seite",
     "usbc": 1,
     "tipp": "Mit dem HP-Netzteil an der runden Buchse bleibt USB-C für das Dock frei.",
     "portseite": "rechts",
     "dock": {
      "abstand": 38
     }
    },
    {
     "id": "g10",
     "name": "G10",
     "vorn": "rechte Seite",
     "usbc": 2,
     "tipp": "",
     "portseite": "rechts",
     "dock": {
      "abstand": 53
     }
    },
    {
     "id": "g11",
     "name": "G11",
     "vorn": "linke Seite",
     "usbc": 2,
     "tipp": "",
     "portseite": "links",
     "dock": {
      "abstand": 53
     }
    }
   ],
   "usbc": 1,
   "tipp": "Mit dem HP-Netzteil an der runden Buchse bleibt USB-C für das Dock frei.",
   "x": 225.0,
   "z": 31.9,
   "filz": 1.5,
   "adapter": "eigen",
   "zuschlag": 2.0,
   "rest": 1.5
  },
  {
   "id": "e16",
   "name": "ThinkPad E16 Gen 3",
   "fach": 6,
   "lang": 356,
   "kurz": 249,
   "dicke": 21.95,
   "scharnier": "unten",
   "vorn": "linke Seite",
   "luft": "vermutlich Auslass am Scharnier, unten freihalten",
   "messen": "Bodenmaterial: Alu 21,15, Kunststoff 21,95",
   "guete": "h",
   "gewicht_g": 1710,
   "portseite": "links",
   "lade": {
    "typ": "USB-C",
    "art": "USB-C PD, 65 W",
    "ort": "Portseite",
    "tol": 6,
    "abstand": 59
   },
   "dock": {
    "abstand": 75
   },
   "farbe": "#2b2c30",
   "rolle": "privat",
   "usbc": 2,
   "x": 275.0,
   "z": 31.9,
   "filz": 1.5,
   "adapter": "eigen",
   "zuschlag": 2.0,
   "rest": 1.5
  }
 ],
 "offen": [
  {
   "titel": "Maße deiner vorhandenen Schiene",
   "text": "Der Schienenfuß ist ein eigenes Teil. Mit Breite, Höhe und Profil deiner Schiene muss nur er neu gezeichnet werden. Bis dahin ist das Rack nur für die Schiene aus der Teileliste gezeichnet."
  },
  {
   "titel": "Noch nichts gedruckt",
   "text": "Alle Passungen sind gerechnet, nicht erprobt. Erst die Passprobe drucken, dann die großen Teile."
  },
  {
   "titel": "Wärme bei Dauerbetrieb",
   "text": "Surface und E15 laufen zugeklappt als Server. Unter den Geräten bleibt Luft, aber wo E15, E16 und ProBook ausblasen, ist nicht belegt. Die Temperatur ist nicht gemessen."
  }
 ],
 "render": [
  {
   "id": "hero",
   "titel": "Das Rack auf dem Schreibtisch",
   "datei": "bilder/hero.webp"
  },
  {
   "id": "front",
   "titel": "Blick von vorn auf die Ports",
   "datei": "bilder/front.webp"
  },
  {
   "id": "explosion",
   "titel": "Alle Teile auseinandergezogen",
   "datei": "bilder/explosion.webp"
  },
  {
   "id": "detail",
   "titel": "Mast mit Kabelreitern, Lade- und Dock-Kabel",
   "datei": "bilder/detail.webp"
  },
  {
   "id": "wechsel",
   "titel": "Ein Gerät wird herausgezogen",
   "datei": "bilder/wechsel.webp"
  }
 ],
 "einkauf": [
  {
   "was": "USB-C-Ladekabel 1,5 m",
   "anzahl": "5",
   "wofuer": "E16, ProBook, E15, Surface, iPad",
   "worauf": [
    "5 A mit E-Marker, sonst ist bei 60 W Schluss",
    "glatter Mantel, höchstens 4,5 mm dick, damit es durch die Öse gleitet",
    "gerade, schmale Stecker",
    "USB-2.0-Daten genügen, solche Kabel sind dünner und biegsamer"
   ]
  },
  {
   "was": "Dock-Kabel 1 m",
   "anzahl": "1, falls das Dock kein festes Kabel hat",
   "wofuer": "wandert zwischen den Geräten",
   "worauf": [
    "Bild, mindestens 10 Gbit/s und 100 W",
    "bei Thunderbolt oder USB4 zertifiziert mit 40 Gbit/s",
    "andere Farbe als die Ladekabel"
   ]
  },
  {
   "was": "USB-C-Netzteil A, 3 Ports",
   "anzahl": "1",
   "wofuer": "E15, Surface, iPad",
   "worauf": [
    "65 + 65 + 20 W gleichzeitig",
    "Portbelegung im Datenblatt prüfen"
   ]
  },
  {
   "was": "USB-C-Netzteil B, 3 Ports",
   "anzahl": "1",
   "wofuer": "E16, ProBook, X230",
   "worauf": [
    "3 x 65 W gleichzeitig",
    "Portbelegung im Datenblatt prüfen"
   ]
  },
  {
   "was": "USB-C-PD-Adapterkabel auf 7,9 x 5,5 mm, 1,8 bis 2 m",
   "anzahl": "1",
   "wofuer": "ThinkPad X230",
   "worauf": [
    "fest 20 V, mindestens 65 W",
    "ausdrücklich für das X230 angegeben",
    "Rückgabe möglich, falls es nicht lädt"
   ]
  },
  {
   "was": "Original-Netzteil 90 W",
   "anzahl": "1, vorhanden?",
   "wofuer": "Latitude E6510",
   "worauf": [
    "Kabel vom Netzteil zum Stecker mindestens 1,5 m, sonst Netzteil näher ans linke Ende stellen"
   ]
  },
  {
   "was": "Steckdosenleiste, 4 Plätze",
   "anzahl": "1, vorhanden?",
   "wofuer": "drei Netzteile und das Dock",
   "worauf": [
    "Schalter so legen, dass die Server nicht versehentlich ausgehen"
   ]
  },
  {
   "was": "Klettband, 10 bis 15 mm breit",
   "anzahl": "1 Rolle",
   "wofuer": "Kabel in der Wanne ordnen",
   "worauf": [
    "nur das feste Stück zum Netzteil binden, die Reserveschlaufe bleibt lose"
   ]
  },
  {
   "was": "Kabelfähnchen oder farbiges Band",
   "anzahl": "7",
   "wofuer": "Kabel an beiden Enden kennzeichnen",
   "worauf": []
  },
  {
   "was": "Filz selbstklebend, 1,5 mm",
   "anzahl": "2 Bogen A4 (rund 500 cm² nötig)",
   "wofuer": "alle Adapter innen und die Auflagen unter X230 und E6510",
   "worauf": [
    "dichter Filz, der nicht fusselt",
    "Kleber für Kunststoff"
   ]
  },
  {
   "was": "Filz selbstklebend, 3 mm",
   "anzahl": "4 Streifen 22 x 65 mm",
   "wofuer": "X230, auf die vier Führungsrippen",
   "worauf": [
    "erst kaufen, wenn die Dicke mit Akku nachgemessen ist"
   ]
  },
  {
   "was": "Filz selbstklebend, 1 mm",
   "anzahl": "4 Streifen 22 x 65 mm",
   "wofuer": "E6510, auf die vier Führungsrippen",
   "worauf": [
    "nicht dicker, hier ist am wenigsten Platz"
   ]
  },
  {
   "was": "Gummifüße selbstklebend, 10 mm Durchmesser",
   "anzahl": "16",
   "wofuer": "je 4 unter jedem Schienensegment",
   "worauf": [
    "mindestens 2 mm hoch, alle gleich"
   ]
  },
  {
   "was": "PETG-Filament",
   "anzahl": "2 kg",
   "wofuer": "Teile rund 1.7 kg geschätzt, dazu Passprobe und Verschnitt",
   "worauf": [
    "trocken gelagert oder vorher getrocknet"
   ]
  }
 ],
 "kabel": {
  "reserve": {
   "minimum_mm": 120,
   "empfohlen_mm": 300,
   "warum": "Mit 120 mm Reserve lässt sich ein vergessenes Kabel bemerken. Um das Gerät ganz aus dem Träger zu ziehen, braucht es rund 240 mm. Mit 300 mm Reserve soll das Gerät auch mit angestecktem Kabel herauskommen, ohne dass das Kabel spannt.",
   "voraussetzung": "Das Kabel muss lose durch Rinne und Reiteröse gleiten, der Stecker bleibt an der Öse hängen. Die Reserve liegt als lockere Schlaufe in der Kabelwanne, nicht festgebunden.",
   "gilt_nicht_fuer": [
    "x230",
    "e6510"
   ]
  },
  "ladekabel": [
   {
    "id": "x230",
    "name": "ThinkPad X230",
    "fach": 1,
    "watt": 65,
    "stecker": "USB-C-PD-Adapterkabel auf Rundstecker 7,9 x 5,5 mm, fest 20 V",
    "form": "gerade",
    "anschluss": "Scharnierkante oben, rund 64 mm hinter der Vorderkante",
    "strecke_mm": [
     [
      "Netzteil bis Rackkante",
      150
     ],
     [
      "Rackkante bis zur Kerbe in der Kabelwanne",
      261
     ],
     [
      "Kerbe bis Port",
      877
     ]
    ],
    "summe_mm": 1288,
    "mit_mindestreserve_mm": 1408,
    "mit_auszugreserve_mm": 1588,
    "kaufen_m": 2.0,
    "dock_regel": "Kein USB-C. Das Dock-Kabel passt nicht, Bild nur über Mini-DisplayPort.",
    "hinweis": "Vor dem Herausziehen immer zuerst abstecken: Der Stecker steckt von oben und würde seitlich belastet."
   },
   {
    "id": "e6510",
    "name": "Latitude E6510",
    "fach": 2,
    "watt": 90,
    "stecker": "Original-Netzteil, Rundstecker 7,4 x 5,0 mm mit ID-Stift, 19,5 V",
    "form": "wie vorhanden",
    "anschluss": "Scharnierkante oben, etwa 10 mm hinter der Vorderkante",
    "strecke_mm": [
     [
      "Netzteil bis Rackkante",
      150
     ],
     [
      "Rackkante bis zur Kerbe in der Kabelwanne",
      208
     ],
     [
      "Kerbe bis Port",
      834
     ]
    ],
    "summe_mm": 1192,
    "mit_mindestreserve_mm": 1312,
    "mit_auszugreserve_mm": 1492,
    "kaufen_m": "Originalkabel, Länge nachmessen",
    "dock_regel": "Kein USB-C. Das Dock-Kabel passt nicht, Bild nur über DisplayPort.",
    "hinweis": "Vor dem Herausziehen immer zuerst abstecken. Falls das Kabel einen Ferritkern hat, bleibt er hinten in der Wanne. Passt der Stecker nicht durch die Rinne, das Kabel von oben einlegen, solange das Fach leer ist."
   },
   {
    "id": "e15",
    "name": "ThinkPad E15 Gen 3",
    "fach": 3,
    "watt": 65,
    "stecker": "USB-C auf USB-C, gerader Stecker, 5 A mit E-Marker, glatter Mantel, höchstens 4,5 mm dick",
    "form": "gerade",
    "anschluss": "USB-C, etwa 32 mm über der Auflage",
    "strecke_mm": [
     [
      "Netzteil bis Rackkante",
      150
     ],
     [
      "Rackkante bis zur Kerbe in der Kabelwanne",
      213
     ],
     [
      "Kerbe bis Port",
      514
     ]
    ],
    "summe_mm": 877,
    "mit_mindestreserve_mm": 997,
    "mit_auszugreserve_mm": 1177,
    "kaufen_m": 1.5,
    "dock_regel": "Nur ein USB-C-Port: Ladekabel abstecken und parken, dann Dock-Kabel anstecken. Das Dock muss mitladen."
   },
   {
    "id": "surface",
    "name": "Surface Pro 7",
    "fach": 4,
    "watt": 60,
    "stecker": "USB-C auf USB-C, gerader Stecker, 5 A mit E-Marker, glatter Mantel, höchstens 4,5 mm dick",
    "form": "gerade",
    "anschluss": "USB-C, etwa 52 mm über der Auflage",
    "strecke_mm": [
     [
      "Netzteil bis Rackkante",
      150
     ],
     [
      "Rackkante bis zur Kerbe in der Kabelwanne",
      161
     ],
     [
      "Kerbe bis Port",
      527
     ]
    ],
    "summe_mm": 838,
    "mit_mindestreserve_mm": 958,
    "mit_auszugreserve_mm": 1138,
    "kaufen_m": 1.5,
    "dock_regel": "Nur ein USB-C-Port. Soll er frei bleiben, über Surface Connect laden (Original-Netzteil, hält von Haus aus magnetisch)."
   },
   {
    "id": "ipad",
    "name": "iPad Pro 12,9 (2018)",
    "fach": 4,
    "watt": 18,
    "stecker": "USB-C auf USB-C, gerader Stecker, 5 A mit E-Marker, glatter Mantel, höchstens 4,5 mm dick",
    "form": "gerade",
    "anschluss": "USB-C, etwa 107 mm über der Auflage",
    "strecke_mm": [
     [
      "Netzteil bis Rackkante",
      150
     ],
     [
      "Rackkante bis zur Kerbe in der Kabelwanne",
      111
     ],
     [
      "Kerbe bis Port",
      581
     ]
    ],
    "summe_mm": 842,
    "mit_mindestreserve_mm": 962,
    "mit_auszugreserve_mm": 1142,
    "kaufen_m": 1.5,
    "dock_regel": "Nur ein USB-C-Port: Ladekabel abstecken und parken, dann Dock-Kabel anstecken."
   },
   {
    "id": "probook",
    "name": "ProBook 14 Zoll",
    "fach": 5,
    "watt": 65,
    "stecker": "USB-C auf USB-C, gerader Stecker, 5 A mit E-Marker, glatter Mantel, höchstens 4,5 mm dick",
    "form": "gerade",
    "anschluss": "USB-C, je nach Generation 30 bis 74 mm über der Auflage",
    "strecke_mm": [
     [
      "Netzteil bis Rackkante",
      150
     ],
     [
      "Rackkante bis zur Kerbe in der Kabelwanne",
      61
     ],
     [
      "Kerbe bis Port",
      512
     ]
    ],
    "summe_mm": 723,
    "mit_mindestreserve_mm": 843,
    "mit_auszugreserve_mm": 1023,
    "kaufen_m": 1.5,
    "dock_regel": "440 G10 und G11 haben zwei USB-C-Ports: Laden und Dock gleichzeitig. G8 und G9 haben nur einen: am besten über die runde HP-Buchse laden, dann bleibt USB-C für das Dock frei."
   },
   {
    "id": "e16",
    "name": "ThinkPad E16 Gen 3",
    "fach": 6,
    "watt": 65,
    "stecker": "USB-C auf USB-C, gerader Stecker, 5 A mit E-Marker, glatter Mantel, höchstens 4,5 mm dick",
    "form": "gerade",
    "anschluss": "USB-C, etwa 59 und 75 mm über der Auflage",
    "strecke_mm": [
     [
      "Netzteil bis Rackkante",
      150
     ],
     [
      "Rackkante bis zur Kerbe in der Kabelwanne",
      11
     ],
     [
      "Kerbe bis Port",
      533
     ]
    ],
    "summe_mm": 694,
    "mit_mindestreserve_mm": 814,
    "mit_auszugreserve_mm": 994,
    "kaufen_m": 1.5,
    "dock_regel": "Zwei USB-C-Ports: Laden und Dock gleichzeitig. Ladekabel in den unteren, Dock-Kabel in den oberen Port. Beide liegen nur rund 15 mm auseinander, deshalb schmale gerade Stecker."
   }
  ],
  "dock": {
   "annahme": "Modell der Dockingstation unbekannt. Annahme: USB-C-Dock mit Stromversorgung zum Laptop, steht rechts neben dem Rack, höchstens rund 330 mm entfernt.",
   "strecke_mm": [
    [
     "Dock-Seite: ab 150 mm rechts neben dem Rack bis zum E16",
     313
    ],
    [
     "weiter bis zum linken Ende (Mast vor dem E15)",
     200
    ]
   ],
   "summe_mm": 513,
   "mit_auszugreserve_mm": 813,
   "kaufen_m": 1.0,
   "kabel": "USB-C-Vollausstattung: Bild über DP Alt Mode, mindestens 10 Gbit/s, 100 W (5 A mit E-Marker). Für ein Thunderbolt- oder USB4-Dock ein zertifiziertes Kabel mit 40 Gbit/s. Ein reines Ladekabel überträgt kein Bild.",
   "laenge_regel": "So kurz wie möglich, Richtwert 1 m. Schnelle Kabel vertragen wenig Länge. Mit 1 m und 300 mm Reserve darf das Dock rund 330 mm rechts vom Rack stehen. Hat das Dock ein festes Kabel, zählt dessen Länge. USB-C-Verlängerungen vermeiden.",
   "laden": "Das Dock sollte mindestens 65 W zum Laptop liefern. Bei E15, Surface, iPad und ProBook G8/G9 ist es während der Arbeit die einzige Stromquelle über USB-C.",
   "halter": "Kein eigener Halter: Das Dock-Kabel wird in die äußere Öse des Kabelreiters am gewünschten Fach geklipst.",
   "geraete": [
    "e16",
    "probook",
    "e15",
    "surface",
    "ipad"
   ],
   "grenzen": [
    "E15 Gen 3: USB-C mit 5 Gbit/s und DisplayPort 1.2, bei mehreren oder hochauflösenden Monitoren kann es eng werden.",
    "Ein reines Thunderbolt-3-Dock funktioniert an E15, Surface und ProBook voraussichtlich nicht. Ein USB-C- oder USB4-Universal-Dock ist die sichere Wahl.",
    "X230 und E6510 haben kein USB-C und brauchen für einen Monitor ein eigenes DisplayPort-Kabel."
   ],
   "nachsehen": [
    "Modellbezeichnung des Docks",
    "Watt zum Laptop",
    "festes oder steckbares Kabel und dessen Länge"
   ]
  },
  "netzteile": {
   "konzept": "Zwei getrennte USB-C-Netzteile statt eines großen, dazu das Original-Netzteil für den E6510.",
   "warum_getrennt": "Viele Mehrfach-Netzteile verteilen die Leistung neu, sobald ein Gerät dazukommt oder geht. Dabei kann die Spannung an den anderen Ports kurz wegfallen. Server und häufig gewechselte Laptops gehören deshalb an verschiedene Netzteile.",
   "liste": [
    {
     "id": "A",
     "name": "Dauerbetrieb",
     "geraete": [
      "e15",
      "surface",
      "ipad"
     ],
     "ports": "3 x USB-C",
     "watt_gleichzeitig": [
      65,
      60,
      18
     ],
     "summe_w": 143,
     "klasse": "150 W oder mehr, mit 65 + 65 + 20 W gleichzeitig"
    },
    {
     "id": "B",
     "name": "Wechselgeräte",
     "geraete": [
      "e16",
      "probook",
      "x230"
     ],
     "ports": "3 x USB-C",
     "watt_gleichzeitig": [
      65,
      65,
      65
     ],
     "summe_w": 195,
     "klasse": "200 W oder mehr, mit 3 x 65 W gleichzeitig"
    },
    {
     "id": "C",
     "name": "Original-Netzteil",
     "geraete": [
      "e6510"
     ],
     "ports": "Dell-Rundstecker",
     "watt_gleichzeitig": [
      90
     ],
     "summe_w": 90,
     "klasse": "vorhandenes 90-W-Netzteil"
    }
   ],
   "beim_kauf": "Entscheidend ist die Tabelle im Datenblatt, welche Leistung jeder Port liefert, wenn alle belegt sind. Die große Zahl auf der Packung reicht nicht.",
   "platz": "Neben dem Rack, frei an der Luft. Nicht in die Kabelwanne und nicht unter die Geräte: Netzteile werden heiß, und PETG wird ab ungefähr 80 °C weich."
  },
  "alte_geraete": [
   {
    "id": "x230",
    "empfehlung": "USB-C-PD-Adapterkabel",
    "sicherheit": "mittel",
    "dafuer": [
     "Solche Kabel (fest 20 V, 65 W auf 7,9 x 5,5 mm) werden ausdrücklich für das X230 angeboten.",
     "Spart ein Netzteil und kommt mit einem Port von Netzteil B aus."
    ],
    "dagegen": [
     "Einen unabhängigen Test habe ich nicht gefunden, nur Händlerangaben.",
     "Mit weniger als 65 W am Port lädt es womöglich nicht."
    ],
    "probe": "Vor dem Verlegen einen Abend offen auf dem Tisch testen: lädt im Betrieb, bricht unter Last nicht ab, Stecker wird nicht heiß. Original-Netzteil als Rückfall behalten."
   },
   {
    "id": "e6510",
    "empfehlung": "Original-Netzteil behalten",
    "sicherheit": "hoch",
    "dafuer": [
     "Liefert die 90 W und die Dell-Kennung, die das Gerät erwartet.",
     "Kein Kauf, keine offene Frage."
    ],
    "dagegen": [
     "Ein zusätzliches Netzteil am Rack.",
     "Kein USB-C-Anschluss, wie du ihn dir für jeden Rechner wünschst."
    ],
    "adapterkabel": "UNBESTÄTIGT: Ob ein USB-C-Adapterkabel dem E6510 die Dell-Kennung richtig meldet, konnte ich nicht belegen. Das gefundene Kabel nennt das E6500, nicht das E6510. Ohne lesbare Kennung lädt laut Dell der Akku unter Umständen nicht und der Prozessor wird gedrosselt.",
    "probe": "Wenn du es trotzdem versuchst: Adapterkabel mit nachgebildeter 90-W-Kennung, 100-W-Port, 5-A-Kabel. Brauchbar ist es nur, wenn das BIOS das Netzteil mit 90 W erkennt und der Akku im Betrieb lädt."
   }
  ],
  "magnetstecker": {
   "empfehlung": "Nicht verwenden.",
   "gruende": [
    "Magnetische USB-C-Aufsätze sind nicht Teil der USB-C-Spezifikation.",
    "Sie trennen schneller, als USB-C es vorsieht. Unter Last steigt das Risiko eines Lichtbogens an den Kontakten.",
    "Die offenen Kontaktstifte können durch Schmutz kurzgeschlossen werden.",
    "Viele Aufsätze übertragen Bild und schnelle Daten nicht oder nur unzuverlässig, für das Dock-Kabel sind sie damit ungeeignet."
   ],
   "stattdessen": "300 mm Kabelreserve, die durch die Öse des Kabelreiters nachläuft. Sie erfüllt den Zweck ohne zusätzliche Kontaktstelle.",
   "ausnahme": "Surface Connect ist ein magnetischer Anschluss des Herstellers und davon nicht betroffen.",
   "belegt": "Die ersten drei Punkte nennt PCWorld (2024). Eine eigene Aussage der USB-IF dazu habe ich nicht gefunden. Der vierte Punkt ist Erfahrungswissen."
  },
  "offen": [
   "Dock-Modell, Ladeleistung und Kabel",
   "ProBook-Generation: entscheidet über einen oder zwei USB-C-Ports",
   "Lage von Steckdose und Netzteilen",
   "Länge des Kabels am Dell-Netzteil",
   "Alle Porthöhen vor dem Kauf nachmessen",
   "Fußhöhe des E15 messen, bevor sein Adapter gedruckt wird"
  ],
  "quellen": [
   {
    "wozu": "Magnetische USB-C-Aufsätze",
    "url": "https://www.pcworld.com/article/2307079/dont-buy-these-dangerous-usb-c-accessories.html",
    "art": "gelesen"
   },
   {
    "wozu": "Dell: Netzteil nicht erkannt, Folgen",
    "url": "https://www.dell.com/support/kbdoc/en-us/000125337",
    "art": "Suchauszug"
   },
   {
    "wozu": "5-A-Kabel mit E-Marker über 60 W",
    "url": "https://www.totalphase.com/blog/2020/10/what-is-e-marker-how-does-it-work/",
    "art": "Suchauszug"
   },
   {
    "wozu": "Leistung wird bei Mehrfach-Netzteilen neu verteilt",
    "url": "https://support.satechi.com/hc/en-us/articles/53031789770651-Why-did-my-device-stop-charging-on-the-200W-USB-C-6-Port-PD-GaN-Charger",
    "art": "Suchauszug"
   },
   {
    "wozu": "Kurzer Aussetzer beim Neuverteilen, Nutzerbericht",
    "url": "https://community.home-assistant.io/t/best-multiport-usb-power-supply-for-static-devices/538521",
    "art": "Suchauszug"
   },
   {
    "wozu": "E15 Gen 3 AMD: ein USB-C-Port",
    "url": "https://psref.lenovo.com/syspool/Sys/PDF/ThinkPad/ThinkPad_E15_Gen_3_AMD/ThinkPad_E15_Gen_3_AMD_Spec.pdf",
    "art": "Suchauszug"
   }
  ],
  "raster_geplant": "Weglängen aus dem Prüfbericht des Modells: Raster 50 mm, Breite 300 mm (312 mm mit Endkappen), Träger 236 mm tief."
 },
 "anleitung": [
  {
   "titel": "Passprobe, bevor die großen Teile laufen",
   "html": "<p>Alle Dateien liegen in <code>model/teile/</code>.</p><p><b>Schritt A: Fuß und Schiene.</b> Drucke 1x <code>fuss.stl</code> und 1x <code>schiene.stl</code>.</p><p><b>Schritt B: Träger, Adapter, Mast, Reiter.</b> Schneide <code>traeger.stl</code> im Slicer quer durch und behalte nur die vorderen 55 mm. Vorn ist die Seite mit dem Pfosten und der senkrechten Nut. Dazu 1x <code>adapter_e16.stl</code>, 1x <code>mast_kurz.stl</code> und 1x <code>reiter.stl</code>.</p><table class=stapel><thead><tr><th>Prüfen</th><th>So soll es sein</th><th>Zu fest</th><th>Zu locker</th></tr></thead><tbody><tr><td>Fuß in Schiene</td><td data-l=\"So soll es sein\">gleitet vom Ende her auf, lässt sich nicht abheben</td><td data-l=\"Zu fest\">in <code>fuss()</code>: <code>l = 0.35</code> auf 0.45</td><td data-l=\"Zu locker\">auf 0.25</td></tr><tr><td>Fuß in Träger</td><td data-l=\"So soll es sein\">rastet von unten hörbar ein</td><td data-l=\"Zu fest\">in <code>fuss()</code>: Rastnase <code>11.6</code> auf 11.4 (beide Stellen)</td><td data-l=\"Zu locker\">Arm <code>10.7</code> auf 10.85 (beide Stellen)</td></tr><tr><td>Adapter in Träger</td><td data-l=\"So soll es sein\">von oben einschieben, rastet am Ende ein</td><td data-l=\"Zu fest\"><code>PASS = 0.3</code> auf 0.4</td><td data-l=\"Zu locker\">auf 0.2</td></tr><tr><td>E16 im Adapter, mit Filz</td><td data-l=\"So soll es sein\">geht ohne Druck hinein, wackelt kaum</td><td data-l=\"Zu fest\"><code>SPIEL = 0.75</code> auf 1.0</td><td data-l=\"Zu locker\">auf 0.5</td></tr><tr><td>Mast in Träger</td><td data-l=\"So soll es sein\">von oben in die Nut bis zum Anschlag</td><td data-l=\"Zu fest\">in <code>mast()</code>: <code>mast_zapfen(0, …)</code> auf -0.1</td><td data-l=\"Zu locker\">auf 0.1</td></tr><tr><td>Reiter auf Mast</td><td data-l=\"So soll es sein\">läuft von oben auf, rastet alle 6 mm</td><td data-l=\"Zu fest\">in <code>reiter()</code>: <code>0.3</code> in der ersten Zeile auf 0.4</td><td data-l=\"Zu locker\">auf 0.2</td></tr><tr><td>Ladekabel in der inneren Öse</td><td data-l=\"So soll es sein\">rastet ein, gleitet frei, Stecker bleibt hängen</td><td data-l=\"Zu fest\"><code>MAUL_LADE = 3.4</code> und <code>OESE_LADE = 6.0</code> um 0.3 größer</td><td data-l=\"Zu locker\">um 0.3 kleiner</td></tr></tbody></table><ul><li>Alle Werte stehen in <code>model/rack.py</code>. Immer nur einen Wert ändern, dann neu exportieren und nur das kleine Teil neu drucken. Fuß, Adapter, Mast und Reiter sind so ausgelegt, dass der Träger unverändert bleibt.</li><li>Neu exportieren, im Ordner <code>laptop-rack</code>: <code>uv run --no-project --python 3.12 --with build123d python model/rack.py</code>. Das überschreibt die Dateien in <code>model/</code>.</li><li><b>E15 zuerst messen, dann drucken:</b> Eingeplant sind 2 mm für den Gummifuß. Ist er höher, in <code>rack.py</code> in der Zeile <code>'e15'</code> das Wort <code>FUSSZUSCHLAG</code> durch die gemessene Fußhöhe ersetzen, zum Beispiel <code>zuschlag=6.0</code>, und neu exportieren. Den Wert <code>FUSSZUSCHLAG</code> selbst nicht ändern, sonst werden auch die Adapter für ProBook und E16 weiter.</li></ul><p>Erst wenn alles passt, den Rest drucken.</p>"
  },
  {
   "titel": "Lage der Teile auf der Platte",
   "html": "<p>Die STL-Dateien liegen schon in Drucklage, also nicht drehen.</p><table class=stapel><thead><tr><th>Teil</th><th>Stück</th><th>Wände</th><th>Lage</th></tr></thead><tbody><tr><td>Träger</td><td data-l=\"Stück\">6</td><td data-l=\"Wände\">4</td><td data-l=\"Lage\">stehend, wie im Rack</td></tr><tr><td>Schienensegment</td><td data-l=\"Stück\">4</td><td data-l=\"Wände\">3</td><td data-l=\"Lage\">flach</td></tr><tr><td>Schienenverbinder</td><td data-l=\"Stück\">2</td><td data-l=\"Wände\">4</td><td data-l=\"Lage\">flach</td></tr><tr><td>Endkappe</td><td data-l=\"Stück\">4</td><td data-l=\"Wände\">4</td><td data-l=\"Lage\">stehend</td></tr><tr><td>Schienenfuß</td><td data-l=\"Stück\">12</td><td data-l=\"Wände\">4</td><td data-l=\"Lage\">hochkant, damit die Rastarme nicht zwischen den Schichten brechen</td></tr><tr><td>Adapter E15, ProBook, E16, Duo</td><td data-l=\"Stück\">je 2</td><td data-l=\"Wände\">3</td><td data-l=\"Lage\">stehend, Öffnung nach oben</td></tr><tr><td>Mast lang</td><td data-l=\"Stück\">2</td><td data-l=\"Wände\">4</td><td data-l=\"Lage\">flach auf der Seite</td></tr><tr><td>Mast kurz</td><td data-l=\"Stück\">4</td><td data-l=\"Wände\">4</td><td data-l=\"Lage\">flach auf der Seite</td></tr><tr><td>Kabelreiter</td><td data-l=\"Stück\">7</td><td data-l=\"Wände\">4</td><td data-l=\"Lage\">flach</td></tr><tr><td>Kabelwanne</td><td data-l=\"Stück\">2</td><td data-l=\"Wände\">3</td><td data-l=\"Lage\">auf dem Boden</td></tr></tbody></table><ul><li>X230 und E6510 brauchen keinen Adapter, sie stehen direkt im Träger.</li><li>Zusammen sind es geschätzt 1,7 kg PETG ohne Verschnitt. Die Druckzeit zeigt dir der Slicer, eine belastbare Schätzung habe ich nicht.</li><li>Der Träger ist 233 mm lang und passt gerade auf die Platte. Mittig legen. Heben sich Ecken, einen Rand (Brim) von 5 mm einschalten.</li><li>Drucke die Träger einzeln statt mehrere auf einmal. Geht einer schief, ist nur einer verloren.</li></ul>"
  },
  {
   "titel": "Zusammenbau",
   "html": "<ol><li>Je zwei Schienensegmente mit einem Schienenverbinder von oben zusammenstecken. Vier Gummifüße in die Mulden unter jedem Segment kleben.</li><li>In jeden Träger von unten zwei Schienenfüße einrasten.</li><li>Beide Schienen parallel hinlegen: die hintere mit den Aussparungen am Rand nach hinten (dort kommt die Kabelwanne hin), die vordere mit den Aussparungen nach vorn. Träger vom Ende her auf beide Schienen gleichzeitig aufschieben, alle sechs. Dann die vier Endkappen einstecken.</li><li>Kabelwannen hinten von oben in die Schiene stecken.</li><li>Filz kleben, auf jede Fläche, die ein Gerät berührt:<ul><li>Adapter innen und unten: 1,5 mm</li><li>X230: 3 mm auf die vier Führungsrippen, 1,5 mm auf die Auflagen</li><li>E6510: 1 mm auf die vier Führungsrippen, 1,5 mm auf die Auflagen</li></ul></li><li>Adapter von oben einschieben, bis sie einrasten, je einen vorn und hinten.</li><li>Masten einstecken: lang in Fach 1 und 2, kurz in Fach 3 bis 6.</li><li>Kabelreiter von oben aufschieben, die Ösen zeigen nach vorn. Mast 2 bekommt zwei: zuerst den für das E15, dann den für den E6510. Beim iPad sitzt der Reiter am Mast 4, beim Surface am Mast 3.</li><li>Leer rütteln: Es darf sich nichts lösen. Dann zuerst den E6510 in Fach 2 stellen und prüfen, ob das Rack fest steht.</li></ol><p>Rack nie an einem Laptop anheben oder verschieben. Die Trägerwände sind für Anlehnen gerechnet, nicht für kräftiges seitliches Drücken.</p>"
  },
  {
   "titel": "Kabel legen",
   "html": "<ol><li>Netzteile neben das Rack stellen, frei an der Luft. Nicht in die Kabelwanne: Netzteile werden heiß, PETG wird ab ungefähr 80 °C weich.</li><li><b>Netzteil A</b> (Dauerbetrieb): E15, Surface, iPad. <b>Netzteil B</b> (Wechselgeräte): E16, ProBook, X230. Der E6510 behält sein Original-Netzteil.</li><li>Jedes Kabel an beiden Enden beschriften.</li><li>Kabel von hinten durch die Kerbe der Wanne und die Rinne im Träger nach vorn führen, solange das Fach leer ist. Das E15 nutzt die Rinne von Fach 2, zusammen mit dem E6510.</li><li>Vorn in die <b>innere Öse</b> des Kabelreiters klipsen. Reiter so hoch stellen, dass die Öse etwa 25 mm unter dem Port liegt. Bei X230 und E6510 ganz nach oben.</li><li>Hinten in der Wanne rund <b>300 mm lose Schlaufe</b> lassen. Festbinden nur das Stück zum Netzteil.</li><li>Am Stecker ziehen und prüfen, ob das Kabel frei nachläuft.</li><li>Das Dock-Kabel kommt vorn herum und wird in die <b>äußere Öse</b> des Fachs geklipst, das gerade am Dock hängt.</li></ol><p><b>Ein vergessenes Kabel:</b> Bei den Geräten mit USB-C vorn soll die Schlaufe reichen, um das Gerät ganz herauszuziehen. Bei X230 und E6510 steckt der Stecker von oben. Diese beiden <b>immer zuerst abstecken</b>.</p>"
  },
  {
   "titel": "Täglicher Wechsel zwischen ProBook und E16",
   "html": "<p>Einmalig einstellen: In Windows beim Zuklappen „Nichts unternehmen“ wählen, für Netzbetrieb. Sonst schläft der Laptop im Rack ein.</p><p><b>Beide bleiben im Rack, Monitore umschalten vom E16 auf das ProBook</b></p><ol><li>Dock-Kabel am E16 abziehen. Sein Ladekabel bleibt stecken, der Laptop läuft weiter.</li><li>Dock-Kabel aus der äußeren Öse am E16 nehmen und in die äußere Öse am ProBook klipsen.</li><li>Nur bei einem ProBook mit einem einzigen USB-C-Port (G8, G9): Ladekabel abziehen, es bleibt in der inneren Öse hängen.</li><li>Dock-Kabel am ProBook von Hand einstecken.</li></ol><p>Zurück geht es in umgekehrter Reihenfolge.</p><p><b>Einen Laptop mitnehmen</b></p><ol><li>Dock-Kabel abziehen, dann das Ladekabel. Beide bleiben in den Ösen hängen.</li><li>Laptop nach vorn herausziehen.</li></ol><p><b>Einen Laptop zurückstellen</b></p><ol><li>Portseite zu dir drehen, in das Fach schieben.</li><li>Ladekabel einstecken und kurz prüfen, ob die Ladeanzeige leuchtet.</li></ol><p>E15, Surface und iPad haben nur einen USB-C-Port. Dort gilt immer: Ladekabel ab, Dock-Kabel an. Das Dock muss dann mitladen.</p>"
  },
  {
   "titel": "Temperaturcheck für die Server",
   "html": "<p>Surface und später das E15 laufen zugeklappt durch. Wo das E15 seine Abluft ausbläst, ist nicht belegt, vermutlich am Scharnier, das im Rack unten steht. Deshalb messen:</p><ol><li><b>Vergleichswert:</b> Gerät zugeklappt frei auf den Tisch, 30 Minuten übliche Serverlast, höchste CPU-Temperatur notieren. Unter Linux mit <code>sensors</code>, unter Windows mit einem Sensorprogramm wie HWiNFO.</li><li><b>Im Rack:</b> gleiche Last, 60 Minuten, Nachbarfächer belegt.</li><li><b>Bewerten</b> (eigene Richtwerte): bis 5 °C mehr ist unauffällig. Ab 10 °C mehr oder bei Drosselung das Gerät mit dem Scharnier nach oben stellen oder ein Fach daneben frei lassen.</li><li><b>Kunststoff anfassen:</b> Wo Adapter oder Träger anliegen, sollte es höchstens handwarm sein. Ist es zu heiß zum Anfassen, das Gerät herausnehmen.</li><li>Nach einem Tag noch einmal ablesen, im Sommer wiederholen.</li></ol><p><b>Akkus im Dauerbetrieb</b></p><ul><li>Ladegrenze auf etwa 80 % stellen, wenn das Gerät es anbietet. ThinkPads können das über Lenovo Vantage oder unter Linux, beim Surface im UEFI nach einer Akkubegrenzung suchen.</li><li>Einmal im Monat prüfen, ob ein Gerät strammer sitzt als sonst. Ein aufgeblähter Akku macht es dicker. Dann ausschalten, vom Strom nehmen und nicht weiter benutzen.</li></ul>"
  }
 ],
 "druck": [
  [
   "Profil",
   "„Generic PETG“ in Bambu Studio, 0,4er Düse, 0,20 mm Schicht"
  ],
  [
   "Düse",
   "Profilwert, sonst 250 °C. Bambu nennt für PETG 240 bis 270 °C"
  ],
  [
   "Platte",
   "Texturierte PEI-Platte, 70 bis 80 °C"
  ],
  [
   "Trennmittel",
   "Auf der texturierten Platte meist unnötig. Auf glattem PEI immer Klebestift, sonst kann PETG die Beschichtung abreißen"
  ],
  [
   "Trocknen",
   "65 °C, 6 bis 8 Stunden. Fäden oder Knistern sind ein Zeichen für feuchtes Filament"
  ],
  [
   "Gehäuse",
   "Tür zu, damit die Schichten gut haften. Bei Problemen mit der Filamentzufuhr Tür einen Spalt öffnen"
  ],
  [
   "Infill",
   "15 % Gyroid für alle Teile"
  ],
  [
   "Stützen",
   "Aus. Das Modell ist dafür ausgelegt"
  ],
  [
   "Ablösen",
   "Platte erst auf Raumtemperatur abkühlen lassen"
  ]
 ],
 "warnung": [
  "<b>Einen einzelnen Träger nie ohne Schiene benutzen.</b> Mit dem Latitude E6510 kippt er rechnerisch schon bei rund 2 N, das entspricht dem Gewicht von 200 g."
 ],
 "teile": [
  {
   "id": "traeger",
   "name": "Träger",
   "anzahl": 6,
   "gramm": 153.6,
   "masse": [
    55.0,
    233.0,
    103.3
   ],
   "stl": "model/teile/traeger.stl",
   "step": "model/step/traeger.step"
  },
  {
   "id": "schiene",
   "name": "Schienensegment",
   "anzahl": 4,
   "gramm": 39.1,
   "masse": [
    149.8,
    52.5,
    10.0
   ],
   "stl": "model/teile/schiene.stl",
   "step": "model/step/schiene.step"
  },
  {
   "id": "schluessel",
   "name": "Schienenverbinder",
   "anzahl": 2,
   "gramm": 1.9,
   "masse": [
    22.0,
    12.0,
    7.8
   ],
   "stl": "model/teile/schluessel.stl",
   "step": "model/step/schluessel.step"
  },
  {
   "id": "endkappe",
   "name": "Endkappe",
   "anzahl": 4,
   "gramm": 4.0,
   "masse": [
    12.5,
    40.0,
    17.0
   ],
   "stl": "model/teile/endkappe.stl",
   "step": "model/step/endkappe.step"
  },
  {
   "id": "fuss",
   "name": "Schienenfuß (austauschbar)",
   "anzahl": 12,
   "gramm": 12.9,
   "masse": [
    20.6,
    39.1,
    42.0
   ],
   "stl": "model/teile/fuss.stl",
   "step": "model/step/fuss.step"
  },
  {
   "id": "adapter_e15",
   "name": "Adapter ThinkPad E15 Gen 3",
   "anzahl": 2,
   "gramm": 24.0,
   "masse": [
    42.6,
    28.0,
    78.0
   ],
   "stl": "model/teile/adapter_e15.stl",
   "step": "model/step/adapter_e15.step"
  },
  {
   "id": "adapter_probook",
   "name": "Adapter ProBook 14 Zoll",
   "anzahl": 2,
   "gramm": 23.4,
   "masse": [
    42.6,
    28.0,
    78.0
   ],
   "stl": "model/teile/adapter_probook.stl",
   "step": "model/step/adapter_probook.step"
  },
  {
   "id": "adapter_e16",
   "name": "Adapter ThinkPad E16 Gen 3",
   "anzahl": 2,
   "gramm": 22.2,
   "masse": [
    42.6,
    28.0,
    78.0
   ],
   "stl": "model/teile/adapter_e16.stl",
   "step": "model/step/adapter_e16.step"
  },
  {
   "id": "adapter_duo",
   "name": "Duo-Adapter Surface + iPad",
   "anzahl": 2,
   "gramm": 26.5,
   "masse": [
    42.6,
    28.0,
    78.0
   ],
   "stl": "model/teile/adapter_duo.stl",
   "step": "model/step/adapter_duo.step"
  },
  {
   "id": "mast_lang",
   "name": "Mast lang",
   "anzahl": 2,
   "gramm": 26.0,
   "masse": [
    234.8,
    24.2,
    7.0
   ],
   "stl": "model/teile/mast_lang.stl",
   "step": "model/step/mast_lang.step"
  },
  {
   "id": "mast_kurz",
   "name": "Mast kurz",
   "anzahl": 4,
   "gramm": 15.2,
   "masse": [
    113.8,
    24.2,
    7.0
   ],
   "stl": "model/teile/mast_kurz.stl",
   "step": "model/step/mast_kurz.step"
  },
  {
   "id": "reiter",
   "name": "Kabelreiter mit Doppelöse",
   "anzahl": 7,
   "gramm": 3.6,
   "masse": [
    12.4,
    50.5,
    8.0
   ],
   "stl": "model/teile/reiter.stl",
   "step": "model/step/reiter.step"
  },
  {
   "id": "kabelwanne",
   "name": "Kabelwanne",
   "anzahl": 2,
   "gramm": 39.1,
   "masse": [
    149.4,
    64.1,
    25.6
   ],
   "stl": "model/teile/kabelwanne.stl",
   "step": "model/step/kabelwanne.step"
  }
 ],
 "modell_stand": "2026-12-23T13:49:47",
 "dreimf": "model/laptop-rack.3mf",
 "regeln": {
  "filz": 1.5,
  "spiel": 0.75,
  "pass": 0.3,
  "fuss": 2.0,
  "licht": 43.2,
  "zwischen": 38.4,
  "rand": 4.4,
  "auflage_ende": 228.0,
  "geraet_y": -4.0,
  "filz_direkt": [
   3.0,
   1.5,
   1.0
  ],
  "rest_min": 1.1,
  "lang_geprueft": 374.3,
  "kg_geprueft": 2.51
 },
 "pruefung": {
  "paare": 91,
  "schnitt": "keine",
  "geraete": 7,
  "geraete_frei": 7,
  "kipp_einzeln": {
   "links": [
    8.0,
    1.9
   ],
   "rechts": [
    7.0,
    1.9
   ],
   "vorn": [
    48.0,
    16.2
   ],
   "hinten": [
    21.0,
    5.7
   ]
  },
  "kipp_voll": {
   "links": [
    46.0,
    58.0
   ],
   "rechts": [
    49.0,
    62.9
   ],
   "vorn": [
    49.0,
    63.5
   ],
   "hinten": [
    31.0,
    33.6
   ]
  },
  "kipp_schief": {
   "links": [
    32.0,
    10.6
   ],
   "rechts": [
    62.0,
    31.3
   ],
   "vorn": [
    52.0,
    21.8
   ],
   "hinten": [
    35.0,
    11.8
   ]
  },
  "kg_voll": 12.51,
  "wand": [
   [
    5.0,
    5.2,
    1.4
   ],
   [
    10.0,
    2.6,
    2.7
   ],
   [
    20.0,
    1.3,
    5.5
   ]
  ],
  "teile": 13,
  "teile_gut": 13,
  "halt": 5,
  "halt_nein": 0
 },
 "kabelwege": {
  "x230": [
   [
    39.4,
    349.0,
    24
   ],
   [
    39.4,
    312.0,
    20
   ],
   [
    39.4,
    292.0,
    14
   ],
   [
    39.4,
    268,
    8
   ],
   [
    39.4,
    238.0,
    17.3
   ],
   [
    39.4,
    227.0,
    20.3
   ],
   [
    39.4,
    201.0,
    20.3
   ],
   [
    39.4,
    118.0,
    21.0
   ],
   [
    39.4,
    43.0,
    20.3
   ],
   [
    39.4,
    17.0,
    20.3
   ],
   [
    38.9,
    2,
    15
   ],
   [
    42.8,
    -26,
    6
   ],
   [
    48.1,
    -39.0,
    14
   ],
   [
    49.6,
    -38.0,
    236.2
   ],
   [
    49.6,
    -38.0,
    244.2
   ]
  ],
  "e6510": [
   [
    91.8,
    349.0,
    24
   ],
   [
    91.8,
    312.0,
    20
   ],
   [
    91.8,
    292.0,
    14
   ],
   [
    91.8,
    268,
    8
   ],
   [
    91.8,
    238.0,
    17.3
   ],
   [
    91.8,
    227.0,
    20.3
   ],
   [
    91.8,
    201.0,
    20.3
   ],
   [
    91.8,
    118.0,
    21.0
   ],
   [
    91.8,
    43.0,
    20.3
   ],
   [
    91.8,
    17.0,
    20.3
   ],
   [
    91.3,
    2,
    15
   ],
   [
    98.3,
    -22,
    6
   ],
   [
    106.2,
    -47.0,
    8
   ],
   [
    110.6,
    -42.0,
    24
   ],
   [
    110.6,
    -40.0,
    60
   ],
   [
    108.6,
    -38.0,
    110
   ],
   [
    100.6,
    -38.0,
    196.2
   ],
   [
    99.6,
    -38.0,
    236.2
   ],
   [
    99.6,
    -38.0,
    244.2
   ]
  ],
  "e15": [
   [
    87.0,
    349.0,
    24
   ],
   [
    87.0,
    312.0,
    20
   ],
   [
    87.0,
    292.0,
    14
   ],
   [
    87.0,
    268,
    8
   ],
   [
    87.0,
    238.0,
    17.3
   ],
   [
    87.0,
    227.0,
    20.3
   ],
   [
    87.0,
    201.0,
    20.3
   ],
   [
    87.0,
    118.0,
    21.0
   ],
   [
    87.0,
    43.0,
    20.3
   ],
   [
    87.0,
    17.0,
    20.3
   ],
   [
    86.5,
    2,
    15
   ],
   [
    91.2,
    -26,
    6
   ],
   [
    98.1,
    -39.0,
    14
   ],
   [
    99.6,
    -38.0,
    38.2
   ],
   [
    99.6,
    -38.0,
    46.2
   ]
  ],
  "surface": [
   [
    139.4,
    349.0,
    24
   ],
   [
    139.4,
    312.0,
    20
   ],
   [
    139.4,
    292.0,
    14
   ],
   [
    139.4,
    268,
    8
   ],
   [
    139.4,
    238.0,
    17.3
   ],
   [
    139.4,
    227.0,
    20.3
   ],
   [
    139.4,
    201.0,
    20.3
   ],
   [
    139.4,
    118.0,
    21.0
   ],
   [
    139.4,
    43.0,
    20.3
   ],
   [
    139.4,
    17.0,
    20.3
   ],
   [
    138.9,
    2,
    15
   ],
   [
    142.8,
    -26,
    6
   ],
   [
    148.1,
    -39.0,
    14
   ],
   [
    149.6,
    -38.0,
    56.2
   ],
   [
    149.6,
    -38.0,
    64.2
   ]
  ],
  "ipad": [
   [
    189.4,
    349.0,
    24
   ],
   [
    189.4,
    312.0,
    20
   ],
   [
    189.4,
    292.0,
    14
   ],
   [
    189.4,
    268,
    8
   ],
   [
    189.4,
    238.0,
    17.3
   ],
   [
    189.4,
    227.0,
    20.3
   ],
   [
    189.4,
    201.0,
    20.3
   ],
   [
    189.4,
    118.0,
    21.0
   ],
   [
    189.4,
    43.0,
    20.3
   ],
   [
    189.4,
    17.0,
    20.3
   ],
   [
    188.9,
    2,
    15
   ],
   [
    192.8,
    -26,
    6
   ],
   [
    198.1,
    -39.0,
    14
   ],
   [
    199.6,
    -38.0,
    110.2
   ],
   [
    199.6,
    -38.0,
    118.2
   ]
  ],
  "probook": [
   [
    239.4,
    349.0,
    24
   ],
   [
    239.4,
    312.0,
    20
   ],
   [
    239.4,
    292.0,
    14
   ],
   [
    239.4,
    268,
    8
   ],
   [
    239.4,
    238.0,
    17.3
   ],
   [
    239.4,
    227.0,
    20.3
   ],
   [
    239.4,
    201.0,
    20.3
   ],
   [
    239.4,
    118.0,
    21.0
   ],
   [
    239.4,
    43.0,
    20.3
   ],
   [
    239.4,
    17.0,
    20.3
   ],
   [
    238.9,
    2,
    15
   ],
   [
    242.8,
    -26,
    6
   ],
   [
    248.1,
    -39.0,
    14
   ],
   [
    249.6,
    -38.0,
    44.2
   ],
   [
    249.6,
    -38.0,
    52.2
   ]
  ],
  "e16": [
   [
    289.4,
    349.0,
    24
   ],
   [
    289.4,
    312.0,
    20
   ],
   [
    289.4,
    292.0,
    14
   ],
   [
    289.4,
    268,
    8
   ],
   [
    289.4,
    238.0,
    17.3
   ],
   [
    289.4,
    227.0,
    20.3
   ],
   [
    289.4,
    201.0,
    20.3
   ],
   [
    289.4,
    118.0,
    21.0
   ],
   [
    289.4,
    43.0,
    20.3
   ],
   [
    289.4,
    17.0,
    20.3
   ],
   [
    288.9,
    2,
    15
   ],
   [
    292.8,
    -26,
    6
   ],
   [
    298.1,
    -39.0,
    14
   ],
   [
    299.6,
    -38.0,
    62.2
   ],
   [
    299.6,
    -38.0,
    70.2
   ]
  ]
 },
 "dock_oese_y": -54.0
};
