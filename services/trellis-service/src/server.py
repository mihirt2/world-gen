import json
import os
import sys
import traceback
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen


HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8081"))
TRELLIS_REPO_DIR = os.environ.get("TRELLIS_REPO_DIR", "").strip()
TRELLIS_MODEL = os.environ.get("TRELLIS_MODEL", "microsoft/TRELLIS-image-large")
TRELLIS_OUTPUT_DIR = Path(
    os.environ.get(
        "TRELLIS_OUTPUT_DIR",
        str(Path(__file__).resolve().parent.parent / "outputs"),
    )
).resolve()
TRELLIS_TEXTURE_SIZE = int(os.environ.get("TRELLIS_TEXTURE_SIZE", "1024"))
TRELLIS_SIMPLIFY = float(os.environ.get("TRELLIS_SIMPLIFY", "0.95"))
TRELLIS_SEED = int(os.environ.get("TRELLIS_SEED", "1"))

if os.environ.get("TRELLIS_ATTN_BACKEND"):
    os.environ["ATTN_BACKEND"] = os.environ["TRELLIS_ATTN_BACKEND"]
os.environ.setdefault("SPCONV_ALGO", os.environ.get("TRELLIS_SPCONV_ALGO", "native"))

if TRELLIS_REPO_DIR:
    sys.path.insert(0, TRELLIS_REPO_DIR)

TRELLIS_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

_PIPELINE = None


def json_response(handler: BaseHTTPRequestHandler, payload: dict, status: int = 200) -> None:
    body = json.dumps(payload).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.end_headers()
    handler.wfile.write(body)


def get_pipeline():
    global _PIPELINE
    if _PIPELINE is not None:
        return _PIPELINE

    from trellis.pipelines import TrellisImageTo3DPipeline  # type: ignore

    pipeline = TrellisImageTo3DPipeline.from_pretrained(TRELLIS_MODEL)
    pipeline.cuda()
    _PIPELINE = pipeline
    return _PIPELINE


def download_image(url: str, output_path: Path) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("imageUrl must be an http or https URL")

    with urlopen(url) as response:
        if getattr(response, "status", 200) >= 400:
            raise RuntimeError(f"image download failed: {getattr(response, 'status', 'unknown')}")
        output_path.write_bytes(response.read())


def build_base_url(handler: BaseHTTPRequestHandler) -> str:
    host = handler.headers.get("Host", f"localhost:{PORT}")
    return f"http://{host}"


def run_trellis_job(image_path: Path, job_dir: Path) -> dict:
    from PIL import Image  # type: ignore
    from trellis.utils import postprocessing_utils  # type: ignore

    pipeline = get_pipeline()
    image = Image.open(image_path).convert("RGBA")
    outputs = pipeline.run(
        image,
        seed=TRELLIS_SEED,
    )

    if not outputs.get("gaussian") or not outputs.get("mesh"):
        raise RuntimeError("TRELLIS did not return gaussian and mesh outputs")

    glb = postprocessing_utils.to_glb(
        outputs["gaussian"][0],
        outputs["mesh"][0],
        simplify=TRELLIS_SIMPLIFY,
        texture_size=TRELLIS_TEXTURE_SIZE,
    )

    glb_path = job_dir / "asset.glb"
    glb.export(glb_path)

    return {
        "glb_path": glb_path,
    }


class TrellisHandler(BaseHTTPRequestHandler):
    server_version = "WorldGenTrellisService/0.1"

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            json_response(
                self,
                {
                    "ok": True,
                    "service": "trellis-service",
                    "model": TRELLIS_MODEL,
                    "repoDir": TRELLIS_REPO_DIR or None,
                    "outputDir": str(TRELLIS_OUTPUT_DIR),
                },
            )
            return

        if self.path.startswith("/outputs/"):
            relative_path = self.path.removeprefix("/outputs/")
            file_path = (TRELLIS_OUTPUT_DIR / relative_path).resolve()
            if not str(file_path).startswith(str(TRELLIS_OUTPUT_DIR)) or not file_path.exists():
                json_response(self, {"error": "File not found"}, 404)
                return

            mime = "application/octet-stream"
            if file_path.suffix.lower() == ".glb":
                mime = "model/gltf-binary"
            elif file_path.suffix.lower() in {".png"}:
                mime = "image/png"
            elif file_path.suffix.lower() in {".jpg", ".jpeg"}:
                mime = "image/jpeg"

            data = file_path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(data)
            return

        json_response(self, {"error": "Not found"}, 404)

    def do_POST(self):
        if self.path != "/image-to-3d":
            json_response(self, {"error": "Not found"}, 404)
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(content_length) or b"{}")
            image_url = str(payload.get("imageUrl", "")).strip()
            output_format = str(payload.get("outputFormat", "glb")).strip().lower()

            if not image_url:
                json_response(self, {"error": "imageUrl is required"}, 400)
                return

            if output_format != "glb":
                json_response(self, {"error": "Only outputFormat=glb is supported"}, 400)
                return

            job_id = uuid.uuid4().hex
            job_dir = TRELLIS_OUTPUT_DIR / job_id
            job_dir.mkdir(parents=True, exist_ok=True)

            input_image_path = job_dir / "input.png"
            download_image(image_url, input_image_path)
            result = run_trellis_job(input_image_path, job_dir)

            base_url = build_base_url(self)
            json_response(
                self,
                {
                    "jobId": job_id,
                    "glbUrl": f"{base_url}/outputs/{job_id}/{result['glb_path'].name}",
                    "meshUrl": f"{base_url}/outputs/{job_id}/{result['glb_path'].name}",
                    "previewUrl": f"{base_url}/outputs/{job_id}/{input_image_path.name}",
                },
            )
        except Exception as error:
            traceback.print_exc()
            json_response(
                self,
                {
                    "error": str(error),
                    "type": error.__class__.__name__,
                },
                500,
            )


def main():
    print(f"[trellis-service] output dir: {TRELLIS_OUTPUT_DIR}")
    if TRELLIS_REPO_DIR:
        print(f"[trellis-service] using TRELLIS repo: {TRELLIS_REPO_DIR}")
    else:
        print("[trellis-service] TRELLIS_REPO_DIR not set; importing trellis from current Python environment")
    print(f"[trellis-service] model: {TRELLIS_MODEL}")
    server = ThreadingHTTPServer((HOST, PORT), TrellisHandler)
    print(f"[trellis-service] listening on http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
