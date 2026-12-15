"""Rendert aus dem exportierten Hausmodell (Cycles/Metal) die 360°-Innenräume, ihre Standbilder und
die Außenansicht und speichert die Blender-Datei. Alle Hausmaße kommen aus dem Export; hier stehen
nur Standpunkte, Licht und Materialfeinheiten.

Alles neu erzeugen (aus sources/grundstueck-3d, in dieser Reihenfolge):
  1. node tools/export_house.mjs
  2. blender --background --factory-startup --python tools/blender_render.py

Optionen hinter „--“:
  --work <Ordner>   Zwischenstand aus Schritt 1 (Standard: $TMPDIR/wohnhaus-214-render)
  --out <Ordner>    Ziel (Standard: public/blender)
  --preview         kleine Auflösung, wenige Samples (zum Einrichten)
  --only eg,og,aussen   nur diese Ansichten
  --no-blend        Blender-Datei nicht schreiben
"""

import argparse
import json
import math
import os
import random
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
MAX_BYTES = 600_000  # je Bild, die Dateien liegen im Git

# Standpunkte in Grundrisskoordinaten (u ab Dautengasse, v ab Grenze 215/3, Höhe über Geschossboden).
# „look“ ist zugleich die Blickrichtung beim Öffnen (Bildmitte der Panoramen).
ROOMS = {
    "eg": {"level": 0, "eye": (5.15, 2.55, 1.52), "look": (10.6, 4.15), "exposure": 2.45, "fill": 7.0},
    "og": {"level": 1, "eye": (7.45, 3.15, 1.55), "look": (3.8, 4.15), "exposure": 2.65, "fill": 8.0},
}
WINDOW_PULL = 0.55  # Helligkeit der Aussicht in den Innenbildern
# Standbild wie der erste Blick in ui/tour.js: 84° Bildwinkel quer, 0,105 rad nach unten
TOUR_PITCH = -0.105
TOUR_HFOV = math.radians(84)
# Außen: Azimut um das Haus (0 = Dautengasse, 90 = Hof, 180 = Garten), Abstand, Augenhöhe über Gelände
OUTSIDE = {"azimuth": 153, "distance": 24.0, "eye": 3.3, "lens": 43, "aim": 3.3, "exposure": -0.2}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(prog="blender_render.py")
    p.add_argument("--work", type=Path, default=Path(tempfile.gettempdir()) / "wohnhaus-214-render")
    p.add_argument("--out", type=Path, default=ROOT / "public" / "blender")
    p.add_argument("--preview", action="store_true")
    p.add_argument("--only", default="eg,og,aussen")
    p.add_argument("--no-blend", action="store_true")
    return p.parse_args(argv)


def b(p):
    """Welt (three.js, Y oben) → Blender (Z oben), wie der glTF-Import."""
    return Vector((p[0], -p[2], p[1]))


class House:
    def __init__(self, meta):
        self.meta = meta
        self.center = meta["center"]
        self.rot = meta["rotationY"]

    def local(self, x, y, z):
        c, s = math.cos(self.rot), math.sin(self.rot)
        cx, cy, cz = self.center
        return b((cx + x * c + z * s, cy + y, cz - x * s + z * c))

    def plan(self, u, v, h):
        return self.local(u - self.meta["length"] / 2, h, v - self.meta["width"] / 2)


# ---------------------------------------------------------------------------
# Materialien
# ---------------------------------------------------------------------------
def base_name(name):
    return name.split("#")[0].split(".")[0]


def principled(mat):
    return next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def rough_stone(mat, scale=14.0, strength=0.9, distance=0.05):
    """Gebrochene Stein- und Putzflächen: feine Unebenheit aus Rauschen."""
    nt = mat.node_tree
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 6.0
    nt.links.new(geo.outputs["Position"], noise.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], principled(mat).inputs["Normal"])


def dim(mat, factor):
    nt = mat.node_tree
    socket = principled(mat).inputs["Base Color"]
    mul = nt.nodes.new("ShaderNodeVectorMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = factor
    if socket.is_linked:
        nt.links.new(socket.links[0].from_socket, mul.inputs[0])
    else:
        mul.inputs[0].default_value = socket.default_value[:3]
    nt.links.new(mul.outputs[0], socket)


def set_glass(ior, view=1.0):
    """Außen spiegeln die Scheiben stärker (Doppelscheibe im Tageslicht), innen bleiben sie klar.
    view < 1 dämpft nur den Blick hinaus (Fensterabzug wie in der Architekturfotografie), nicht das Licht."""
    for mat in bpy.data.materials:
        if mat.node_tree and base_name(mat.name) == "glass":
            for node in mat.node_tree.nodes:
                if node.type == "FRESNEL":
                    node.inputs["IOR"].default_value = ior
                elif node.name == "blick":
                    # jede Scheibe ist ein Quader, der Blick durchquert also zwei Flächen
                    node.inputs[1].default_value = math.sqrt(view) - 1


def glass_shader(mat):
    """Fensterglas als dünne Scheibe: durchsichtig mit Fresnel-Spiegelung, Licht geht ungehindert durch."""
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    tint = nt.nodes.new("ShaderNodeVectorMath")
    tint.operation = "SCALE"
    tint.inputs[0].default_value = (0.93, 0.965, 0.955)
    nt.links.new(tint.outputs[0], clear.inputs["Color"])
    gloss = nt.nodes.new("ShaderNodeBsdfGlossy")
    gloss.inputs["Roughness"].default_value = 0.0
    fresnel = nt.nodes.new("ShaderNodeFresnel")
    fresnel.inputs["IOR"].default_value = 1.45
    path = nt.nodes.new("ShaderNodeLightPath")
    pull = nt.nodes.new("ShaderNodeMath")
    pull.name = "blick"
    pull.operation = "MULTIPLY_ADD"
    pull.inputs[1].default_value = 0.0
    pull.inputs[2].default_value = 1.0
    nt.links.new(path.outputs["Is Camera Ray"], pull.inputs[0])
    nt.links.new(pull.outputs[0], tint.inputs["Scale"])
    seen = nt.nodes.new("ShaderNodeMath")
    seen.operation = "ADD"
    seen.use_clamp = True
    nt.links.new(path.outputs["Is Camera Ray"], seen.inputs[0])
    nt.links.new(path.outputs["Is Glossy Ray"], seen.inputs[1])
    fac = nt.nodes.new("ShaderNodeMath")
    fac.operation = "MULTIPLY"
    nt.links.new(seen.outputs[0], fac.inputs[0])
    nt.links.new(fresnel.outputs[0], fac.inputs[1])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(fac.outputs[0], mix.inputs[0])
    nt.links.new(clear.outputs[0], mix.inputs[1])
    nt.links.new(gloss.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


def world_variation(mat, scale, strength, tint=None):
    """Weiche, weltweite Fleckigkeit gegen sichtbare Kachelung (ersetzt den Shader-Zusatz des Viewers)."""
    nt = mat.node_tree
    bsdf = principled(mat)
    if not bsdf:
        return
    socket = bsdf.inputs["Base Color"]
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 3.0
    nt.links.new(geo.outputs["Position"], noise.inputs["Vector"])
    span = nt.nodes.new("ShaderNodeMapRange")
    span.inputs["From Min"].default_value = 0.3
    span.inputs["From Max"].default_value = 0.7
    span.inputs["To Min"].default_value = 1 - strength
    span.inputs["To Max"].default_value = 1 + strength
    nt.links.new(noise.outputs["Fac"], span.inputs["Value"])
    mul = nt.nodes.new("ShaderNodeVectorMath")
    mul.operation = "MULTIPLY"
    if socket.is_linked:
        nt.links.new(socket.links[0].from_socket, mul.inputs[0])
    else:
        mul.inputs[0].default_value = socket.default_value[:3]
    if tint:
        second = nt.nodes.new("ShaderNodeTexNoise")
        second.inputs["Scale"].default_value = scale * 0.55
        nt.links.new(geo.outputs["Position"], second.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeMix")
        ramp.data_type = "RGBA"
        ramp.inputs["A"].default_value = (1, 1, 1, 1)
        ramp.inputs["B"].default_value = (*tint, 1)
        gate = nt.nodes.new("ShaderNodeMapRange")
        gate.inputs["From Min"].default_value = 0.45
        gate.inputs["From Max"].default_value = 0.65
        nt.links.new(second.outputs["Fac"], gate.inputs["Value"])
        nt.links.new(gate.outputs["Result"], ramp.inputs["Factor"])
        both = nt.nodes.new("ShaderNodeVectorMath")
        both.operation = "MULTIPLY"
        nt.links.new(span.outputs["Result"], both.inputs[0])
        nt.links.new(ramp.outputs["Result"], both.inputs[1])
        nt.links.new(both.outputs[0], mul.inputs[1])
    else:
        nt.links.new(span.outputs["Result"], mul.inputs[1])
    nt.links.new(mul.outputs[0], socket)


VARIATION = {  # Material → (Frequenz 1/m, Stärke, Zweitton)
    "plaster": (0.6, 0.045, None),
    "stonePlinth": (0.8, 0.12, None),
    "sandstone": (1.8, 0.12, None),
    "grass": (0.35, 0.3, (1.25, 1.08, 0.7)),
    "meadow": (0.12, 0.35, (1.3, 1.05, 0.65)),
    "asphalt": (0.4, 0.14, None),
    "paving": (0.7, 0.14, None),
    "gravel": (0.6, 0.12, None),
    "neighbor": (1.3, 0.16, (0.86, 0.82, 0.76)),  # fleckiger Altputz, auch durchs Fenster erkennbar
    "aussenanlagen": (3.2, 0.3, (1.12, 0.96, 0.84)),  # Bruchsteinmauer
    "neighborRoof": (0.5, 0.14, None),
}


def tune_materials():
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        name = base_name(mat.name)
        if name == "glass":
            glass_shader(mat)
            continue
        bsdf = principled(mat)
        if not bsdf:
            continue
        if name in VARIATION:
            world_variation(mat, *VARIATION[name])
        if name == "aussenanlagen":
            rough_stone(mat)
        elif name == "neighbor":
            dim(mat, (0.7, 0.64, 0.55))  # Nachbarn treten zurück und lesen sich nicht als Milchglas
            rough_stone(mat, 22.0, 0.5, 0.03)
        elif name == "neighborRoof":
            dim(mat, (0.78, 0.78, 0.78))
        if name == "lamp":
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.72, 0.42, 1)
            bsdf.inputs["Emission Strength"].default_value = 0.25
        elif name == "mirror":
            bsdf.inputs["Metallic"].default_value = 1.0
            bsdf.inputs["Roughness"].default_value = 0.02
        elif name in ("plasterInner",):
            bsdf.inputs["Specular IOR Level"].default_value = 0.25


def flat_material(name, color, rough=0.8, translucent=0.0, variation=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = principled(mat)
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Specular IOR Level"].default_value = 0.2
    colour = None
    if variation:
        info = nt.nodes.new("ShaderNodeObjectInfo")
        span = nt.nodes.new("ShaderNodeMapRange")
        span.inputs["To Min"].default_value = 1 - variation
        span.inputs["To Max"].default_value = 1 + variation
        nt.links.new(info.outputs["Random"], span.inputs["Value"])
        mul = nt.nodes.new("ShaderNodeVectorMath")
        mul.operation = "MULTIPLY"
        mul.inputs[0].default_value = color
        nt.links.new(span.outputs["Result"], mul.inputs[1])
        colour = mul.outputs[0]
        nt.links.new(colour, bsdf.inputs["Base Color"])
    if translucent:
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        through = nt.nodes.new("ShaderNodeBsdfTranslucent")
        through.inputs["Color"].default_value = (*(min(1, c * 1.8) for c in color), 1)
        if colour:
            nt.links.new(colour, through.inputs["Color"])
        mix = nt.nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = translucent
        nt.links.new(bsdf.outputs[0], mix.inputs[1])
        nt.links.new(through.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# Bepflanzung: Laub aus dem Viewer, Grashalme prozedural als Geometry Nodes (klein in der Datei)
# ---------------------------------------------------------------------------
def card_object(name, faces, material):
    verts, polys = [], []
    for quad in faces:
        start = len(verts)
        verts.extend(quad)
        polys.append(tuple(range(start, start + len(quad))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], polys)
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.hide_render = True
    obj.hide_viewport = True
    return obj


def grass_tuft(name, material, rng, height, spread):
    faces = []
    for _ in range(9):
        root = Vector((rng.uniform(-spread, spread), rng.uniform(-spread, spread), -0.005))
        angle = rng.uniform(0, 6.3)
        lean = Vector((math.cos(angle), math.sin(angle), 0))
        side = Vector((-lean.y, lean.x, 0)) * rng.uniform(0.0025, 0.0045)
        h = height * rng.uniform(0.55, 1.15)
        mid = root + lean * h * 0.18 + Vector((0, 0, h * 0.65))
        tip = root + lean * h * 0.55 + Vector((0, 0, h))
        faces.append([root - side, root + side, mid + side * 0.7, mid - side * 0.7])
        faces.append([mid - side * 0.7, mid + side * 0.7, tip])
    return card_object(name, faces, material)


def scatter_group(name, card, density, *, core=None, centre=None, radius=None, upright=False, scale=(0.75, 1.25)):
    """Knotengruppe: card auf die Oberfläche streuen. core = Material des geschrumpften Kerns (Laub)."""
    g = bpy.data.node_groups.new(name, "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    n, link = g.nodes, g.links.new
    inp, out = n.new("NodeGroupInput"), n.new("NodeGroupOutput")
    me = n.new("GeometryNodeSelfObject")
    info = n.new("GeometryNodeObjectInfo")
    link(me.outputs[0], info.inputs["Object"])
    split = n.new("ShaderNodeSeparateXYZ")
    link(info.outputs["Scale"], split.inputs[0])
    area = n.new("ShaderNodeMath")  # Flächenfaktor des Objekts, damit die Dichte je m² gilt
    area.operation = "MULTIPLY"
    link(split.outputs["X"], area.inputs[0])
    link(split.outputs["Z"], area.inputs[1])
    dens = n.new("ShaderNodeMath")
    dens.operation = "MULTIPLY"
    dens.inputs[0].default_value = density
    link(area.outputs[0], dens.inputs[1])
    points = n.new("GeometryNodeDistributePointsOnFaces")
    link(inp.outputs[0], points.inputs["Mesh"])
    link(dens.outputs[0], points.inputs["Density"])
    if centre is not None:
        pos = n.new("GeometryNodeInputPosition")
        dist = n.new("ShaderNodeVectorMath")
        dist.operation = "DISTANCE"
        link(pos.outputs[0], dist.inputs[0])
        dist.inputs[1].default_value = centre
        near = n.new("FunctionNodeCompare")
        near.operation = "LESS_THAN"
        link(dist.outputs["Value"], near.inputs[0])
        near.inputs[1].default_value = radius
        link(near.outputs[0], points.inputs["Selection"])
    source = n.new("GeometryNodeObjectInfo")
    source.inputs["Object"].default_value = card
    inst = n.new("GeometryNodeInstanceOnPoints")
    link(points.outputs["Points"], inst.inputs["Points"])
    link(source.outputs["Geometry"], inst.inputs["Instance"])
    turn = n.new("FunctionNodeRandomValue")
    turn.data_type = "FLOAT_VECTOR"
    turn.inputs["Min"].default_value = (0, 0, 0) if upright else (-3.14, -3.14, -3.14)
    turn.inputs["Max"].default_value = (0, 0, 6.28) if upright else (3.14, 3.14, 3.14)
    euler = n.new("FunctionNodeEulerToRotation")
    link(turn.outputs[0], euler.inputs[0])
    link(euler.outputs[0], inst.inputs["Rotation"])
    size = n.new("FunctionNodeRandomValue")
    size.data_type = "FLOAT"
    size.inputs["Min"].default_value, size.inputs["Max"].default_value = scale
    link(size.outputs["Value"], size_scale(n, link, info.outputs["Scale"], inst))
    join = n.new("GeometryNodeJoinGeometry")
    link(inst.outputs["Instances"], join.inputs[0])
    if core:
        shrink = n.new("GeometryNodeSetPosition")
        normal = n.new("GeometryNodeInputNormal")
        inward = n.new("ShaderNodeVectorMath")
        inward.operation = "SCALE"
        link(normal.outputs[0], inward.inputs[0])
        inward.inputs["Scale"].default_value = -0.16
        link(inp.outputs[0], shrink.inputs["Geometry"])
        link(inward.outputs[0], shrink.inputs["Offset"])
        paint = n.new("GeometryNodeSetMaterial")
        paint.inputs["Material"].default_value = core
        link(shrink.outputs[0], paint.inputs["Geometry"])
        link(paint.outputs[0], join.inputs[0])
    else:
        link(inp.outputs[0], join.inputs[0])
    link(join.outputs[0], out.inputs[0])
    return g


def size_scale(n, link, object_scale, instancer):
    """Zufallsgröße durch die Objektskalierung teilen, damit Blätter auf großen Büschen nicht wachsen."""
    divide = n.new("ShaderNodeVectorMath")
    divide.operation = "DIVIDE"
    value = n.new("ShaderNodeCombineXYZ")
    share = n.new("NodeReroute")  # eine Zufallszahl für alle drei Achsen
    for axis in ("X", "Y", "Z"):
        link(share.outputs[0], value.inputs[axis])
    link(value.outputs[0], divide.inputs[0])
    link(object_scale, divide.inputs[1])
    link(divide.outputs[0], instancer.inputs["Scale"])
    return share.inputs[0]


LEAF_GAIN = 1.7  # die Viewer-Farben rechnen mit mehr Grundlicht als Cycles


def shade_leaves(mesh, done):
    """Blattkarten des Viewers für Cycles herrichten: echte Flächennormalen (die nach außen gebogenen
    Normalen werden sonst schwarz) und durchscheinendes Laub."""
    bent = mesh.attributes.get("custom_normal")
    if bent:
        mesh.attributes.remove(bent)
    mesh.polygons.foreach_set("use_smooth", [False] * len(mesh.polygons))
    mat = mesh.materials[0]
    if mat.name in done:
        return
    done.add(mat.name)
    nt = mat.node_tree
    bsdf = principled(mat)
    bsdf.inputs["Specular IOR Level"].default_value = 0.2
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    base = bsdf.inputs["Base Color"]
    colour = nt.nodes.new("ShaderNodeVectorMath")
    colour.operation = "SCALE"
    colour.inputs["Scale"].default_value = LEAF_GAIN
    if base.links:
        nt.links.new(base.links[0].from_socket, colour.inputs[0])
    else:
        colour.inputs[0].default_value = base.default_value[:3]
    nt.links.new(colour.outputs[0], base)
    through = nt.nodes.new("ShaderNodeBsdfTranslucent")
    nt.links.new(colour.outputs[0], through.inputs["Color"])
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = 0.45
    nt.links.new(bsdf.outputs[0], mix.inputs[1])
    nt.links.new(through.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


def plant(house):
    rng = random.Random(214)
    done = set()
    for obj in list(bpy.context.scene.collection.all_objects):
        if obj.type == "MESH" and obj.data.materials and base_name(obj.data.materials[0].name) == "foliage":
            shade_leaves(obj.data, done)
    print(f"LAUB {len(done)} Töne", flush=True)

    centre = house.plan(8.0, 3.6, 0)
    lawn = flat_material("Halm", (0.12, 0.17, 0.04), 0.65, translucent=0.35, variation=0.4)
    meadow = flat_material("Wiesenhalm", (0.2, 0.21, 0.065), 0.7, translucent=0.35, variation=0.45)
    short = scatter_group("Rasen", grass_tuft("Grasbüschel", lawn, rng, 0.075, 0.05), 190.0,
                          centre=centre, radius=27.0, upright=True)
    tall = scatter_group("Wiese", grass_tuft("Wiesenbüschel", meadow, rng, 0.17, 0.09), 26.0,
                         centre=centre, radius=45.0, upright=True)
    for obj in list(bpy.context.scene.collection.all_objects):
        if obj.type != "MESH" or not obj.data.materials or obj.hide_render:
            continue
        name = base_name(obj.data.materials[0].name)
        if name == "grass":
            obj.modifiers.new("Halme", "NODES").node_group = short
        elif name == "meadow":
            obj.modifiers.new("Halme", "NODES").node_group = tall


# ---------------------------------------------------------------------------
# Himmel, Sonne und Fensterportale
# ---------------------------------------------------------------------------
def sky_world(sun_dir):
    """Heller Nachmittagshimmel mit lockeren Wolken (wie im Viewer), Sonne als eigene Lampe."""
    world = bpy.data.worlds.new("Himmel")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    link = nt.links.new

    def node(kind, **values):
        item = nt.nodes.new(kind)
        for key, value in values.items():
            setattr(item, key, value)
        return item

    def math_(op, a, bb=None, clamp=False):
        m = node("ShaderNodeMath", operation=op, use_clamp=clamp)
        for i, value in enumerate((a, bb)):
            if value is None:
                continue
            if isinstance(value, (int, float)):
                m.inputs[i].default_value = value
            else:
                link(value, m.inputs[i])
        return m.outputs[0]

    def span(value, lo, hi, to_lo=0.0, to_hi=1.0):
        m = node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        link(value, m.inputs["Value"])
        m.inputs["From Min"].default_value, m.inputs["From Max"].default_value = lo, hi
        m.inputs["To Min"].default_value, m.inputs["To Max"].default_value = to_lo, to_hi
        return m.outputs["Result"]

    def mix(factor, a, bb):
        m = node("ShaderNodeMix", data_type="RGBA")
        if isinstance(factor, (int, float)):
            m.inputs["Factor"].default_value = factor
        else:
            link(factor, m.inputs["Factor"])
        for key, value in (("A", a), ("B", bb)):
            socket = next(s for s in m.inputs if s.name == key and s.type == "RGBA")
            if isinstance(value, tuple):
                socket.default_value = (*value, 1)
            else:
                link(value, socket)
        return next(s for s in m.outputs if s.type == "RGBA")

    coords = node("ShaderNodeTexCoord")
    xyz = node("ShaderNodeSeparateXYZ")
    link(coords.outputs["Generated"], xyz.inputs[0])
    z = xyz.outputs["Z"]
    sky = mix(span(z, 0.0, 0.2), (0.76, 0.79, 0.80), (0.30, 0.50, 0.86))
    sky = mix(span(z, 0.1, 0.7), sky, (0.10, 0.22, 0.62))
    lift = math_("ADD", math_("MAXIMUM", z, 0.0), 0.2)
    flat = node("ShaderNodeCombineXYZ")
    link(math_("DIVIDE", xyz.outputs["X"], lift), flat.inputs["X"])
    link(math_("DIVIDE", xyz.outputs["Y"], lift), flat.inputs["Y"])
    noise = node("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.15
    noise.inputs["Detail"].default_value = 9.0
    noise.inputs["Roughness"].default_value = 0.62
    link(flat.outputs[0], noise.inputs["Vector"])
    cloud = math_("MULTIPLY", span(noise.outputs["Fac"], 0.5, 0.72), span(z, 0.02, 0.2))
    sky = mix(cloud, sky, (1.05, 1.02, 0.98))
    dot = node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    link(coords.outputs["Generated"], dot.inputs[0])
    dot.inputs[1].default_value = sun_dir
    glow = math_("POWER", math_("MAXIMUM", dot.outputs["Value"], 0.0), 28.0)
    warm = node("ShaderNodeVectorMath", operation="SCALE")
    warm.inputs[0].default_value = (0.9, 0.65, 0.4)
    link(glow, warm.inputs["Scale"])
    total = node("ShaderNodeVectorMath", operation="ADD")
    link(sky, total.inputs[0])
    link(warm.outputs[0], total.inputs[1])
    # unter dem Horizont: dunstige Landschaft
    land = mix(span(z, -0.35, -0.01), (0.12, 0.13, 0.07), (0.45, 0.47, 0.40))
    full = mix(span(z, -0.012, 0.004), land, total.outputs[0])
    # ferne bewaldete Höhenzüge statt einer geraden Horizontlinie
    az = math_("ARCTAN2", xyz.outputs["Y"], xyz.outputs["X"])
    around = node("ShaderNodeCombineXYZ")
    link(math_("COSINE", az), around.inputs["X"])
    link(math_("SINE", az), around.inputs["Y"])
    ridges = []
    for scale, amount in ((2.2, 0.075), (30.0, 0.008)):
        n = node("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 4.0
        link(around.outputs[0], n.inputs["Vector"])
        ridges.append(math_("MULTIPLY", math_("SUBTRACT", n.outputs["Fac"], 0.34), amount))
    crest = math_("ADD", ridges[0], ridges[1])
    below = span(math_("SUBTRACT", crest, z), -0.0015, 0.0015)
    above_ground = span(z, -0.03, -0.012)
    hill = mix(span(z, -0.01, 0.04), (0.20, 0.25, 0.17), (0.25, 0.33, 0.34))
    full = mix(math_("MULTIPLY", below, above_ground), full, hill)
    background = node("ShaderNodeBackground")
    background.inputs["Strength"].default_value = 1.0
    link(full, background.inputs["Color"])
    out = node("ShaderNodeOutputWorld")
    link(background.outputs[0], out.inputs["Surface"])


def lights(house):
    sun_dir = b(house.meta["sun"]).normalized()
    sky_world(sun_dir)
    sun = bpy.data.lights.new("Sonne", "SUN")
    sun.energy = 4.6
    sun.color = (1.0, 0.89, 0.74)
    sun.angle = math.radians(0.6)
    obj = bpy.data.objects.new("Sonne", sun)
    bpy.context.scene.collection.objects.link(obj)
    obj.rotation_euler = sun_dir.to_track_quat("Z", "Y").to_euler()

    fill = []
    # Portale in den Fensteröffnungen: lenken die Strahlen zum Himmel, sonst rauschen die Innenräume
    for opening in house.meta["openings"]:
        if opening["level"] == "dach" or opening["id"] == "T_haupt":
            continue
        outside, inside = b(opening["outside"]), b(opening["inside"])
        inward = (inside - outside).normalized()
        lamp = bpy.data.lights.new("Portal " + opening["id"], "AREA")
        lamp.shape = "RECTANGLE"
        lamp.size, lamp.size_y = opening["width"], opening["height"]
        lamp.cycles.is_portal = True
        portal = bpy.data.objects.new(lamp.name, lamp)
        bpy.context.scene.collection.objects.link(portal)
        portal.location = inside + inward * 0.02
        portal.rotation_euler = inward.to_track_quat("-Z", "Y").to_euler()
        # Aufhellung wie beim Architekturfoto: schwaches Himmelslicht aus jedem Fenster, unsichtbar
        soft = bpy.data.lights.new("Fensterlicht " + opening["id"], "AREA")
        soft.shape = "RECTANGLE"
        soft.size, soft.size_y = opening["width"], opening["height"]
        soft.color = (0.9, 0.94, 1.0)
        area = bpy.data.objects.new(soft.name, soft)
        bpy.context.scene.collection.objects.link(area)
        area.location = inside + inward * 0.06
        area.rotation_euler = portal.rotation_euler
        area.visible_camera = False
        area.visible_glossy = False
        fill.append((area, opening["width"] * opening["height"]))
    return fill


def set_fill(fill, power):
    """Fensterlicht in Watt je m² Öffnung; 0 schaltet es ab (Außenansicht)."""
    for obj, area in fill:
        obj.hide_render = power <= 0
        obj.data.energy = power * area


# ---------------------------------------------------------------------------
# Kameras
# ---------------------------------------------------------------------------
def camera(name, location, forward):
    data = bpy.data.cameras.new(name)
    data.clip_start, data.clip_end = 0.05, 2000
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = forward.to_track_quat("-Z", "Y").to_euler()
    return obj


def room_cameras(house, key):
    room = ROOMS[key]
    floor = room["level"] * house.meta["okffOg"]
    u, v, h = room["eye"]
    eye = house.plan(u, v, floor + h)
    ahead = house.plan(*room["look"], floor + h) - eye
    ahead.z = 0
    ahead.normalize()
    pano = camera(f"{key.upper()} · 360°", eye, ahead)
    pano.data.type = "PANO"
    pano.data.panorama_type = "EQUIRECTANGULAR"
    tilted = ahead * math.cos(TOUR_PITCH) + Vector((0, 0, math.sin(TOUR_PITCH)))
    still = camera(f"{key.upper()} · Blick", eye, tilted)
    still.data.sensor_width, still.data.sensor_fit = 36, "HORIZONTAL"
    still.data.lens = 18 / math.tan(TOUR_HFOV / 2)
    return pano, still


def outside_camera(house):
    az = math.radians(OUTSIDE["azimuth"])
    anchor = house.local(0.6, 0, 0)
    offset = b((math.sin(az), 0, math.cos(az))) * OUTSIDE["distance"]
    spot = anchor + offset
    hit, location, *_ = bpy.context.scene.ray_cast(
        bpy.context.evaluated_depsgraph_get(), Vector((spot.x, spot.y, 40)), Vector((0, 0, -1)))
    ground = location.z if hit else anchor.z
    spot.z = ground + OUTSIDE["eye"]
    ahead = Vector((anchor.x - spot.x, anchor.y - spot.y, 0))
    distance = ahead.length
    cam = camera("Gartenseite", spot, ahead.normalized())
    cam.data.sensor_width, cam.data.sensor_fit = 36, "HORIZONTAL"
    cam.data.lens = OUTSIDE["lens"]
    # Kamera bleibt waagerecht (senkrechte Kanten bleiben senkrecht), das Bild wird verschoben
    cam.data.shift_y = (anchor.z + OUTSIDE["aim"] - spot.z) / distance * OUTSIDE["lens"] / 36
    return cam


# ---------------------------------------------------------------------------
# Rendern
# ---------------------------------------------------------------------------
def setup_cycles(preview):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    gpu = False
    for device in prefs.devices:
        device.use = device.type == "METAL"
        gpu = gpu or device.use
    scene.cycles.device = "GPU" if gpu else "CPU"
    print("GERÄT", scene.cycles.device, [d.name for d in prefs.devices if d.use], flush=True)
    c = scene.cycles
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.05 if preview else 0.012
    c.max_bounces = 12
    c.diffuse_bounces = 8
    c.glossy_bounces = 4
    c.transparent_max_bounces = 24
    c.sample_clamp_indirect = 8.0
    c.blur_glossy = 0.8
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.denoising_use_gpu = gpu
    scene.render.use_persistent_data = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.film_transparent = False


def render(cam, path, size, samples, exposure):
    scene = bpy.context.scene
    scene.camera = cam
    scene.cycles.samples = samples
    scene.view_settings.exposure = exposure
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    bpy.ops.render.render(write_still=False)
    image = bpy.data.images["Render Result"]
    settings = scene.render.image_settings
    settings.file_format = "WEBP"
    settings.color_mode = "RGB"
    for quality in (90, 86, 82, 76, 70, 62, 54):
        settings.quality = quality
        image.save_render(str(path), scene=scene)
        if path.stat().st_size <= MAX_BYTES:
            break
    print(f"BILD {path.name} {size[0]}x{size[1]} q{quality} {path.stat().st_size / 1000:.0f} kB", flush=True)


def main():
    args = parse_args()
    only = set(args.only.split(","))
    meta = json.loads((args.work / "render.json").read_text(encoding="utf-8"))
    house = House(meta)
    args.out.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.work / "render.glb"))
    bpy.context.scene.name = "Wohnhaus 214"
    tune_materials()
    plant(house)
    fill = lights(house)
    setup_cycles(args.preview)
    bpy.context.view_layer.update()

    cams = {key: room_cameras(house, key) for key in ROOMS}
    outside = outside_camera(house)
    small = args.preview

    if "aussen" in only:
        set_fill(fill, 0)
        set_glass(2.1)
        render(outside, args.out / "aussen.webp", (900, 600) if small else (2100, 1400), 48 if small else 224,
               OUTSIDE["exposure"])
    for key, (pano, still) in cams.items():
        if key not in only:
            continue
        exposure = ROOMS[key]["exposure"]
        set_fill(fill, ROOMS[key]["fill"])
        set_glass(1.45, WINDOW_PULL)
        render(pano, args.out / f"{key}.webp", (1536, 768) if small else (4096, 2048), 48 if small else 256, exposure)
        render(still, args.out / f"{key}-blick.webp", (750, 470) if small else (1500, 940), 64 if small else 256,
               exposure)

    if not args.no_blend:
        set_fill(fill, 0)
        set_glass(2.1)
        scene = bpy.context.scene
        scene.camera = outside
        scene.view_settings.exposure = OUTSIDE["exposure"]
        scene.render.resolution_x, scene.render.resolution_y = 2100, 1400
        scene.cycles.samples = 224
        scene.render.filepath = "//Hausansicht.webp"
        for screen in bpy.data.screens:  # der Dateibrowser im Layout merkt sich sonst den Benutzerordner
            for area in screen.areas:
                for space in area.spaces:
                    if space.type == "FILE_BROWSER" and space.params:
                        space.params.directory = b"x" * 600  # Pufferreste überschreiben
                        space.params.directory = b"//"
        bpy.ops.file.pack_all()
        bpy.context.preferences.filepaths.save_version = 0
        target = args.out / "Wohnhaus-214.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True, relative_remap=False)
        print(f"BLEND {target.stat().st_size / 1e6:.2f} MB", flush=True)


if __name__ == "__main__":
    main()
