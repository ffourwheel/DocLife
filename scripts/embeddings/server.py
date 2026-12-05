import hashlib
import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copyfileobj
from threading import Semaphore, Thread
from urllib.request import urlopen

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer


MODEL = "multilingual-e5-small-q8-v1"
MODEL_URL = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/"
MODEL_FILES = {
    "tokenizer.json": "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
    "onnx/model_quantized.onnx": "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
}


def checked_model_file(directory, remote_path, checksum):
    path = directory / Path(remote_path).name

    def matches(file):
        if not file.is_file():
            return False
        with file.open("rb") as source:
            return hashlib.file_digest(source, "sha256").hexdigest() == checksum

    if not matches(path):
        temporary = path.with_suffix(".download")
        try:
            with urlopen(MODEL_URL + remote_path, timeout=30) as response, temporary.open("wb") as target:
                copyfileobj(response, target)
            if not matches(temporary):
                raise ValueError(f"Unexpected checksum for {path.name}")
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
    return path


class Embedder:
    def __init__(self):
        directory = Path(os.environ.get("DOCLIFE_MODEL_DIR", ".doclife-model")).resolve()
        directory.mkdir(parents=True, exist_ok=True)
        tokenizer_path, model_path = (checked_model_file(directory, name, checksum) for name, checksum in MODEL_FILES.items())
        self.tokenizer = Tokenizer.from_file(str(tokenizer_path))
        self.tokenizer.enable_truncation(max_length=512)
        self.tokenizer.enable_padding(pad_id=self.tokenizer.token_to_id("<pad>"), pad_token="<pad>")
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(str(model_path), sess_options=options, providers=["CPUExecutionProvider"])
        self.inputs = [entry.name for entry in self.session.get_inputs()]

    def embed(self, kind, texts):
        tokens = self.tokenizer.encode_batch([f"{kind}: {text}" for text in texts])
        mask = np.asarray([token.attention_mask for token in tokens], dtype=np.int64)
        inputs = {
            "input_ids": np.asarray([token.ids for token in tokens], dtype=np.int64),
            "attention_mask": mask,
            "token_type_ids": np.asarray([token.type_ids for token in tokens], dtype=np.int64),
        }
        hidden, = self.session.run(["last_hidden_state"], {name: inputs[name] for name in self.inputs})
        pooled = (hidden * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
        return (pooled / np.linalg.norm(pooled, axis=1, keepdims=True)).tolist()


embedder = None
inference = Semaphore(1)


def load_model():
    global embedder
    while embedder is None:
        try:
            candidate = Embedder()
            candidate.embed("query", ["ทดสอบ local search"])
            embedder = candidate
            print(f"{MODEL} ready")
        except Exception as error:
            print(f"Embedding model setup failed: {error}")
            time.sleep(60)


class EmbeddingHandler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, status, body):
        data = json.dumps(body, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        if self.path != "/health":
            self.reply(404, {})
            return
        self.reply(200 if embedder else 503, {"model": MODEL, "ready": embedder is not None})

    def do_POST(self):
        if self.path != "/embed":
            self.reply(404, {})
            return
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size <= 24_000:
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            kind, texts = body["kind"], body["texts"]
            if kind not in ("query", "passage") or not isinstance(texts, list) or not 1 <= len(texts) <= 4 or any(
                not isinstance(text, str) or not text.strip() or len(text) > 600 for text in texts
            ):
                raise ValueError()
        except (ValueError, TypeError, KeyError):
            self.reply(400, {})
            return
        if embedder is None or not inference.acquire(timeout=0.6):
            self.reply(503, {})
            return
        try:
            vectors = embedder.embed(kind, texts)
        except Exception:
            self.reply(503, {})
            return
        finally:
            inference.release()
        self.reply(200, {"model": MODEL, "vectors": vectors})


if __name__ == "__main__":
    Thread(target=load_model, daemon=True).start()
    host = os.environ.get("DOCLIFE_EMBEDDINGS_HOST", "127.0.0.1")
    ThreadingHTTPServer((host, 8090), EmbeddingHandler).serve_forever()
