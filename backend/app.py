from flask import Flask, request, jsonify
from flask_cors import CORS
from pathlib import Path
import tempfile
import voice_engine

app = Flask(__name__)
CORS(app)  # open CORS for local development

AUDIO_DIR = Path(__file__).parent / "audio"
AUDIO_DIR.mkdir(exist_ok=True)


@app.route("/enroll", methods=["POST"])
def enroll():
    if "audio" not in request.files:
        return jsonify({"error": "No audio file provided"}), 400

    audio_file = request.files["audio"]
    enrolled_path = AUDIO_DIR / "enrolled.wav"

    try:
        audio_file.save(enrolled_path)
        result = voice_engine.enroll(enrolled_path)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/verify", methods=["POST"])
def verify():
    if "audio" not in request.files:
        return jsonify({"error": "No audio file provided"}), 400

    audio_file = request.files["audio"]

    # Save to a named temp file; delete=False so it survives the with-block
    # (Windows cannot read an open file handle from another process)
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            suffix=".wav", dir=AUDIO_DIR, delete=False
        ) as tmp:
            tmp_path = Path(tmp.name)
            audio_file.save(tmp_path)

        result = voice_engine.verify(tmp_path)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        if tmp_path and tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


if __name__ == "__main__":
    print("Starting VoiceGuard backend on http://localhost:5000")
    app.run(debug=True, port=5000)
