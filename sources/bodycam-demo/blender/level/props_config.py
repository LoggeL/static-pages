"""Je Modell: Atlas-Slotgröße (px), Ziel-Dreiecke, Oberfläche, Skalierung, Materialregeln.

mats: {Teilstring des Materialnamens: None (weglassen) | 'bulb' | 'glass' | ...}
only: Liste von Teilstrings der Objektnamen, die behalten werden.
"""


def M(slot=512, tris=3000, surface='wood', scale=1.0, mats=None, only=None, drop=None):
    return dict(slot=slot, tris=tris, surface=surface, scale=scale, mats=mats or {}, only=only, drop=drop or [])


PROPS = {
    # Wohnen
    'sofa_03': M(1024, 7000, 'fabric', mats={'fringe': None}),
    'ArmChair_01': M(512, 5000, 'fabric'),
    'Rockingchair_01': M(512, 5000, 'wood'),
    'CoffeeTable_01': M(512, 5000, 'wood'),
    'round_wooden_table_01': M(512, 3500, 'wood'),
    'painted_wooden_table': M(1024, 600, 'wood'),
    'painted_wooden_chair_01': M(512, 724, 'wood'),
    'painted_wooden_chair_02': M(512, 1246, 'wood'),
    'painted_wooden_cabinet': M(512, 2227, 'wood'),
    'painted_wooden_shelves': M(512, 524, 'wood'),
    'painted_wooden_sofa': M(512, 4000, 'wood'),
    'painted_wooden_nightstand': M(512, 470, 'wood'),
    'wooden_bookshelf_worn': M(1024, 3500, 'wood'),
    'vintage_cabinet_01': M(1024, 7000, 'wood', mats={'glass': None}),
    'vintage_wooden_drawer_01': M(512, 4000, 'wood'),
    'television_02': M(512, 2000, 'metal'),
    'vintage_grandfather_clock_01': M(512, 4000, 'wood'),
    'wall_clock': M(256, 1200, 'metal'),
    'ornate_mirror_01': M(512, 3000, 'wood'),
    'fancy_picture_frame_01': M(512, 938, 'wood'),
    'hanging_picture_frame_01': M(256, 900, 'wood', mats={'glass': None}),
    'hanging_picture_frame_02': M(256, 900, 'wood', mats={'glass': None}),
    'hanging_picture_frame_03': M(256, 1500, 'wood', mats={'glass': None}, drop=['glass']),
    'standing_picture_frame_01': M(256, 500, 'wood', mats={'glass': None}),
    'vintage_suitcase': M(512, 3000, 'fabric', only=['suitcase_01']),
    # Küche
    'electric_stove': M(512, 6000, 'metal'),
    'vintage_microwave': M(256, 2500, 'metal', mats={'glass': None}),
    'pot_enamel_01': M(256, 1200, 'metal'),
    'brass_pan_01': M(256, 700, 'metal'),
    'wooden_cutting_board': M(256, 300, 'wood'),
    'jug_01': M(256, 900, 'tile'),
    'tea_set_01': M(256, 3500, 'tile', only=['teapot', 'cup_small_01', 'saucer_circular_03']),
    'russian_food_cans_01': M(256, 700, 'metal'),
    'wine_bottles_01': M(256, 3000, 'glass', mats={'wine_red': None, 'wine_clear': None, 'wine_light': None}),
    'can_rusted': M(256, 300, 'metal'),
    # Schlafzimmer / Bad / dunkel
    'old_bed_frame': M(512, 9000, 'metal'),
    'vintage_day_bed': M(1024, 2715, 'fabric'),
    'all_purpose_cleaner': M(256, 500, 'wood'),
    'bleach_bottle': M(256, 500, 'wood'),
    'plunger': M(256, 400, 'wood'),
    'wooden_bucket_01': M(256, 1200, 'wood'),
    'metal_jug': M(256, 800, 'metal'),
    'vintage_oil_lamp': M(256, 1500, 'glass', mats={'glass': None, 'flame': None}),
    'vintage_radio_transceiver': M(512, 9000, 'metal'),
    'old_gas_mask': M(256, 3000, 'fabric'),
    'binder_notebook': M(256, 1200, 'wood', only=['binder_notebook']),
    'clipboard': M(256, 500, 'wood'),
    'boombox': M(256, 2500, 'metal', mats={'glass': None}),
    'alarm_clock_01': M(256, 1500, 'metal', mats={'Glass': None}),
    'dartboard': M(256, 800, 'wood'),
    # Werkstatt
    'steel_frame_shelves_01': M(512, 2000, 'metal', scale=0.1),
    'steel_frame_shelves_03': M(512, 4000, 'metal'),
    'worn_metal_rack': M(512, 3000, 'metal'),
    'metal_tool_chest': M(512, 3500, 'metal'),
    'tool_cart': M(512, 6000, 'metal'),
    'bench_vice_01': M(256, 1500, 'metal', scale=0.16, drop=['Icosphere']),
    'old_drill_press': M(512, 6000, 'metal'),
    'Barrel_01': M(512, 1200, 'metal'),
    'barrel_03': M(512, 900, 'metal'),
    'barrel_stove': M(512, 2500, 'metal'),
    'wooden_crate_01': M(512, 1500, 'wood'),
    'wooden_military_crate': M(512, 4000, 'wood'),
    'old_military_crate': M(512, 3000, 'wood', only=['_a']),
    'cardboard_box_01': M(512, 800, 'wood'),
    'old_tyre': M(256, 1400, 'fabric'),
    'rusted_wheel_rim_01': M(256, 1800, 'metal'),
    'metal_jerrycan': M(256, 2000, 'metal'),
    'propane_tank': M(256, 1400, 'metal'),
    'portable_generator': M(512, 6000, 'metal'),
    'portable_welding_cart': M(512, 6000, 'metal'),
    'old_military_compressor': M(512, 8000, 'metal'),
    'wooden_ladder': M(256, 1500, 'wood'),
    'hand_truck': M(256, 2500, 'metal'),
    'metal_toolbox': M(256, 2000, 'metal'),
    'sledgehammer_01': M(256, 500, 'metal'),
    'handsaw_wood': M(256, 600, 'metal'),
    'crowbar_01': M(256, 400, 'metal'),
    'plastic_crate_02': M(256, 1800, 'wood'),
    'wooden_broom': M(256, 1200, 'wood'),
    'dustpan': M(256, 500, 'metal'),
    'spray_paint_bottles_02': M(256, 1200, 'metal'),
    # Lampen
    'hanging_industrial_lamp': M(256, 3000, 'metal', mats={'glass': 'enamel'}),
    'industrial_wall_lamp': M(256, 1800, 'metal', mats={'glass': 'enamel'}),
    'modern_ceiling_lamp_01': M(256, 2000, 'metal', mats={'globe': 'enamel', '_glass': 'enamel'}),
    'pull_chain_light_socket': M(256, 800, 'metal'),
    'utility_box_02': M(256, 1200, 'metal'),
    'power_box_01': M(256, 2500, 'metal'),
    # Hof
    'covered_car': M(1024, 12592, 'metal'),
    'concrete_road_barrier': M(512, 2000, 'concrete'),
    'metal_trash_can': M(512, 3500, 'metal', only=['rust']),
    'trashbag': M(256, 1200, 'fabric'),
    'rubber_boots': M(256, 2500, 'fabric', only=['dirt']),
    'rusted_spade_01': M(256, 800, 'metal'),
    'picke_dirty_01': M(256, 600, 'metal'),
    'watering_can_metal_01': M(256, 1500, 'metal'),
    'wicker_basket_01': M(256, 2500, 'wood'),
    'dead_tree_trunk_02': M(512, 5000, 'wood'),
    'tree_stump_01': M(512, 2500, 'wood'),
    'dry_branches_medium_01': M(256, 3000, 'wood'),
    'plastic_monobloc_chair_01': M(256, 1500, 'wood'),
    'wooden_stool_02': M(256, 600, 'wood'),
}


# Atlas-Gruppen nach Einsatzort, damit jeder Raum mit ein bis zwei Atlanten auskommt
ZONE_WORK = {'steel_frame_shelves_01', 'steel_frame_shelves_03', 'worn_metal_rack', 'metal_tool_chest', 'tool_cart',
             'bench_vice_01', 'old_drill_press', 'Barrel_01', 'barrel_03', 'wooden_crate_01', 'wooden_military_crate',
             'old_military_crate', 'cardboard_box_01', 'old_tyre', 'metal_jerrycan', 'propane_tank',
             'portable_generator', 'portable_welding_cart', 'old_military_compressor', 'wooden_ladder', 'hand_truck',
             'metal_toolbox', 'sledgehammer_01', 'handsaw_wood', 'crowbar_01', 'plastic_crate_02',
             'spray_paint_bottles_02', 'hanging_industrial_lamp', 'utility_box_02', 'power_box_01',
             'vintage_radio_transceiver', 'old_gas_mask', 'rusted_wheel_rim_01', 'clipboard', 'binder_notebook',
             'vintage_oil_lamp'}
ZONE_YARD = {'covered_car', 'concrete_road_barrier', 'metal_trash_can', 'trashbag', 'rubber_boots', 'rusted_spade_01',
             'picke_dirty_01', 'watering_can_metal_01', 'wicker_basket_01', 'dead_tree_trunk_02', 'tree_stump_01',
             'dry_branches_medium_01', 'plastic_monobloc_chair_01', 'barrel_stove', 'industrial_wall_lamp'}


def zone(name):
    return 'work' if name in ZONE_WORK else 'yard' if name in ZONE_YARD else 'home'
