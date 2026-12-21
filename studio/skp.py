"""SketchUp 파일(.skp)을 스튜디오의 공통 모델 자료로 바꾼다: skp.py 입력.skp 출력.bin

원본은 고치지 않고 네트워크도 쓰지 않는다. 좌표는 미터, Y가 위쪽이다.
출력: [u32 머리글 길이][머리글 JSON][4바이트 정렬된 자료]. 형식 설명은 model.js에 있다.
"""
import gc
import json
import pathlib
import struct
import sys
import traceback
from array import array

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "skp"))
import read as base  # noqa: E402  기존 읽기 코드의 카메라, 버전, 이름 규칙을 그대로 쓴다
from openskp import SkpFile  # noqa: E402
from openskp.instanced_scene import build_instanced_scene  # noqa: E402


def convert(path):
    skp = SkpFile.open(path)
    model = skp.parse()
    scene = build_instanced_scene(skp._parsed, include_curve_sets=False)
    blob = bytearray()

    def put(data):
        start = len(blob)
        blob.extend(data)
        blob.extend(b"\0" * (-len(blob) % 4))
        return start

    number = {m.id: i for i, m in enumerate(scene.mesh_resources)}
    layers = list(scene.layer_hidden)
    nodes = {"name": [], "parent": [], "layer": [], "mesh": [], "hidden": []}
    world = array("f")
    todo = [(scene.scene_hierarchy, -1, (1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1))]
    while todo:
        node, parent, before = todo.pop()
        me = len(nodes["name"])
        now = base.multiply(before, node.matrix)
        if node.layer not in layers:
            layers.append(node.layer)
        nodes["name"].append("" if node.name_is_generated else node.name)
        nodes["parent"].append(parent)
        nodes["layer"].append(layers.index(node.layer))
        nodes["mesh"].append(number.get(node.mesh_resource_id, -1))
        nodes["hidden"].append(1 if node.hidden else 0)
        world.extend(now)
        todo.extend((c, me, now) for c in reversed(node.children))

    meshes = [[
        {"positions": put(array("f", p.positions).tobytes()), "normals": put(array("f", p.normals).tobytes()), "uvs": put(array("f", p.uvs).tobytes()) if len(p.uvs) else -1,
         "vertices": len(p.positions) // 3, "indices": put(array("I", p.indices).tobytes()), "count": len(p.indices), "material": p.material_index}
        for p in m.primitives if len(p.indices)] for m in scene.mesh_resources]
    materials = []
    for m in scene.gltf_materials:
        pbr = m.get("pbrMetallicRoughness", {})
        materials.append({"name": m.get("name", ""), "color": pbr.get("baseColorFactor", [1, 1, 1, 1]), "texture": pbr.get("baseColorTexture", {}).get("index", -1),
                          "roughness": pbr.get("roughnessFactor", 0.8), "metalness": pbr.get("metallicFactor", 0), "double": bool(m.get("doubleSided"))})
    version = base.major(path)
    head = {
        "nodes": nodes, "world": put(world.tobytes()), "layers": [{"name": n, "hidden": bool(scene.layer_hidden.get(n))} for n in layers],
        "meshes": meshes, "materials": materials, "textures": [{"start": put(t.data), "size": len(t.data), "type": t.mime_type} for t in scene.textures],
        "cameras": [base.camera(c, n) for c, n in [(model.camera, "마지막 저장 화면"), *((p, p.name) for p in model.pages)] if c and c.eye and c.target and c.up],
        "info": {"format": f"SketchUp {2000 + version}" if version else "SketchUp", "untested": version > base.NEWEST, "unread": scene.unread_root_entities,
                 "lostTextures": sorted({m.name for m in model.materials if m.texture and not m.texture.data})},
    }
    return head, blob


if __name__ == "__main__":
    gc.disable()  # 한 번 쓰고 끝나는 프로세스라 수거가 필요 없다
    try:
        head, blob = convert(sys.argv[1])
    except Exception as e:
        traceback.print_exc()
        version = base.major(sys.argv[1])
        sys.exit(json.dumps({"code": "not-skp" if getattr(e, "stage", "") == "header" else "version" if version > base.NEWEST else "damaged", "version": version}))
    text = json.dumps(head, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(sys.argv[2], "wb") as out:
        out.write(struct.pack("<I", len(text)))
        out.write(text)
        out.write(blob)
