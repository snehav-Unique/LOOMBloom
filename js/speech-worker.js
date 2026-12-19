let recognizer;

self.onmessage = async ({ data }) => {
  try {
    if (!recognizer) {
      self.postMessage({ status: "loading" });
      recognizer = (async () => {
        const { pipeline, env } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
        env.allowLocalModels = false;
        env.backends.onnx.wasm.numThreads = 1;
        return pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", { dtype: "q8", device: "wasm" });
      })().catch((error) => { recognizer = null; throw error; });
    }
    const transcribe = await recognizer;
    self.postMessage({ status: "processing" });
    const result = await transcribe(data.audio, { task: data.translate ? "translate" : "transcribe" });
    self.postMessage({ status: "done", text: result.text.trim() });
  } catch {
    self.postMessage({ status: "error" });
  }
};
