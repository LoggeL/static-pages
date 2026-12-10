"""Gemeinsame Pfade für die Level-Pipeline (läuft in Blender und in System-Python)."""
import os

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../..'))
SRC = os.path.join(REPO, 'sources/bodycam-demo/blender/level')
OUT = os.path.join(REPO, 'public/bodycam-demo/assets/level')
# Rohdaten und Zwischenstände liegen außerhalb des Repos
SCRATCH = os.environ.get('BODYCAM_RAW', os.path.join(os.path.expanduser('~'), '.cache', 'bodycam-demo'))
RAW = os.path.join(SCRATCH, 'raw/level')
WORK = os.path.join(SCRATCH, 'work/level')
TEX = os.path.join(WORK, 'tex')          # fertige Materialtexturen (WebP) + materials.json
BAKE = os.path.join(WORK, 'bake')        # rohe Lightmaps
BLEND = os.path.join(WORK, 'level.blend')

for d in (WORK, TEX, BAKE, OUT):
    os.makedirs(d, exist_ok=True)

LM_SIZE = 2048
ATLAS_SIZE = 2048
