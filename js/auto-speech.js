/* Automatic language detection and transcription on the device. */
const AutoSpeech = (() => {
  let worker;
  let active;
  const supported = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder &&
    (window.AudioContext || window.webkitAudioContext) && window.OfflineAudioContext && window.Worker);

  async function decode(blob) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    const context = new Audio();
    try {
      const source = await context.decodeAudioData(await blob.arrayBuffer());
      const output = new OfflineAudioContext(1, Math.max(1, Math.ceil(source.duration * 16000)), 16000);
      const player = output.createBufferSource();
      player.buffer = source;
      player.connect(output.destination);
      player.start();
      return (await output.startRendering()).getChannelData(0);
    } finally {
      await context.close();
    }
  }

  function releaseMicrophone(job) {
    job.stream?.getTracks().forEach((track) => track.stop());
    job.stream = null;
  }

  function finish(job, message, { discardWorker = false } = {}) {
    if (active !== job) return;
    active = null;
    clearTimeout(job.timer);
    job.observer.disconnect();
    if (job.recorder?.state === "recording") job.recorder.stop();
    releaseMicrophone(job);
    if (discardWorker && worker) { worker.terminate(); worker = null; }
    job.button.textContent = job.label;
    job.status.textContent = message;
  }

  function cancel() {
    if (active) finish(active, "", { discardWorker: active.processing });
  }

  function bind(button, input, { translate = false } = {}) {
    const status = document.createElement("span");
    status.className = "auto-speech-status";
    status.setAttribute("role", "status");
    button.after(status);
    if (!supported()) {
      button.disabled = true;
      status.textContent = "Automatic voice input needs microphone access in a supported browser. You can type instead.";
      return;
    }
    button.onclick = async () => {
      if (active?.button === button) {
        if (active.recorder?.state === "recording") active.recorder.stop();
        else cancel();
        return;
      }
      cancel();
      const label = button.textContent;
      const job = { button, label, status, observer: new MutationObserver(() => { if (!button.isConnected && active === job) cancel(); }) };
      active = job;
      job.observer.observe(document.body, { childList: true, subtree: true });
      button.textContent = "Cancel";
      status.textContent = "Waiting for microphone permission…";
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (active !== job) { stream.getTracks().forEach((track) => track.stop()); return; }
        job.stream = stream;
        const recorder = job.recorder = new MediaRecorder(stream);
        const chunks = [];
        recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = () => finish(job, "Could not record audio. Try again or type instead.");
        recorder.onstop = async () => {
          releaseMicrophone(job);
          if (active !== job) return;
          clearTimeout(job.timer);
          job.processing = true;
          button.textContent = "Cancel";
          status.textContent = "Preparing your recording…";
          try {
            if (!chunks.length) { finish(job, "No audio was recorded. Try again."); return; }
            const audio = await decode(new Blob(chunks, { type: recorder.mimeType }));
            if (active !== job) return;
            worker ||= new Worker("js/speech-worker.js");
            worker.onerror = () => finish(job, "Could not load the voice model. Try again or type instead.", { discardWorker: true });
            worker.onmessage = ({ data }) => {
              if (active !== job) return;
              if (data.status === "loading") status.textContent = "Downloading the voice model. This can take a few minutes on first use.";
              if (data.status === "processing") status.textContent = "Recognising speech…";
              if (data.status === "error") finish(job, "Could not transcribe. Check your connection or use the other microphone option.", { discardWorker: true });
              if (data.status === "done") {
                if (!data.text) { finish(job, "No speech recognised. Try speaking again."); return; }
                const value = [translate ? "" : input.value.trim(), data.text].filter(Boolean).join(" ");
                input.value = input.maxLength > 0 ? value.slice(0, input.maxLength) : value;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                finish(job, translate ? "Review the English search text." : "Review the transcription.");
              }
            };
            job.timer = setTimeout(() => finish(job, "Speech recognition timed out. Try again or type instead.", { discardWorker: true }), 240000);
            worker.postMessage({ audio, translate }, [audio.buffer]);
          } catch {
            finish(job, "Could not process this recording. Try again or type instead.", { discardWorker: true });
          }
        };
        recorder.start();
        button.textContent = "Stop and transcribe";
        status.textContent = "Listening…";
        job.timer = setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 25000);
      } catch {
        finish(job, "Microphone unavailable. Check permission or type instead.");
      }
    };
  }

  return { bind, cancel };
})();
