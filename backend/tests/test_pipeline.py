import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from kalmozhi.script import tamil_to_brahmi
from kalmozhi.synth import synth_inscription
from kalmozhi.vision.enhance import enhance
from kalmozhi.vision.segment import find_boxes, group_lines


@pytest.fixture(scope="module")
def sample_jpg() -> bytes:
    rng = np.random.default_rng(3)
    img = synth_inscription([tamil_to_brahmi("கணிய் நந்தி"), tamil_to_brahmi("மகன்")], rng, severity=0.3)
    return cv2.imencode(".jpg", img)[1].tobytes()


def test_segmentation_counts_lines_and_glyphs(sample_jpg):
    img = cv2.imdecode(np.frombuffer(sample_jpg, np.uint8), cv2.IMREAD_COLOR)
    enh = enhance(img)
    lines = group_lines(find_boxes(enh.binary))
    assert len(lines) == 2
    # line 1: க ணி ய் ந ந் தி = 6 aksharas; line 2: ம க ன் = 3
    counts = [len(l) for l in lines]
    assert abs(counts[0] - 6) <= 1 and abs(counts[1] - 3) <= 1, counts


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    import os
    os.environ["KALMOZHI_DATA_DIR"] = str(tmp_path_factory.mktemp("data"))
    import importlib
    import kalmozhi.store
    import kalmozhi.api
    importlib.reload(kalmozhi.store)
    importlib.reload(kalmozhi.api)
    return TestClient(kalmozhi.api.app)


def test_health(client):
    r = client.get("/api/health").json()
    assert r["ok"] and r["classes"] == 189


def test_transliterate(client):
    r = client.post("/api/transliterate", json={"text": "மகன்", "source": "tamil"}).json()
    assert r["tamil"] == "மகன்" and r["iso"] == "makaṉ"


def test_read_and_save_and_correct(client, sample_jpg):
    r = client.post("/api/read", files={"image": ("s.jpg", sample_jpg, "image/jpeg")})
    assert r.status_code == 200, r.text
    body = r.json()
    assert len(body["lines"]) == 2
    assert body["images"]["enhanced"].startswith("data:image/jpeg;base64,")

    r = client.post("/api/scans", files={"image": ("s.jpg", sample_jpg, "image/jpeg")},
                    data={"title": "Test", "place": "Mangulam", "lat": "9.97", "lon": "78.32"})
    assert r.status_code == 200, r.text
    sid = r.json()["id"]
    assert any(s["id"] == sid for s in client.get("/api/scans").json()["scans"])

    r = client.post(f"/api/scans/{sid}/corrections", json={"line": 0, "glyph": 0, "corrected": "k:a"})
    assert r.status_code == 200, r.text
    z = client.get("/api/export/corrections")
    assert z.status_code == 200 and z.content[:2] == b"PK"


def test_rejects_bad_image(client):
    r = client.post("/api/read", files={"image": ("x.jpg", b"not an image", "image/jpeg")})
    assert r.status_code == 400
