"""SketchUp 파일(.skp)을 읽어 viewer.js가 그릴 자료로 바꾼다. 파일을 고치지 않고, 네트워크도 쓰지 않는다.

쓰는 법: read.py 입력.skp 출력.bin
읽지 못하면 {"code", "version"} JSON을 표준 오류에 남긴다.
출력: [u32 머리글 길이][머리글 JSON][4바이트 정렬된 자료]. 좌표는 미터, Y가 위쪽이다.
"""
import gc
import json
import math
import pathlib
import re
import struct
import sys
import traceback
from array import array

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent / "vendor"))
from openskp import SkpFile  # noqa: E402
from openskp.instanced_scene import build_instanced_scene  # noqa: E402

INCH = 0.0254
NEWEST = 27  # 실제 파일로 확인한 가장 새 버전(SketchUp 2027)


def point(p, scale=INCH):
    return [p[0] * scale, p[2] * scale, -p[1] * scale]


def camera(c, name=""):
    return {"name": name, "eye": point(c.eye), "target": point(c.target), "up": point(c.up, 1), "fov": c.fov, "parallel": c.parallel, "height": c.ortho_height * INCH}


def multiply(a, b):
    return [sum(a[k * 4 + r] * b[c * 4 + k] for k in range(4)) for c in range(4) for r in range(4)]


def major(path):
    """머리글에 적힌 SketchUp 버전 번호. {27.0.267}이면 27, 없으면 0."""
    with open(path, "rb") as f:
        found = re.search(r"\{(\d+)\.", f.read(512)[6:].decode("utf-16-le", "ignore"))
    return int(found[1]) if found else 0


def hidden_in(page, node, node_id, layer_hidden):
    """page가 None이면 파일을 저장할 때의 상태, 아니면 그 장면에서 (태그가 꺼져 있는지, 개체를 따로 숨겼는지)."""
    layer = layer_hidden.get(node.layer) if page is None or page.use_hidden_layers is False else node.layer in page.hidden_layers
    own = node.hidden if page is None or not page.use_hidden_objects or node_id is None else node_id in page.hidden_entity_ids
    return bool(layer), bool(own)


# 작성자가 태그, 그룹, 컴포넌트에 붙인 이름에서 건축 요소를 안다. 이름이 없으면 모르는 채로 둔다.
KINDS = [
    ("light", r"조명|매입등|펜던트|샹들리에|전등|lamp|\blight|chandelier|pendant|downlight"), ("ceiling", r"천장|천정|ceiling"),
    ("column", r"기둥|column|pillar"), ("shelf", r"책장|서가|책꽂이|bookshel|bookcase|\bbilly_"), ("seat", r"의자|소파|테이블|책상|chair|\bsofa|loveseat|\btable|\bbench|\bdesk|_table_|\bstool"), ("door", r"출입문|도어|\bdoor|entrance"), ("glass", r"유리|창호|\b창|window|glazing|glass"),
]


def kind_of(name, parent):
    return next((k for k, words in KINDS if re.search(words, name, re.I)), parent)


def read(path):
    skp = SkpFile.open(path)
    model = skp.parse()
    # skp.build_instanced_scene()은 파일을 처음부터 다시 해석한다. 이미 읽은 값을 넘겨 시간을 절반으로 줄인다.
    scene = build_instanced_scene(skp._parsed, include_curve_sets=False)
    blob = bytearray()

    def put(data):
        start = len(blob)
        blob.extend(data)
        blob.extend(b"\0" * (-len(blob) % 4))
        return start

    definitions = model.definitions if isinstance(model.definitions, dict) else {d.id: d for d in model.definitions}
    pages = [p for p in model.pages if p.eye and p.target and p.up]
    states = [None, *pages]  # 0번은 저장할 때의 화면, 그다음은 장면마다 하나씩

    # 같은 컴포넌트는 형상을 한 번만 담고 놓인 위치(행렬)만 모은다. 위치마다 어느 상태에서 보이는지 함께 적는다.
    placed = {}

    # 상태마다 () = 보임, (태그 번호들) = 그 태그를 켜면 보임, None = 개체를 따로 숨김
    tags = []

    def walk(node, parent, seen, instances, node_id=None, label="", kind=""):
        now = []
        for page, before in zip(states, seen):
            layer, own = hidden_in(page, node, node_id, scene.layer_hidden)
            if before is None or own:
                now.append(None)
                continue
            if layer and node.layer not in tags:
                tags.append(node.layer)
            now.append(tuple(sorted({*before, tags.index(node.layer)})) if layer else before)
        seen = tuple(now)
        if all(s is None for s in seen):
            return
        # 개체 이름이 태그 이름보다 자세하다. '천장 및 조명' 태그 안의 '매입등'은 조명이다.
        kind = kind_of(label, kind_of(node.layer or "", kind))
        world = multiply(parent, node.matrix)
        if node.mesh_resource_id:
            placed.setdefault(node.mesh_resource_id, []).append((world, seen, kind))
        # 장면은 숨긴 개체를 번호로 적는다. 번호는 정의 쪽에 있고 순서가 같다.
        known = instances if len(instances) == len(node.children) else [None] * len(node.children)
        for child, i in zip(node.children, known):
            inner = definitions.get(i.ref_idx) if i else None
            walk(child, world, seen, inner.instances if inner else [], i.id if i else None, f"{i.name or ''} {inner.name if inner else ''}" if i else "", kind)

    walk(scene.scene_hierarchy, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], ((),) * len(states), model.root.instances)

    low, high = [math.inf] * 3, [-math.inf] * 3
    meshes = []
    doors = []
    for mesh in scene.mesh_resources:
        spots = placed.get(mesh.id)
        if not spots:
            continue
        # 뒤집어 놓은 컴포넌트는 면의 앞뒤가 바뀌므로 따로 그린다.
        sides = {}
        points = np.concatenate([np.asarray(p.positions, dtype="f8").reshape(-1, 3) for p in mesh.primitives if len(p.indices)] or [np.empty((0, 3))])
        corners = np.array(np.meshgrid(*zip(points.min(0), points.max(0)))).reshape(3, -1) if len(points) else None
        for m, seen, kind in spots:
            det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5])
            sides.setdefault((det < 0, seen, kind), []).extend(m)
            if corners is not None and (seen[0] == () or kind == "door"):
                spot = np.array(m).reshape(4, 4).T
                at = spot[:3, :3] @ corners + spot[:3, 3:]
                if seen[0] == ():
                    low, high = np.minimum(low, at.min(1)), np.maximum(high, at.max(1))
                if kind == "door":
                    doors.append([round(float(v), 2) for v in at.mean(1)])
        parts = [
            {"positions": put(array("f", p.positions).tobytes()), "uvs": put(array("f", p.uvs).tobytes()) if len(p.uvs) else -1,
             "vertices": len(p.positions) // 3, "indices": put(array("I", p.indices).tobytes()), "count": len(p.indices), "material": p.material_index}
            for p in mesh.primitives if len(p.indices)
        ]
        lines = array("f")
        d = model.root if mesh.definition_id in ("ROOT", model.root.id) else definitions.get(mesh.definition_id)
        if d:
            for e in d.edges.values():
                if e.soft or e.smooth or e.hidden:
                    continue
                a, b = d.vertices.get(e.v1_id), d.vertices.get(e.v2_id)
                if a and b:
                    for v in (a, b):
                        lines.extend(c - o for c, o in zip(point((v.x, v.y, v.z)), mesh.origin))
        meshes.append({"parts": parts, "lines": put(lines.tobytes()), "lineVertices": len(lines) // 3,
                       "places": [{"start": put(array("f", s).tobytes()), "count": len(s) // 16, "flip": flip, "in": seen, "kind": kind} for (flip, seen, kind), s in sides.items()]})

    materials = []
    for m in scene.gltf_materials:
        pbr = m.get("pbrMetallicRoughness", {})
        materials.append({"color": pbr.get("baseColorFactor", [1, 1, 1, 1]), "texture": pbr.get("baseColorTexture", {}).get("index", -1)})
    textures = [{"start": put(t.data), "size": len(t.data), "type": t.mime_type} for t in scene.textures]
    used = {scene.gltf_materials[p.material_index].get("name") for m in scene.mesh_resources if m.id in placed for p in m.primitives}
    root = model.root
    number = major(path)
    head = {
        "camera": camera(model.camera) if model.camera else None,
        "pages": [camera(p, p.name) for p in pages],
        "bounds": {"min": [float(v) for v in low], "max": [float(v) for v in high]},
        "tags": tags, "doors": doors,
        "info": {
            "version": number, "untested": number > NEWEST,
            "lostTextures": sorted({m.name for m in model.materials if m.name in used and m.texture and not m.texture.data}),
            "noCamera": [p.name for p in model.pages if p not in pages],
            # 뷰어가 그리지 않는 것
            "notes": len(getattr(root, "texts", None) or []) + len(model.dimensions or []),
            "sections": len(getattr(root, "section_planes", None) or []),
            "unread": scene.unread_root_entities,
        },
        "meshes": meshes, "materials": materials, "textures": textures,
    }
    return head, blob


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        import shapely.geometry  # noqa: F401
        sys.exit(0)
    gc.disable()  # 한 번 쓰고 끝나는 프로세스라 수거가 필요 없다
    try:
        head, blob = read(sys.argv[1])
    except Exception as e:
        traceback.print_exc()
        code = "not-skp" if getattr(e, "stage", "") == "header" else "version" if major(sys.argv[1]) > NEWEST else "damaged"
        sys.exit(json.dumps({"code": code, "version": major(sys.argv[1])}))
    if not any(p["in"][0] == [] or p["in"][0] == () for m in head["meshes"] for p in m["places"]):
        sys.exit(json.dumps({"code": "empty"}))
    text = json.dumps(head, ensure_ascii=False).encode()
    text += b" " * (-len(text) % 4)
    with open(sys.argv[2], "wb") as out:
        out.write(struct.pack("<I", len(text)))
        out.write(text)
        out.write(blob)
