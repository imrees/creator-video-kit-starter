# Creator Video Kit: word times from faster-whisper, one short piece at a time.
# Called by sound.mjs:  python3 whisper_fw.py pieces.json --model small.en [--lang en]
# pieces.json: [{"file": "...wav", "start": 0.0, "end": 6.4}, ...]. Prints {"words": [{"w","s","e","p"}]} with
# every time already moved to the whole video's clock.
# The pieces are 16 kHz mono 16-bit .wav files, read here: faster-whisper's own reader fails with newer versions of PyAV.
import json, sys, wave
import numpy as np
a = sys.argv[1:]
job = a[0]
model = a[a.index("--model") + 1] if "--model" in a else "small.en"
lang = a[a.index("--lang") + 1] if "--lang" in a else ("en" if model.endswith(".en") else None)
from faster_whisper import WhisperModel
m = WhisperModel(model, device="cpu", compute_type="int8")
def sound(f):
    with wave.open(f, "rb") as r:
        return np.frombuffer(r.readframes(r.getnframes()), dtype=np.int16).astype(np.float32) / 32768
words = []
for p in json.load(open(job)):
    segs, _ = m.transcribe(sound(p["file"]), word_timestamps=True, condition_on_previous_text=False, language=lang, vad_filter=False)
    for s in segs:
        for w in (s.words or []):
            words.append({"w": w.word.strip(), "s": p["start"] + w.start, "e": p["start"] + w.end, "p": w.probability})
print(json.dumps({"words": words}))
