# CircuitSage: AI Electronics Lab Assistant
Track: AI for Everyday Life

Upload a circuit image and get the working, component list, build steps, viva questions and
troubleshooting help. Describe a low-voltage learning circuit to generate a conceptual component
connection map that can be viewed in the browser and downloaded as SVG. For common-emitter stages, a formula-based fault finder turns three
multimeter readings into a likely fault.

## Run it (Python 3.9+, nothing to install)
1. Create a free API key in Google AI Studio (https://aistudio.google.com).
2. macOS/Linux: `export GEMINI_API_KEY=your_key`
   Windows PowerShell: `$env:GEMINI_API_KEY="your_key"`
3. `python server.py` (or `python3`), then open http://127.0.0.1:8000

Without a key, "Open saved demo" and the fault finder still work.
Settings: `GEMINI_MODEL` (set this to a model currently available to your API key), `PORT`, `HOST`, `RATE_LIMIT_PER_MIN`.

## Tests
    python -m unittest discover -s tests
    node --test tests/test_ce.js

## Let others try it
Deploy to any host that runs a Python web process. Set `HOST=0.0.0.0`, the host's `PORT`,
and `GEMINI_API_KEY` as a secret. Never commit the key.
This is demo-grade: everyone shares your quota, and the rate limit is per connecting address
(behind a proxy, that can mean all visitors together).
Free-tier uploads may be used by Google to improve its products, so upload no private material.

## 3-minute demo
1. Upload `static/sample-ce.png` and press Analyze (saved demo if the network fails).
2. Show How it works, Components and one Viva question.
3. "The lab output is dead." Enter Base 2.1, Emitter 0, Collector 12 and find the fault.
4. Change to Base 0, Emitter 0, Collector 12 to show a different diagnosis.
5. Ask a follow-up: "What happens if I remove CE?"

## Circuit diagram generator limits
The generator creates an AI-produced conceptual connection map, not a verified electrical schematic or simulator output. It does not calculate component ratings or guarantee that the circuit will work. Verify every connection, component value, polarity and datasheet before constructing or powering a circuit. It is intended for low-voltage educational circuits only.

## Limits
- AI reading of photos, especially messy breadboards, can be wrong. Schematics work best.
- The fault finder covers one topology, single faults, DC only, with VBE = 0.7 V.
- Simulated fault readings are ideal. Validate them on a real breadboard.

#Demo link
https://youtu.be/O76aMnoycgg
