"""Quellenliste. freesound-IDs je Verwendungsgruppe; jede wird beim Laden einzeln auf CC0 geprüft (fetch.py)."""

FREESOUND = {
    # Schüsse (guns.py): AR-15, 9 mm, Glock 19X, Schießhalle, Pistole in der Garage, zweimal AK-47
    "gun": [427596, 427592, 828786, 402791, 803495, 520934, 136399],
    # Schritte
    "step_wood": [614291, 798871, 798870, 735343, 273409],
    "step_concrete": [459964, 465299, 456428, 418545, 272302],
    "step_gravel": [556002, 530589],
    "step_grass": [556042],
    "step_tile": [555868],
    "step_metal": [749711, 778437],
    "step_glass": [511784, 778603, 369071, 708199],
    "step_dirt": [452633, 832849],
    "step_fabric": [150444, 148466],
    # Kleidung und Ausrüstung
    "cloth": [118259, 349863, 214159, 816018, 237047],
    "gear": [405043, 849797, 457460, 777866, 788366, 706112],
    "magdrop": [123010, 511932, 736382, 171620, 460853, 444402],
    "click": [502506, 187335, 770346],
    # Mechanik
    "mech": [725397, 725403, 725402, 725400, 674568, 442560, 589849, 263513, 254497, 348157, 815879, 855598, 171632,
             693124, 588734],
    "casing": [210102, 318964, 205126, 460859, 347603],
    # Einschläge, Vorbeiflug
    "impact": [423301, 789388, 319229, 319222, 321478, 544396, 354111, 144444, 182263, 351371, 554148, 569510, 583310,
               554367, 569723, 325274, 857862, 276600, 460509],
    "ricochet": [392975, 148840, 148827, 30932, 523403],
    "flyby": [855248, 789222],
    # Türen, Glas, Körper
    "door": [160213, 441665, 332058, 450378, 453978, 637494, 444409, 346267, 168650, 244425, 402441],
    "creak": [502507, 502511, 502505, 502504, 822745],
    "glass": [221528, 452667, 861044, 221536, 778608],
    "body": [417994, 346694, 82027, 181177, 128103, 504626, 235701],
    # Atem, Herz
    "breath": [456037, 554907, 554906, 554307, 319103, 320258, 683653, 336531, 271045, 112557, 166125, 818133],
    "gasp": [344407, 344416, 344415, 344417, 509880],
    "heart": [860298, 332821],
    # Schmerz, Tod, Rufe
    "pain": [610998, 547209, 524558, 218895, 166944, 818199, 800988, 474651],
    "death": [166943, 554443, 556976, 567989, 221544],
    "shout": [843758, 855894, 57204, 620472, 237290, 187359, 360678, 509885, 844417, 397929, 822697, 443444, 520342],
    # Ambiente
    "amb_day": [627061, 698255, 422581],
    "amb_night": [425425, 825635, 826093, 450341, 165526, 380781],
    "amb_room": [761024, 427851],
    "bird": [810883, 855957, 855955],
    "distant": [813116, 581478],
}

# Direkt-Downloads von OpenGameArt (Lizenz am Seitenkopf geprüft: CC0)
OGA = {
    "ffsl": {
        "page": "https://opengameart.org/content/the-free-firearm-sound-library",
        "url": "https://opengameart.org/sites/default/files/Prepared%20SFX%20Library.7z",
        "title": "The Free Firearm Sound Library (Prepared SFX Library)",
        "author": "Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney",
    },
    "yells": {
        "page": "https://opengameart.org/content/male-gruntyelling-sounds",
        "url": "https://opengameart.org/sites/default/files/yelling%20sounds.zip",
        "title": "Male Grunt/Yelling sounds",
        "author": "HaelDB",
    },
}
