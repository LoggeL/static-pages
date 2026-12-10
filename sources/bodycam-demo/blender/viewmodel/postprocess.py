#!/usr/bin/env python3
# Stufe 4: Handposen als Animationsclips (nur Finger-Rotationen) in das GLB schreiben, Anker pruefen,
# Ergebnis an den Zielpfad. Aufruf: python3 postprocess.py <arbeitsordner> <roh.glb> <ziel.glb>
import json
import math
import os
import struct
import sys
import numpy as np


def read_glb(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    off = 20 + n
    m = struct.unpack('<I', b[off:off + 4])[0]
    return j, bytearray(b[off + 8:off + 8 + m])


def write_glb(path, j, bin_):
    while len(bin_) % 4:
        bin_.append(0)
    j['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942))
        f.write(bin_)


def qmul(a, b):     # [x,y,z,w]
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]


def qmat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def local_matrix(n):
    m = np.eye(4)
    if 'matrix' in n:
        return np.array(n['matrix']).reshape(4, 4).T
    r = qmat(n.get('rotation', [0, 0, 0, 1]))
    s = np.diag(n.get('scale', [1, 1, 1]))
    m[:3, :3] = r @ s
    m[:3, 3] = n.get('translation', [0, 0, 0])
    return m


def world_matrices(j):
    out = {}

    def walk(i, parent):
        w = parent @ local_matrix(j['nodes'][i])
        out[j['nodes'][i].get('name', str(i))] = w
        for c in j['nodes'][i].get('children', []):
            walk(c, w)

    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    return out


def add_accessor(j, bin_, arr, type_, minmax=False):
    while len(bin_) % 4:
        bin_.append(0)
    data = np.asarray(arr, np.float32)
    off = len(bin_)
    bin_.extend(data.tobytes())
    j['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': data.nbytes})
    acc = {'bufferView': len(j['bufferViews']) - 1, 'componentType': 5126, 'count': len(data), 'type': type_}
    if minmax:
        acc['min'] = [float(data.min())]
        acc['max'] = [float(data.max())]
    j['accessors'].append(acc)
    return len(j['accessors']) - 1


def main():
    work, src, dst = sys.argv[1:4]
    poses = json.load(open(os.path.join(work, 'poses.json')))
    j, bin_ = read_glb(src)
    idx = {n.get('name'): i for i, n in enumerate(j['nodes'])}
    t_acc = add_accessor(j, bin_, np.array([0.0, 1.0 / 30], np.float32), 'SCALAR', minmax=True)
    j['animations'] = []
    for name, bones in poses['poses'].items():
        samplers, channels = [], []
        for bone, (w, x, y, z) in bones.items():
            node = j['nodes'][idx[bone]]
            rest = node.get('rotation', [0, 0, 0, 1])
            q = qmul(rest, [x, y, z, w])
            ln = math.sqrt(sum(v * v for v in q))
            q = [v / ln for v in q]
            out = add_accessor(j, bin_, np.array([q, q], np.float32), 'VEC4')
            samplers.append({'input': t_acc, 'output': out, 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': idx[bone], 'path': 'rotation'}})
        j['animations'].append({'name': name, 'samplers': samplers, 'channels': channels})

    # Anker pruefen: erwartete Knochenlage in glTF = C @ Blender-Knochenmatrix
    C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)
    wm = world_matrices(j)
    worst = 0.0
    for name, M in poses['anchors_blender_mm'].items():
        M = np.array(M, float)
        M[:3, 3] *= 0.001
        exp = C @ M
        got = wm[name]
        err = np.abs(exp - got).max()
        worst = max(worst, err)
    print('anker max. Abweichung', round(float(worst), 6))
    for b in ('upperarm_R', 'forearm_R', 'hand_R', 'hand_L', 'index_01_R'):
        m = wm[b]
        print(f'{b:12s} pos', np.round(m[:3, 3], 4), 'X', np.round(m[:3, 0], 2), 'Y', np.round(m[:3, 1], 2), 'Z',
              np.round(m[:3, 2], 2))
    write_glb(dst, j, bin_)
    tris = {}
    for n in j['nodes']:
        if 'mesh' in n:
            t = sum(j['accessors'][p['indices']]['count'] // 3 for p in j['meshes'][n['mesh']]['primitives'])
            tris[n['name']] = t
    print('dreiecke', sum(tris.values()), tris)
    imgs = {im.get('name'): j['bufferViews'][im['bufferView']]['byteLength'] for im in j['images']}
    print('texturen KiB', {k: round(v / 1024) for k, v in imgs.items()})
    print('datei', os.path.getsize(dst), 'Bytes ->', dst)


if __name__ == '__main__':
    main()
